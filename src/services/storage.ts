import Dexie, { type Table } from 'dexie';
import { z } from 'zod';
import { levelSchema, skillSchema, wordSchema, type Word, type Skill } from '../data/schema';
export const learningLanguageSchema = z.enum(['en', 'ja', 'zh']);
export type LearningLanguage = z.infer<typeof learningLanguageSchema>;
export const onboardingSchema = z.object({
  purpose: z.enum(['communication', 'work', 'exam', 'personal']),
  selfLevel: z.enum(['beginner', 'basic', 'intermediate', 'advanced']),
  dailyMinutes: z.number().int().min(10).max(240),
  completedAt: z.number(),
  version: z.number().int().positive().optional(),
});
export type OnboardingProfile = z.infer<typeof onboardingSchema>;
export const settingsSchema = z.object({
  id: z.literal('main'),
  language: z.enum(['vi', 'en']),
  learningLanguage: learningLanguageSchema.default('en'),
  accent: z.enum(['en-US', 'en-GB']),
  rate: z.number().min(0.5).max(1.5),
  theme: z.enum(['light', 'dark']),
  dailyGoal: z.number().int().min(1).max(120),
  newCards: z.number().int().min(0).max(100),
  transcript: z.boolean(),
  /** Initial study goal, self-rated level and daily study commitment from onboarding. */
  onboarding: onboardingSchema.optional(),
  /** Account email that owns the synced profile/onboarding state (absent for guest sessions). */
  accountEmail: z.string().optional(),
  /** The latest level assessment: estimated level (null = below A1), score out of 100, when. */
  placement: z
    .object({ level: levelSchema.nullable(), score: z.number().min(0).max(100), at: z.number() })
    .optional(),
  /** The learning path being followed, and the finished task ids of every path started. */
  roadmap: z
    .object({ id: z.string().min(1), done: z.record(z.string(), z.array(z.string())) })
    .optional(),
  /** Last local edit; orders account sync. */
  updated: z.number().nonnegative().optional(),
});
export type Settings = z.infer<typeof settingsSchema>;
export const defaults: Settings = {
  id: 'main',
  language: 'vi',
  learningLanguage: 'en',
  accent: 'en-US',
  rate: 1,
  theme: 'light',
  dailyGoal: 10,
  newCards: 10,
  transcript: false,
};
export const attemptSchema = z.object({
  id: z.string(),
  skill: skillSchema,
  score: z.number().min(0).max(100),
  duration: z.number().min(0),
  timestamp: z.number().nonnegative(),
  label: z.string(),
  learningLanguage: learningLanguageSchema.optional(),
});
export type Attempt = z.infer<typeof attemptSchema>;
export const reviewSchema = z.object({
  id: z.string(),
  ease: z.number().min(1.3),
  interval: z.number().nonnegative(),
  repetitions: z.number().int().nonnegative(),
  due: z.number(),
  introduced: z.number(),
  lastReviewed: z.number(),
  correct: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
export type Review = z.infer<typeof reviewSchema>;
export const draftSchema = z.object({ id: z.string(), text: z.string(), updated: z.number() });
export type Draft = z.infer<typeof draftSchema>;
export const submissionSchema = z.object({
  id: z.string(),
  promptId: z.string(),
  text: z.string(),
  timestamp: z.number(),
  score: z.number().min(0).max(100),
  feedback: z.array(z.string()),
});
export type Submission = z.infer<typeof submissionSchema>;
export const vocabularyStudySchema = z.object({
  id: z.string().min(1),
  selectedGroupId: z.string().min(1),
  visitedIds: z
    .array(z.string().min(1))
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate visited IDs'),
  updated: z.number().nonnegative(),
});
export type VocabularyStudy = z.infer<typeof vocabularyStudySchema>;
/** The last learning library downloaded from the server, for offline practice; not part of backups. */
export type Library = { id: 'library'; rows: unknown[]; saved: number; etag?: string };
export class EnglishDB extends Dexie {
  settings!: Table<Settings, string>;
  attempts!: Table<Attempt, string>;
  words!: Table<Word, string>;
  reviews!: Table<Review, string>;
  drafts!: Table<Draft, string>;
  submissions!: Table<Submission, string>;
  vocabularyStudy!: Table<VocabularyStudy, string>;
  lessons!: Table<Library, string>;
  constructor(name = 'englishup') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      attempts: 'id,skill,timestamp',
      words: 'id,word,topic',
      reviews: 'id,due,introduced',
      drafts: 'id',
      submissions: 'id,promptId,timestamp',
    });
    this.version(2).stores({ vocabularyStudy: 'id,updated' });
    this.version(3).stores({ lessons: 'id' });
  }
}
export const db = new EnglishDB();
export async function logAttempt(
  skill: Skill,
  score: number,
  started: number,
  label: string,
  learningLanguage: LearningLanguage = 'en',
) {
  await db.attempts.add({
    id: crypto.randomUUID(),
    skill,
    score: Math.max(0, Math.min(100, score)),
    duration: Math.max(1, Math.round((Date.now() - started) / 1000)),
    timestamp: Date.now(),
    label,
    learningLanguage,
  });
}
export const backupSchema = z.object({
  version: z.literal(1),
  settings: settingsSchema,
  attempts: z.array(attemptSchema),
  words: z.array(wordSchema),
  reviews: z.array(reviewSchema),
  drafts: z.array(draftSchema),
  submissions: z.array(submissionSchema),
  vocabularyStudy: z.array(vocabularyStudySchema).default([]),
});
export async function exportData() {
  return db.transaction('r', db.tables, async () => ({
    version: 1 as const,
    settings: (await db.settings.get('main')) ?? defaults,
    attempts: await db.attempts.toArray(),
    words: await db.words.toArray(),
    reviews: await db.reviews.toArray(),
    drafts: await db.drafts.toArray(),
    submissions: await db.submissions.toArray(),
    vocabularyStudy: await db.vocabularyStudy.toArray(),
  }));
}
/** The learner's own tables; the lesson library is server content and survives a reset or import. */
const userTables = () => db.tables.filter((table) => table.name !== 'lessons');
export async function resetData() {
  await db.transaction('rw', userTables(), async () => {
    for (const table of userTables()) await table.clear();
  });
}
export async function importData(raw: unknown) {
  const data = backupSchema.parse(raw);
  for (const list of [
    data.attempts,
    data.words,
    data.reviews,
    data.drafts,
    data.submissions,
    data.vocabularyStudy,
  ])
    if (new Set(list.map((x) => x.id)).size !== list.length) throw new Error('Duplicate IDs');
  await db.transaction('rw', userTables(), async () => {
    for (const table of userTables()) await table.clear();
    await db.settings.put(data.settings);
    await db.attempts.bulkAdd(data.attempts);
    await db.words.bulkAdd(data.words);
    await db.reviews.bulkAdd(data.reviews);
    await db.drafts.bulkAdd(data.drafts);
    await db.submissions.bulkAdd(data.submissions);
    await db.vocabularyStudy.bulkAdd(data.vocabularyStudy);
  });
}
export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Ensures guest or previously signed-in onboarding state is cleared before syncing a different
 * or freshly registered account, so first-time accounts never inherit another user's completion.
 */
export async function prepareAccountSettings(email: string): Promise<Settings> {
  const normalized = email.trim().toLowerCase();
  const current = await db.settings.get('main');
  if (current?.accountEmail?.trim().toLowerCase() === normalized) return current;
  const fresh: Settings = {
    ...defaults,
    language: current?.language ?? defaults.language,
    learningLanguage: current?.learningLanguage ?? defaults.learningLanguage,
    accent: current?.accent ?? defaults.accent,
    rate: current?.rate ?? defaults.rate,
    theme: current?.theme ?? defaults.theme,
    accountEmail: normalized,
    updated: 0,
  };
  await db.settings.put(fresh);
  return fresh;
}

/**
 * Ensures a Gmail / Google learner account has a default starter learning profile so signing in
 * with Gmail lands directly on the learning workspace (/) as a learner instead of /welcome.
 */
export async function ensureGmailLearnerReady(email: string): Promise<Settings> {
  const normalized = email.trim().toLowerCase();
  const current = (await db.settings.get('main')) ?? defaults;
  if (
    current.accountEmail?.trim().toLowerCase() === normalized &&
    current.placement &&
    current.onboarding?.version === 2
  ) {
    return current;
  }
  const now = Date.now();
  const readySettings: Settings = {
    ...current,
    id: 'main',
    accountEmail: normalized,
    onboarding: current.onboarding?.version === 2
      ? current.onboarding
      : {
          purpose: 'communication',
          selfLevel: 'beginner',
          dailyMinutes: 30,
          completedAt: now,
          version: 2,
        },
    placement: current.placement ?? { level: 'A1', score: 40, at: now },
    roadmap: current.roadmap ?? { id: 'rm-a1-a2', done: {} },
    updated: Math.max(now, (current.updated ?? 0) + 1),
  };
  await db.settings.put(readySettings);
  return readySettings;
}

/** Clears local onboarding/placement state on sign-out so subsequent guests must complete mandatory onboarding. */
export async function clearOwnedSettingsOnSignOut(): Promise<Settings | null> {
  const current = await db.settings.get('main');
  if (!current) return null;
  const guest: Settings = {
    ...defaults,
    language: current.language,
    learningLanguage: current.learningLanguage,
    accent: current.accent,
    rate: current.rate,
    theme: current.theme,
  };
  await db.settings.put(guest);
  return guest;
}
