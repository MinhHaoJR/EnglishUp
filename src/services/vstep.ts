import { z } from 'zod';
import type { Question, VstepExam } from '../data/schema';
import { ApiError, AuthError, fetchJson, useAuth } from './auth';
import { countWords, RuleBasedProvider, type FallbackReason } from './feedback';
import { logAttempt } from './storage';

/**
 * The VSTEP practice test (levels 3–5), as Decision 729/QĐ-BGDĐT (11 March 2015) of the Ministry of Education and
 * Training sets it: the four skills in the order they are taken, the time each one has, and how each is scored.
 */
export const VSTEP_SKILLS = ['listening', 'reading', 'writing', 'speaking'] as const;
export type VstepSkill = (typeof VSTEP_SKILLS)[number];

/** Minutes for each skill: listening about 40 (each recording heard once), reading 60, writing 60, speaking 12. */
export const SECTION_MINUTES: Record<VstepSkill, number> = {
  listening: 40,
  reading: 60,
  writing: 60,
  speaking: 12,
};
/** The suggested split of the writing hour: Task 1 about 20 minutes, Task 2 (which counts double) about 40. */
export const WRITING_MINUTES = { task1: 20, task2: 40 } as const;
/**
 * The three speaking parts with their whole time and the preparation inside it: social interaction 3 minutes,
 * solution discussion 4 minutes with 1 to prepare, topic development 5 minutes with 1 to prepare (12 in all).
 */
export const SPEAKING_PARTS = [
  { part: 1, seconds: 180, prep: 0 },
  { part: 2, seconds: 240, prep: 60 },
  { part: 3, seconds: 300, prep: 60 },
] as const;
/** In Part 3 the talk on the topic takes up to two minutes; the follow-up questions use the rest. */
export const PART3_TALK_SECONDS = 120;

/**
 * To the nearest half point, a quarter going up: 6.24 → 6.0, 6.25 → 6.5, 6.75 → 7.0. Each skill and the overall
 * mark are given this way. The small step keeps 6.25 from landing on 6.0 through floating point.
 */
export const roundHalf = (score: number) =>
  Math.min(10, Math.max(0, Math.round(score * 2 + 1e-9) / 2));

const isRight = (q: Question, answer: string | undefined) => !!answer && q.answers.includes(answer);
export const countCorrect = (questions: Question[], answers: Record<string, string>) =>
  questions.filter((q) => isRight(q, answers[q.id])).length;
/** Listening (35 questions) and reading (40): the share answered right, out of 10. */
export const objectiveScore = (correct: number, total: number) =>
  total > 0 ? roundHalf((correct / total) * 10) : 0;

export const WRITING_CRITERIA = ['task', 'organisation', 'vocabulary', 'grammar'] as const;
export const SPEAKING_CRITERIA = [
  'grammar',
  'vocabulary',
  'pronunciation',
  'fluency',
  'discourse',
] as const;
export const criterionNames: Record<string, [string, string]> = {
  task: ['Hoàn thành yêu cầu', 'Task fulfilment'],
  organisation: ['Tổ chức bài', 'Organisation'],
  vocabulary: ['Từ vựng', 'Vocabulary'],
  grammar: ['Ngữ pháp', 'Grammar'],
  pronunciation: ['Phát âm', 'Pronunciation'],
  fluency: ['Độ trôi chảy', 'Fluency'],
  discourse: ['Mạch lạc, liên kết', 'Coherence and cohesion'],
};

const mean = (values: number[]) =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
/** One writing task: the average of its four criteria, each from 0 to 10 (not rounded yet). */
export const taskScore = (criteria: { score: number }[]) => mean(criteria.map((c) => c.score));
/** Writing: Task 2 counts twice as much as Task 1, then rounded to the half point. */
export const writingScore = (task1: number, task2: number) => roundHalf((task1 + 2 * task2) / 3);
/** Speaking: the average of its five criteria, rounded to the half point. */
export const speakingScore = (criteria: { score: number }[]) =>
  roundHalf(mean(criteria.map((c) => c.score)));
/** The overall mark: the average of the four skills, rounded to the half point. */
export const overallScore = (scores: Record<VstepSkill, number>) =>
  roundHalf(mean(VSTEP_SKILLS.map((skill) => scores[skill])));

export type VstepLevel = 'B1' | 'B2' | 'C1';
/** 4.0–5.5 is level 3 (B1), 6.0–8.0 level 4 (B2), 8.5–10 level 5 (C1); below 4.0 no level is given. */
export function vstepLevel(overall: number): VstepLevel | null {
  if (overall >= 8.5) return 'C1';
  if (overall >= 6) return 'B2';
  if (overall >= 4) return 'B1';
  return null;
}
export const levelNames: Record<VstepLevel, [string, string]> = {
  B1: ['Bậc 3 (B1)', 'Level 3 (B1)'],
  B2: ['Bậc 4 (B2)', 'Level 4 (B2)'],
  C1: ['Bậc 5 (C1)', 'Level 5 (C1)'],
};

// ---------------------------------------------------------------- grading writing and speaking

export interface SpokenAnswer {
  part: 1 | 2 | 3;
  /** Part 1: 0–5 over both topics; Part 2: 0; Part 3: 0 is the talk, then 1… the follow-up questions. */
  question: number;
  text: string;
  seconds: number;
}
export type GradedCriterion = { key: string; score: number; comment: string };
export type GradedPart = { criteria: GradedCriterion[]; summary: string };
export interface ProductiveGrade {
  task1: GradedPart;
  task2: GradedPart;
  /** Null when the speaking could not be recorded on this device. */
  speaking: GradedPart | null;
  source: 'ai' | 'rules';
  fallback?: FallbackReason;
  gradesLeft?: number;
}

const partSchema = z.object({
  criteria: z.array(
    z.object({ key: z.string(), score: z.number().min(0).max(10), comment: z.string() }),
  ),
  summary: z.string(),
});
const gradeSchema = z.object({
  task1: partSchema,
  task2: partSchema,
  speaking: partSchema.nullable(),
  gradesLeft: z.number().int().nonnegative(),
});

/** The rules cannot see ideas or accuracy well, so an offline estimate never goes above this. */
const RULES_CEILING = 8;

/** An offline estimate of one writing task from the app's writing rules, on the VSTEP scale. */
export async function estimateWriting(
  text: string,
  minWords: number,
  language: 'vi' | 'en',
): Promise<GradedPart> {
  const bi = (vi: string, en: string) => (language === 'vi' ? vi : en);
  if (countWords(text) === 0)
    return {
      criteria: WRITING_CRITERIA.map((key) => ({
        key,
        score: 0,
        comment: bi('Chưa viết bài này.', 'Nothing was written for this task.'),
      })),
      summary: bi('Bài để trống nên được 0 điểm.', 'An empty task scores 0.'),
    };
  const rules = await new RuleBasedProvider().evaluate(
    text,
    { minWords, maxWords: minWords * 2 },
    language,
  );
  const named = {
    task: 'task',
    organisation: 'coherence',
    vocabulary: 'vocabulary',
    grammar: 'grammar',
  };
  return {
    criteria: WRITING_CRITERIA.map((key) => {
      const found = rules.criteria.find((c) => c.key === named[key]);
      return {
        key,
        score: Math.min(RULES_CEILING, roundHalf((found?.score ?? 0) / 10)),
        comment: found?.comment ?? '',
      };
    }),
    summary: bi(
      `Ước lượng theo quy tắc: ${rules.wordCount} từ, yêu cầu tối thiểu ${minWords} từ.`,
      `Rule-based estimate: ${rules.wordCount} words; at least ${minWords} are required.`,
    ),
  };
}

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
const LINKING =
  /\b(because|so|but|however|although|first|firstly|secondly|finally|also|moreover|for example|for instance|on the other hand|in addition|therefore|as a result|in my opinion)\b/g;
const COMPLEX = /\b(which|who|whose|that|if|when|because|although|unless|while|whereas|since)\b/g;

/**
 * An offline estimate of the speaking from the transcripts alone: pace for fluency, word variety (unique words over
 * the square root of all words) for vocabulary, subordinate clauses for grammar and linking words for coherence,
 * each scaled down while the answers are short. Pronunciation cannot be heard without the AI, so it follows the
 * fluency estimate and says so.
 */
export function estimateSpeaking(answers: SpokenAnswer[], language: 'vi' | 'en'): GradedPart {
  const bi = (vi: string, en: string) => (language === 'vi' ? vi : en);
  const words = answers.flatMap((a) => wordsOf(a.text));
  const n = words.length;
  if (n === 0)
    return {
      criteria: SPEAKING_CRITERIA.map((key) => ({
        key,
        score: 0,
        comment: bi('Không nhận được câu trả lời nào.', 'No answer was heard.'),
      })),
      summary: bi(
        'Không có lời nói nào được ghi lại nên được 0 điểm.',
        'Nothing was recorded, so it scores 0.',
      ),
    };
  const minutes =
    Math.max(
      1,
      answers.reduce((sum, a) => sum + a.seconds, 0),
    ) / 60;
  const pace = n / minutes;
  // About 450 words fill a whole test at a steady pace; fewer show less of what the learner can do.
  const amount = Math.min(1, n / 450);
  const scale = (raw: number) =>
    Math.min(RULES_CEILING, roundHalf(Math.max(0, raw) * (0.5 + 0.5 * amount)));
  const text = answers.map((a) => a.text.toLowerCase()).join(' ');
  const per100 = (pattern: RegExp) => ((text.match(pattern)?.length ?? 0) / n) * 100;
  const variety = new Set(words).size / Math.sqrt(n);
  const fluency = scale((Math.min(pace, 120) / 120) * 9);
  const scores: Record<(typeof SPEAKING_CRITERIA)[number], [number, string]> = {
    fluency: [
      fluency,
      bi(
        `Khoảng ${Math.round(pace)} từ/phút, tổng ${n} từ.`,
        `About ${Math.round(pace)} words a minute, ${n} words in all.`,
      ),
    ],
    vocabulary: [
      scale((variety - 2) * 1.3),
      bi(
        `${new Set(words).size} từ khác nhau trong ${n} từ.`,
        `${new Set(words).size} different words out of ${n}.`,
      ),
    ],
    grammar: [
      scale(3 + per100(COMPLEX) * 1.2),
      bi(
        'Ước lượng theo số mệnh đề phụ (because, which, if…).',
        'Estimated from subordinate clauses (because, which, if…).',
      ),
    ],
    discourse: [
      scale(3 + per100(LINKING) * 1.2),
      bi('Ước lượng theo số từ nối ý.', 'Estimated from linking words.'),
    ],
    pronunciation: [
      fluency,
      bi(
        'Cần AI mới nghe được phát âm; tạm lấy theo độ trôi chảy.',
        'Pronunciation needs the AI; this follows the fluency estimate.',
      ),
    ],
  };
  return {
    criteria: SPEAKING_CRITERIA.map((key) => ({
      key,
      score: scores[key][0],
      comment: scores[key][1],
    })),
    summary: bi(
      'Ước lượng theo quy tắc từ bản ghi lời nói, chưa phải điểm của AI.',
      'A rule-based estimate from the transcript, not the AI marking.',
    ),
  };
}

/**
 * Marks both writing tasks and the speaking with the AI on the server; when the learner is signed out, the day's AI
 * marking is used up or the AI cannot be reached, the offline rules give an estimate instead and say why.
 */
export async function gradeProductive(
  exam: VstepExam,
  answers: { task1: string; task2: string; speaking: SpokenAnswer[] | null },
  language: 'vi' | 'en',
): Promise<ProductiveGrade> {
  const rules = async (fallback: FallbackReason): Promise<ProductiveGrade> => ({
    task1: await estimateWriting(answers.task1, exam.writing.task1.minWords, language),
    task2: await estimateWriting(answers.task2, exam.writing.task2.minWords, language),
    speaking: answers.speaking ? estimateSpeaking(answers.speaking, language) : null,
    source: 'rules',
    fallback,
  });
  if (!useAuth.getState().email) return rules('signin');
  try {
    const graded = await fetchJson(gradeSchema, '/api/vstep/grade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examId: exam.id,
        language,
        task1: answers.task1,
        task2: answers.task2,
        speaking: answers.speaking,
      }),
    });
    return {
      task1: graded.task1,
      task2: graded.task2,
      speaking: answers.speaking ? graded.speaking : null,
      source: 'ai',
      gradesLeft: graded.gradesLeft,
    };
  } catch (error) {
    return rules(
      error instanceof ApiError && error.status === 429
        ? 'limit'
        : error instanceof AuthError && error.kind === 'invalid'
          ? 'signin'
          : 'unavailable',
    );
  }
}

/** Each finished skill goes to the shared attempt log, its mark out of 10 as a share of 100. */
export const logVstepAttempt = (
  skill: VstepSkill,
  score: number,
  started: number,
  exam: VstepExam,
) => logAttempt(skill, Math.round(score * 10), started, `VSTEP · ${exam.title}`);
