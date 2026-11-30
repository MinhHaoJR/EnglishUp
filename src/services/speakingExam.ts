import { z } from 'zod';
import { AuthError, authFetch } from './auth';

/** The AI speaking test (server: SpeakingExam.cs): start, send each recorded answer, then get the marked report. */
export type ExamMode = 'short' | 'full';

const cueCardSchema = z.object({ topic: z.string(), points: z.array(z.string()) });
export const examPromptSchema = z.object({
  part: z.number().int().min(1).max(3),
  /** What the examiner says: an acknowledgement, the part's introduction and the question. */
  text: z.string().min(1),
  /** The question alone, for the transcript and the screen. */
  question: z.string(),
  /** The longest answer in seconds. */
  answerSeconds: z.number().int().min(0),
  /** Thinking time before the Part 2 talk. */
  prepSeconds: z.number().int().min(0).optional().default(0),
  card: cueCardSchema.optional(),
});
export type ExamPrompt = z.infer<typeof examPromptSchema>;

const startedSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(['short', 'full']),
  prompt: examPromptSchema,
  questions: z.number().int(),
  examsLeft: z.number().int(),
});
export type ExamStarted = z.infer<typeof startedSchema>;

const heardSchema = z.object({
  transcript: z.string(),
  seconds: z.number(),
  next: examPromptSchema.optional(),
  closing: z.string().optional(),
  answered: z.number().int(),
  questions: z.number().int(),
});
export type ExamHeard = z.infer<typeof heardSchema>;

const statusSchema = z.object({ examsLeft: z.number().int(), examsPerDay: z.number().int() });

export const criterionKeys = ['fluency', 'lexical', 'grammar', 'pronunciation'] as const;
export type ExamCriterionKey = (typeof criterionKeys)[number];

const reportSchema = z.object({
  overall: z.number().min(0).max(9),
  criteria: z.array(
    z.object({ key: z.enum(criterionKeys), band: z.number().min(0).max(9), comment: z.string() }),
  ),
  summary: z.string(),
  strengths: z.array(z.string()),
  pronunciation: z.string(),
  sounds: z.array(
    z.object({ word: z.string(), heard: z.string(), kind: z.string(), count: z.number().int() }),
  ),
  answers: z.array(z.object({ turn: z.number().int(), comment: z.string(), better: z.string() })),
  skills: z.array(z.object({ key: z.string(), why: z.string() })),
  stats: z.object({
    speakingSeconds: z.number(),
    words: z.number().int(),
    wordsPerMinute: z.number().int(),
    fillers: z.number().int(),
    longPauses: z.number().int(),
    facePresence: z.number().int().optional(),
  }),
});
export type ExamReport = z.infer<typeof reportSchema>;

/**
 * signin: not signed in; limit: the learner's tests for today are used; unavailable: the AI is busy or the shared
 * quota is used up; expired: the test is gone (left too long, or the server restarted); short: fewer than two
 * answers to mark; busy: an answer is still being heard; invalid: the server refused the recording or reply.
 */
export type ExamErrorKind =
  'signin' | 'limit' | 'unavailable' | 'expired' | 'short' | 'busy' | 'invalid' | 'network';

export class ExamError extends Error {
  constructor(readonly kind: ExamErrorKind) {
    super(kind);
  }
}

export function errorKind(status: number): ExamErrorKind {
  if (status === 401) return 'signin';
  if (status === 429) return 'limit';
  if (status === 404) return 'expired';
  if (status === 422) return 'short';
  if (status === 409) return 'busy';
  if (status === 400 || status === 413) return 'invalid';
  return 'unavailable';
}

async function call<S extends z.ZodTypeAny>(
  schema: S,
  path: string,
  init?: RequestInit,
): Promise<z.output<S>> {
  let response: Response;
  try {
    response = await authFetch(path, init);
  } catch (error) {
    throw new ExamError(
      error instanceof AuthError && error.kind === 'network' ? 'network' : 'signin',
    );
  }
  if (!response.ok) throw new ExamError(errorKind(response.status));
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ExamError('invalid');
  return parsed.data;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const examStatus = () => call(statusSchema, '/api/speaking/exam/status');

export const startExam = (mode: ExamMode, language: 'vi' | 'en') =>
  call(startedSchema, '/api/speaking/exam', json({ mode, language }));

export const sendAnswer = (id: string, wav: Blob) =>
  call(heardSchema, `/api/speaking/exam/${encodeURIComponent(id)}/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body: wav,
  });

export const finishExam = (id: string, facePresence: number | null) =>
  call(reportSchema, `/api/speaking/exam/${encodeURIComponent(id)}/finish`, json({ facePresence }));

/** The band as a percentage for the shared attempt log (band 9 is 100). */
export const bandScore = (band: number) => Math.round((Math.max(0, Math.min(9, band)) / 9) * 100);

/** Where the app practises each skill the report suggests, with its name. */
export const skillLinks: Record<string, { path: string; vi: string; en: string }> = {
  sounds: {
    path: '/speaking',
    vi: 'Luyện âm khó (th, âm cuối…)',
    en: 'Hard sounds (th, final consonants…)',
  },
  stress: { path: '/listening', vi: 'Trọng âm và ngữ điệu', en: 'Word stress and intonation' },
  fluency: {
    path: '/speaking',
    vi: 'Nói trôi chảy, ít ngập ngừng',
    en: 'Speaking without long pauses',
  },
  extend: {
    path: '/speaking',
    vi: 'Phát triển câu trả lời bằng lý do, ví dụ',
    en: 'Extending answers with reasons and examples',
  },
  linking: { path: '/grammar', vi: 'Từ nối và mạch lạc', en: 'Linking words and coherence' },
  tenses: { path: '/grammar', vi: 'Các thì của động từ', en: 'Verb tenses' },
  complex: { path: '/grammar', vi: 'Câu phức', en: 'Complex sentences' },
  vocabulary: { path: '/vocabulary', vi: 'Từ vựng theo chủ đề', en: 'Topic vocabulary' },
  collocations: { path: '/vocabulary', vi: 'Cụm từ đi kèm (collocations)', en: 'Collocations' },
  listening: { path: '/listening', vi: 'Nghe hiểu câu hỏi', en: 'Understanding the question' },
};

export const criterionNames: Record<ExamCriterionKey, [string, string]> = {
  fluency: ['Trôi chảy và mạch lạc', 'Fluency and coherence'],
  lexical: ['Vốn từ vựng', 'Lexical resource'],
  grammar: ['Ngữ pháp: đa dạng và chính xác', 'Grammatical range and accuracy'],
  pronunciation: ['Phát âm', 'Pronunciation'],
};

export const soundKindNames: Record<string, [string, string]> = {
  th: ['âm th', 'th sound'],
  'final consonant': ['âm cuối', 'final consonant'],
  vowel: ['nguyên âm', 'vowel'],
  consonant: ['phụ âm', 'consonant'],
  'word stress': ['trọng âm', 'word stress'],
  unclear: ['chưa rõ', 'unclear'],
};

export interface ExamLine {
  who: 'examiner' | 'learner';
  part: number;
  text: string;
  seconds?: number;
}

/** The test as plain text, for the learner to keep: the report, then the whole conversation. */
export function reportText(
  report: ExamReport,
  lines: ExamLine[],
  mode: ExamMode,
  bi: (vi: string, en: string) => string,
  date = new Date(),
): string {
  const out: string[] = [
    `EnglishUp · ${bi('Thi nói IELTS với AI', 'AI IELTS speaking test')} (${mode === 'full' ? bi('đầy đủ', 'full') : bi('ngắn', 'short')}) · ${date.toLocaleDateString()}`,
    '',
    `${bi('Band ước lượng', 'Estimated band')}: ${report.overall.toFixed(1)}`,
    ...report.criteria.map((c) => `- ${bi(...criterionNames[c.key])}: ${c.band}. ${c.comment}`),
    '',
    report.summary,
  ];
  if (report.pronunciation)
    out.push('', `${bi('Phát âm', 'Pronunciation')}: ${report.pronunciation}`);
  if (report.skills.length)
    out.push(
      '',
      `${bi('Kỹ năng cần luyện', 'Skills to practise')}:`,
      ...report.skills.map(
        (s) =>
          `- ${skillLinks[s.key] ? bi(skillLinks[s.key].vi, skillLinks[s.key].en) : s.key}: ${s.why}`,
      ),
    );
  out.push('', `${bi('Hội thoại', 'Conversation')}:`);
  // The server numbers only the answers it heard, so a silent answer has no number.
  let turn = 0;
  for (const line of lines) {
    const heard = line.who === 'learner' && line.text.length > 0;
    if (heard) turn++;
    out.push(
      line.who === 'examiner'
        ? `${bi('Giám khảo', 'Examiner')}: ${line.text}`
        : heard
          ? `${bi('Bạn', 'You')} [${turn}]: ${line.text}`
          : `${bi('Bạn', 'You')}: (${bi('không nghe thấy câu trả lời', 'no answer heard')})`,
    );
    const note = heard ? report.answers.find((a) => a.turn === turn) : undefined;
    if (note)
      out.push(
        `  → ${note.comment}${note.better ? `\n  ${bi('Gợi ý', 'Better')}: ${note.better}` : ''}`,
      );
  }
  return out.join('\n');
}
