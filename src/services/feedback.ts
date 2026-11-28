import { z } from 'zod';
import { ApiError, AuthError, fetchJson, useAuth } from './auth';

export const criterionKeys = ['task', 'coherence', 'vocabulary', 'grammar'] as const;
export type CriterionKey = (typeof criterionKeys)[number];
export type Criterion = { key: CriterionKey; score: number; comment: string };
/** A mistake quoted from the learner's text; correction is empty when a rule cannot propose one. */
export type WritingIssue = {
  original: string;
  correction: string;
  explanation: string;
  type: string;
};
/** Why the AI did not grade: not signed in, today's AI gradings used up, or the AI was unavailable. */
export type FallbackReason = 'signin' | 'limit' | 'unavailable';
export type Feedback = {
  source: 'ai' | 'rules';
  score: number;
  scores: Record<CriterionKey, number>;
  criteria: Criterion[];
  errors: WritingIssue[];
  strengths: string[];
  improvements: string[];
  /** Notes kept with the submission and shown in the history. */
  notes: string[];
  wordCount: number;
  sentenceLengths: number[];
  summary?: string;
  cefr?: string;
  rewrite?: string;
  gradesLeft?: number;
  fallback?: FallbackReason;
};
export interface FeedbackProvider {
  evaluate(
    text: string,
    range: { minWords: number; maxWords: number },
    language: 'vi' | 'en',
  ): Promise<Feedback>;
}
export const learnerPatterns = [
  {
    pattern: /\bdiscuss\s+about\b/i,
    vi: '“Discuss” đi trực tiếp với tân ngữ: “discuss the problem”, không dùng “about”.',
    en: 'Use “discuss the problem”; discuss takes a direct object, without about.',
  },
  {
    pattern: /\bi\s+am\s+agree\b/i,
    vi: '“Agree” là động từ: viết “I agree”, không viết “I am agree”.',
    en: 'Agree is a verb: write “I agree”, not “I am agree”.',
  },
  {
    pattern: /\bmore\s+better\b/i,
    vi: '“Better” đã là dạng so sánh hơn; bỏ “more”.',
    en: 'Better is already comparative; remove more.',
  },
  {
    pattern: /\b(he|she|it)\s+don['’]t\b/i,
    vi: 'Với he/she/it, dùng “doesn’t” + động từ nguyên mẫu.',
    en: 'Use “doesn’t” plus the base verb with he, she or it.',
  },
  {
    pattern: /\bdepend\s+of\b/i,
    vi: 'Dùng “depend on”, không dùng “depend of”.',
    en: 'Use “depend on”, not “depend of”.',
  },
  {
    pattern: /\b(informations|advices|equipments)\b/i,
    vi: 'Information, advice và equipment thường không đếm được; không thêm -s.',
    en: 'Information, advice and equipment are normally uncountable; do not add -s.',
  },
  {
    pattern: /\bvery\s+like\b/i,
    vi: 'Để nói rất thích, dùng “really like” hoặc “like … very much”.',
    en: 'Use “really like” or “like … very much”, not “very like”.',
  },
  {
    pattern: /\balthough\b[^.!?]+\bbut\b/i,
    vi: 'Không dùng đồng thời “although” và “but” để nối cùng hai mệnh đề.',
    en: 'Avoid using both although and but to connect the same two clauses.',
  },
  {
    pattern: /\bbecause\b[^.!?]+\bso\b/i,
    vi: 'Khi “because” đã nối nguyên nhân với kết quả, thường bỏ “so” ở mệnh đề chính.',
    en: 'When because already links the cause, usually omit so in the main clause.',
  },
  {
    pattern: /\bmake\s+homework\b/i,
    vi: 'Dùng cụm “do homework”, không dùng “make homework”.',
    en: 'Use “do homework”, not “make homework”.',
  },
];
export const countWords = (text: string) =>
  (text.match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g) ?? []).length;
const stopWords = new Set(
  'the a an i you he she it we they to of and or in on at is are was were be my your our this that for with as have has do will can'.split(
    ' ',
  ),
);
const linkingWords =
  /\b(because|however|therefore|although|also|first|firstly|then|finally|for example|in addition|but|so|after that|moreover|on the other hand|as a result)\b/gi;

export const criterionNames: Record<CriterionKey, [string, string]> = {
  task: ['Hoàn thành đề bài', 'Task achievement'],
  coherence: ['Mạch lạc & liên kết', 'Coherence & cohesion'],
  vocabulary: ['Từ vựng', 'Vocabulary'],
  grammar: ['Ngữ pháp & chính tả', 'Grammar & accuracy'],
};

/** Joins each criterion's comment, the errors and the next steps into the notes saved with a submission. */
function notesOf(feedback: Omit<Feedback, 'notes'>, language: 'vi' | 'en') {
  const name = (key: CriterionKey) => criterionNames[key][language === 'vi' ? 0 : 1];
  return [
    ...(feedback.summary ? [feedback.summary] : []),
    ...feedback.criteria.map((c) => `${name(c.key)} (${c.score}): ${c.comment}`),
    ...feedback.errors.map((e) =>
      `“${e.original}”${e.correction ? ` → “${e.correction}”` : ''}: ${e.explanation}`.trim(),
    ),
    ...feedback.improvements,
  ];
}

/**
 * Offline marking with simple rules: length against the target, linking, sentence variety, repetition, word variety,
 * capitals, end punctuation, spacing and common Vietnamese learner errors. A short text cannot show range, so every
 * criterion is scaled down until the text reaches the minimum length.
 */
export class RuleBasedProvider implements FeedbackProvider {
  async evaluate(
    text: string,
    range: { minWords: number; maxWords: number },
    language: 'vi' | 'en',
  ): Promise<Feedback> {
    const bi = (vi: string, en: string) => (language === 'vi' ? vi : en);
    const words = text.toLowerCase().match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
    const wordCount = countWords(text);
    const lengths = text
      .split(/[.!?]+/)
      .filter((x) => x.trim())
      .map(countWords);
    const said: Record<CriterionKey, string[]> = {
      task: [],
      coherence: [],
      vocabulary: [],
      grammar: [],
    };
    const errors: WritingIssue[] = [];
    const strengths: string[] = [];
    const improvements: string[] = [];

    // Task: only length can be checked offline.
    const within = wordCount >= range.minWords && wordCount <= range.maxWords;
    const task = within
      ? 100
      : wordCount < range.minWords
        ? Math.round((wordCount / range.minWords) * 100)
        : Math.max(30, 100 - Math.round(((wordCount - range.maxWords) / range.maxWords) * 100));
    said.task.push(
      within
        ? bi(
            `Độ dài ${wordCount} từ nằm trong mục tiêu ${range.minWords}–${range.maxWords}. Hãy tự kiểm tra đã trả lời đủ mọi ý của đề.`,
            `${wordCount} words is within the ${range.minWords}–${range.maxWords} target. Check that you answered every part of the prompt.`,
          )
        : bi(
            `Bài có ${wordCount} từ; mục tiêu là ${range.minWords}–${range.maxWords} từ.`,
            `Your text has ${wordCount} words; the target is ${range.minWords}–${range.maxWords}.`,
          ),
    );
    if (wordCount < range.minWords)
      improvements.push(
        bi(
          `Viết thêm khoảng ${range.minWords - wordCount} từ: phát triển từng ý trong đề bằng một câu giải thích hoặc ví dụ.`,
          `Add about ${range.minWords - wordCount} words: develop each point of the prompt with a reason or an example.`,
        ),
      );
    if (within) strengths.push(bi('Độ dài đúng yêu cầu.', 'The length meets the target.'));

    // Grammar and accuracy.
    let grammar = 100;
    for (const p of learnerPatterns) {
      const match = text.match(p.pattern);
      if (!match) continue;
      grammar -= 12;
      errors.push({
        original: match[0],
        correction: '',
        explanation: p[language],
        type: 'grammar',
      });
    }
    const lowerStart = text.match(/(?:^|[.!?]\s+)([a-z][a-z']*)/);
    const lowerI = text.match(/\bi\b/);
    if (lowerStart || lowerI) {
      grammar -= 10;
      const word = lowerI ? 'i' : lowerStart![1];
      errors.push({
        original: word,
        correction: word === 'i' ? 'I' : word[0].toUpperCase() + word.slice(1),
        explanation: bi(
          'Viết hoa chữ đầu câu và đại từ “I”.',
          'Capitalize sentence beginnings and the pronoun I.',
        ),
        type: 'punctuation',
      });
    }
    if (text.trim() && !/[.!?]["”']?$/.test(text.trim())) {
      grammar -= 10;
      said.grammar.push(
        bi('Câu cuối thiếu dấu kết thúc câu.', 'The final sentence needs end punctuation.'),
      );
    }
    if (/ {2,}|\s+[,.!?]|[,.!?][A-Za-z]/.test(text)) {
      grammar -= 8;
      said.grammar.push(
        bi(
          'Kiểm tra khoảng trắng: một dấu cách sau dấu câu, không có dấu cách trước dấu phẩy/chấm.',
          'Check spacing: one space after punctuation, none before a comma or period.',
        ),
      );
    }
    const ruleErrors = errors.length;
    if (ruleErrors)
      said.grammar.unshift(
        bi(
          `Có ${ruleErrors} lỗi theo các quy tắc đã kiểm tra; xem danh sách lỗi bên dưới.`,
          `${ruleErrors} rule-based error${ruleErrors > 1 ? 's' : ''} found; see the list below.`,
        ),
      );
    else if (wordCount)
      said.grammar.unshift(
        bi(
          'Không thấy lỗi thường gặp nào trong các quy tắc đã kiểm tra.',
          'No common errors found by the rules checked.',
        ),
      );

    // Coherence: sentences, their lengths and linking words.
    let coherence = 100;
    const links = new Set((text.match(linkingWords) ?? []).map((w) => w.toLowerCase()));
    if (lengths.some((n) => n > 30)) {
      coherence -= 15;
      said.coherence.push(
        bi(
          'Có câu dài hơn 30 từ. Thử tách câu để ý rõ hơn.',
          'A sentence exceeds 30 words. Consider splitting it for clarity.',
        ),
      );
    }
    if (lengths.length < 2) {
      coherence -= 20;
      said.coherence.push(
        bi(
          'Bài mới có một câu. Thử phát triển ý thành nhiều câu hoàn chỉnh.',
          'There is only one sentence. Develop your ideas into several complete sentences.',
        ),
      );
    } else if (Math.max(...lengths) - Math.min(...lengths) < 4) {
      coherence -= 10;
      said.coherence.push(
        bi(
          'Độ dài các câu khá giống nhau. Kết hợp câu ngắn và dài để tạo nhịp tự nhiên.',
          'Sentence lengths are similar. Mix shorter and longer sentences for a natural rhythm.',
        ),
      );
    }
    if (!links.size) {
      coherence -= 15;
      said.coherence.push(
        bi(
          'Chưa có từ nối. Cân nhắc “because”, “however”, “for example” khi phù hợp với ý.',
          'No linking words yet. Consider because, however or for example when they fit your meaning.',
        ),
      );
      improvements.push(
        bi(
          'Nối các ý bằng từ nối như “because”, “so”, “however”.',
          'Connect your ideas with linking words such as because, so or however.',
        ),
      );
    } else {
      said.coherence.unshift(
        bi(
          `Đã dùng từ nối: ${[...links].join(', ')}.`,
          `Linking words used: ${[...links].join(', ')}.`,
        ),
      );
      if (links.size >= 2) strengths.push(bi('Có dùng từ nối giữa các ý.', 'Ideas are linked.'));
    }

    // Vocabulary: repetition and the share of different content words.
    let vocabulary = 100;
    const content = words.filter((w) => !stopWords.has(w));
    const counts = new Map<string, number>();
    for (const w of content) counts.set(w, (counts.get(w) ?? 0) + 1);
    const repeated = [...counts].filter(([, n]) => n >= 3).map(([w]) => w);
    if (repeated.length) {
      vocabulary -= Math.min(30, repeated.length * 6);
      said.vocabulary.push(
        bi(
          `Từ lặp nhiều: ${repeated.join(', ')}. Giữ nếu cần rõ nghĩa, hoặc diễn đạt lại.`,
          `Frequently repeated words: ${repeated.join(', ')}. Keep them for clarity when needed, or rephrase.`,
        ),
      );
    }
    const variety = content.length ? counts.size / content.length : 0;
    if (content.length >= 20 && variety < 0.5) {
      vocabulary -= 10;
      said.vocabulary.push(
        bi(
          `Chỉ ${Math.round(variety * 100)}% từ nội dung là khác nhau. Thử dùng từ đồng nghĩa để đa dạng hơn.`,
          `Only ${Math.round(variety * 100)}% of content words differ. Try synonyms for more variety.`,
        ),
      );
    } else if (content.length >= 10) {
      said.vocabulary.push(
        bi(
          `${counts.size} từ nội dung khác nhau (${Math.round(variety * 100)}%).`,
          `${counts.size} different content words (${Math.round(variety * 100)}%).`,
        ),
      );
      if (variety >= 0.7) strengths.push(bi('Từ vựng khá đa dạng.', 'Varied vocabulary.'));
    }

    // A short text shows too little to score high anywhere.
    const shown = Math.min(1, 0.25 + 0.75 * (wordCount / Math.max(1, range.minWords)));
    if (shown < 1 && wordCount)
      for (const key of ['coherence', 'vocabulary', 'grammar'] as const)
        said[key].push(
          bi(
            'Bài quá ngắn nên điểm tiêu chí này bị giảm: chưa đủ câu chữ để thể hiện.',
            'The text is too short to show this criterion, so the score is reduced.',
          ),
        );
    const scaled = (n: number) => (wordCount ? Math.max(0, Math.round(n * shown)) : 0);
    const scores = {
      task: wordCount ? task : 0,
      coherence: scaled(coherence),
      vocabulary: scaled(vocabulary),
      grammar: scaled(grammar),
    };
    const result = {
      source: 'rules' as const,
      score: Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / 4),
      scores,
      criteria: criterionKeys.map((key) => ({
        key,
        score: scores[key],
        comment: said[key].join(' '),
      })),
      errors,
      strengths,
      improvements: improvements.slice(0, 3),
      wordCount,
      sentenceLengths: lengths,
    };
    return { ...result, notes: notesOf(result, language) };
  }
}

const aiSchema = z.object({
  score: z.number(),
  cefr: z.string(),
  summary: z.string(),
  criteria: z.array(
    z.object({ key: z.enum(criterionKeys), score: z.number(), comment: z.string() }),
  ),
  errors: z.array(
    z.object({
      original: z.string(),
      correction: z.string(),
      explanation: z.string(),
      type: z.string(),
    }),
  ),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  rewrite: z.string(),
  gradesLeft: z.number().int().nonnegative(),
});

/** Marks with the AI when the learner is signed in, and falls back to the offline rules otherwise. */
export async function gradeWriting(
  text: string,
  prompt: { id: string; minWords: number; maxWords: number },
  language: 'vi' | 'en',
): Promise<Feedback> {
  const rules = () => new RuleBasedProvider().evaluate(text, prompt, language);
  if (!useAuth.getState().email) return { ...(await rules()), fallback: 'signin' };
  try {
    const ai = await fetchJson(aiSchema, '/api/writing/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promptId: prompt.id, text, language }),
    });
    const offline = await rules();
    const scores = Object.fromEntries(ai.criteria.map((c) => [c.key, c.score])) as Record<
      CriterionKey,
      number
    >;
    const result = {
      source: 'ai' as const,
      score: ai.score,
      scores,
      criteria: ai.criteria,
      errors: ai.errors,
      strengths: ai.strengths,
      improvements: ai.improvements,
      summary: ai.summary || undefined,
      cefr: ai.cefr || undefined,
      rewrite: ai.rewrite || undefined,
      gradesLeft: ai.gradesLeft,
      wordCount: offline.wordCount,
      sentenceLengths: offline.sentenceLengths,
    };
    return { ...result, notes: notesOf(result, language) };
  } catch (error) {
    const reason: FallbackReason =
      error instanceof ApiError && error.status === 429
        ? 'limit'
        : error instanceof AuthError && error.kind === 'invalid'
          ? 'signin'
          : 'unavailable';
    return { ...(await rules()), fallback: reason };
  }
}
