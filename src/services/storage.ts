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

const normalize = (email: string) => email.trim().toLowerCase();

/** The account created on this device a moment ago: the guest who made it brings their progress along. */
let createdAccount: string | null = null;
export function markNewAccount(email: string) {
  createdAccount = normalize(email);
}

/**
 * Empties every learner table (the lesson library stays) and leaves fresh settings that keep only the device's
 * interface choices: owned by `owner`, or a guest's, who must take the level test again.
 */
async function startClean(owner?: string): Promise<Settings> {
  const current = await db.settings.get('main');
  const settings: Settings = {
    ...defaults,
    language: current?.language ?? defaults.language,
    learningLanguage: current?.learningLanguage ?? defaults.learningLanguage,
    accent: current?.accent ?? defaults.accent,
    rate: current?.rate ?? defaults.rate,
    theme: current?.theme ?? defaults.theme,
    ...(owner ? { accountEmail: owner, updated: 0 } : {}),
  };
  await db.transaction('rw', userTables(), async () => {
    for (const table of userTables()) await table.clear();
    await db.settings.put(settings);
  });
  return settings;
}

/**
 * Makes this device hold only the signing-in account's learning data, before the first sync. The same account keeps
 * what is here. A guest who has just created this account brings their progress and level test along. Anyone else's
 * data (another account's, or a guest's on an existing account) is cleared, and the sync brings the account's own
 * data, its level test and path included, down from the server.
 */
export async function prepareAccountSettings(email: string): Promise<Settings> {
  const normalized = normalize(email);
  const created = createdAccount === normalized;
  createdAccount = null;
  const current = await db.settings.get('main');
  const owner = current?.accountEmail ? normalize(current.accountEmail) : undefined;
  if (current && owner === normalized) return current;
  if (current && !owner && created) {
    const claimed: Settings = {
      ...current,
      accountEmail: normalized,
      updated: Math.max(Date.now(), (current.updated ?? 0) + 1),
    };
    await db.settings.put(claimed);
    return claimed;
  }
  return startClean(normalized);
}

/**
 * Called by the sign-in page after a Google or Gmail sign-in. Such an account no longer skips the level test: like
 * every account it takes the test once, and its own result chooses its path; an account that has a result already
 * gets it back from the sync.
 */
export async function ensureGmailLearnerReady(email: string): Promise<Settings> {
  return (await db.settings.get('main')) ?? prepareAccountSettings(email);
}

/**
 * Signing out leaves the device to the next learner: the account's learning data is cleared from it (the lesson
 * library and interface choices stay), and the next guest takes the level test again.
 */
export async function clearOwnedSettingsOnSignOut(): Promise<Settings> {
  return startClean();
}
