import { z } from 'zod';
import { create } from 'zustand';
import {
  dictations,
  listenings,
  quizzes,
  readings,
  roadmaps,
  tenses,
  guides,
  speakingPrompts,
  structures,
  translations,
  vocabulary,
  writingPrompts,
} from '../data/content';
import {
  dictationSchema,
  listeningSchema,
  quizSchema,
  readingSchema,
  roadmapSchema,
  tenseSchema,
  guideSchema,
  speakingSchema,
  structureSchema,
  translationSchema,
  wordSchema,
  writingSchema,
} from '../data/schema';
import { wordRelationSchema, wordRelations } from '../data/wordRelations';
import { ApiError, authFetch } from './auth';
import { db } from './storage';

/**
 * Each kind of learning item in the server's library, with the app's schema and the live list the pages read.
 * The lists are rebuilt in place, so every page keeps importing them from data/content.
 */
export const contentKinds = {
  word: { schema: wordSchema, items: vocabulary },
  structure: { schema: structureSchema, items: structures },
  reading: { schema: readingSchema, items: readings },
  listening: { schema: listeningSchema, items: listenings },
  dictation: { schema: dictationSchema, items: dictations },
  speaking: { schema: speakingSchema, items: speakingPrompts },
  writing: { schema: writingSchema, items: writingPrompts },
  translation: { schema: translationSchema, items: translations },
  relation: { schema: wordRelationSchema, items: wordRelations },
  quiz: { schema: quizSchema, items: quizzes },
  roadmap: { schema: roadmapSchema, items: roadmaps },
  tense: { schema: tenseSchema, items: tenses },
  guide: { schema: guideSchema, items: guides },
} as const;
export type ContentKind = keyof typeof contentKinds;
type Item = { id: string };

const rowSchema = z.object({
  kind: z.string(),
  id: z.string(),
  data: z.unknown(),
  hidden: z.boolean(),
  updatedAt: z.string(),
});
export type ContentRow = z.infer<typeof rowSchema>;
const rowsSchema = z.array(rowSchema);

function isContentRow(value: unknown): value is ContentRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.kind === 'string' &&
    typeof row.id === 'string' &&
    typeof row.hidden === 'boolean' &&
    typeof row.updatedAt === 'string'
  );
}

function validateRows(value: unknown): ContentRow[] | null {
  if (!Array.isArray(value)) return null;
  for (let i = 0; i < value.length; i++) {
    if (!isContentRow(value[i])) return null;
  }
  return value;
}

function parseRowsOrThrow(value: unknown): ContentRow[] {
  return validateRows(value) ?? rowsSchema.parse(value);
}

function sameRowsSnapshot(a: ContentRow[], b: ContentRow[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].id !== b[i].id ||
      a[i].kind !== b[i].kind ||
      a[i].hidden !== b[i].hidden ||
      a[i].updatedAt !== b[i].updatedAt
    ) {
      return false;
    }
  }
  return true;
}

/**
 * How long one download of the library may take, its retries and the body included. The free-plan API sleeps when
 * idle and can need most of a minute to wake; on a first visit there is no copy on the device to show meanwhile.
 */
const CONTENT_TIMEOUT_MS = 90_000;
/** Gateway answers while the API wakes up or restarts: worth asking again, unlike other refusals. */
const WAKING = new Set([502, 503, 504]);

/** Waits, or rejects as soon as the signal aborts. */
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

async function fetchContentResponse() {
  const signal = AbortSignal.timeout(CONTENT_TIMEOUT_MS);
  // A network failure (offline) ends at once, so the copy on the device takes over without a wait.
  for (let wait = 1_000; ; wait = Math.min(wait * 2, 8_000)) {
    const response = await fetch('/api/content', { signal });
    if (response.ok) return { response, etag: response.headers.get('etag') ?? undefined };
    if (!WAKING.has(response.status)) throw new ApiError(response.status);
    void Promise.resolve(response.body?.cancel()).catch(() => undefined);
    await pause(wait, signal);
  }
}

/** The whole library; the server's ETag lets the browser answer a repeat visit with a 304 instead of 1 MB. */
export async function fetchContentRows() {
  const { response } = await fetchContentResponse();
  return parseRowsOrThrow(await response.json());
}

/** Validates a row against the app's schema; null when it would break a page. */
export function parseRow(row: ContentRow): Item | null {
  const kind = contentKinds[row.kind as ContentKind];
  const parsed = kind?.schema.safeParse(row.data);
  return parsed?.success && parsed.data.id === row.id ? parsed.data : null;
}

/** Rebuilds every list from the rows, in the server's order. Hidden and invalid rows are skipped. */
export function applyContent(rows: ContentRow[]) {
  const buckets: Record<ContentKind, Item[]> = {
    word: [],
    structure: [],
    reading: [],
    listening: [],
    dictation: [],
    speaking: [],
    writing: [],
    translation: [],
    relation: [],
    quiz: [],
    roadmap: [],
    tense: [],
    guide: [],
  };
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.hidden) continue;
    const entry = contentKinds[row.kind as ContentKind];
    if (!entry) continue;
    const parsed = entry.schema.safeParse(row.data);
    if (parsed.success && parsed.data.id === row.id) {
      buckets[row.kind as ContentKind].push(parsed.data);
    }
  }
  for (const kind of Object.keys(contentKinds) as ContentKind[]) {
    const list = contentKinds[kind].items as Item[];
    list.splice(0, list.length, ...buckets[kind]);
  }
}

/** live: from the server; offline: the copy saved on this device; missing: neither, so there are no lessons. */
export type ContentStatus = 'loading' | 'live' | 'offline' | 'missing';
export const useContent = create<{ status: ContentStatus; revision: number }>(() => ({
  status: 'loading',
  revision: 0,
}));

let loading: Promise<void> | null = null;
let loadGeneration = 0;

/**
 * Loads the library once per app start (or again with force). Each download is saved in Dexie, so learners
 * keep practising offline; only the very first visit needs the network.
 */
export function loadContent(force = false) {
  if (!loading || force) {
    const gen = ++loadGeneration;
    loading = (async () => {
      const cachePromise = force
        ? Promise.resolve(undefined)
        : db.lessons.get('library').catch(() => undefined);
      const netPromise = fetchContentResponse();
      // Attach a noop catch so background/fallback paths never surface unhandled rejections.
      netPromise.catch(() => undefined);

      const cached = await cachePromise;
      if (gen !== loadGeneration) return;
      const cachedRows = validateRows(cached?.rows);

      if (cachedRows && !force) {
        applyContent(cachedRows);
        useContent.setState((s) => ({ status: 'offline', revision: s.revision + 1 }));
        // Keep the first paint instant using the offline library while refreshing in the background.
        void (async () => {
          try {
            const { response, etag } = await netPromise;
            if (gen !== loadGeneration) {
              void Promise.resolve(response.body?.cancel?.()).catch(() => undefined);
              return;
            }
            if (etag && cached?.etag && etag === cached.etag) {
              void Promise.resolve(response.body?.cancel?.()).catch(() => undefined);
              useContent.setState({ status: 'live' });
              return;
            }
            const freshRows = parseRowsOrThrow(await response.json());
            if (gen !== loadGeneration) return;
            if (!sameRowsSnapshot(cachedRows, freshRows)) {
              applyContent(freshRows);
              useContent.setState((s) => ({ status: 'live', revision: s.revision + 1 }));
            } else {
              useContent.setState({ status: 'live' });
            }
            void db.lessons
              .put({ id: 'library', rows: freshRows, etag, saved: Date.now() })
              .catch(() => undefined);
          } catch {
            // Keep the already-applied offline library when the network fails.
          }
        })();
        return;
      }

      try {
        const { response, etag } = await netPromise;
        const rows = parseRowsOrThrow(await response.json());
        if (gen !== loadGeneration) return;
        applyContent(rows);
        useContent.setState((s) => ({ status: 'live', revision: s.revision + 1 }));
        if (force) {
          await db.lessons
            .put({ id: 'library', rows, etag, saved: Date.now() })
            .catch(() => undefined);
        } else {
          void db.lessons
            .put({ id: 'library', rows, etag, saved: Date.now() })
            .catch(() => undefined);
        }
      } catch {
        const fallback = cached ?? (await db.lessons.get('library').catch(() => undefined));
        const fallbackRows = validateRows(fallback?.rows);
        if (gen !== loadGeneration) return;
        if (fallbackRows) {
          applyContent(fallbackRows);
          useContent.setState((s) => ({ status: 'offline', revision: s.revision + 1 }));
        } else useContent.setState({ status: 'missing' });
      }
    })();
  }
  return loading;
}

async function send(path: string, init: RequestInit) {
  const response = await authFetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new ApiError(response.status);
}
const address = (kind: ContentKind, id: string) =>
  `/api/admin/content/${kind}/${encodeURIComponent(id)}`;

export const saveContent = (kind: ContentKind, item: Item) =>
  send(address(kind, item.id), { method: 'PUT', body: JSON.stringify({ data: item }) });

export const hideContent = (kind: ContentKind, id: string, hidden: boolean) =>
  send(`${address(kind, id)}/hide`, { method: 'POST', body: JSON.stringify({ hidden }) });

/** Removes the item from the library for good; hiding is the reversible choice. */
export const deleteContent = (kind: ContentKind, id: string) =>
  send(address(kind, id), { method: 'DELETE' });

/** Why the server left one item of a bulk import out: it is malformed, already in the library or repeated in the batch. */
export type BulkSkip = {
  index: number;
  id: string;
  reason: 'invalid' | 'exists' | 'duplicate';
  errors?: unknown;
};
export type BulkResult = {
  added: string[];
  skipped: BulkSkip[];
  /** Added items the tutor has not learned yet (Quản lý RAG → Đồng bộ mục chờ). */
  pendingEmbedding: number;
  /** Items never sent because a batch failed; 0 when everything went through. */
  unsent: number;
  /** HTTP status of the failed batch, or 0 for a network failure. */
  failedStatus?: number;
};
export const BULK_BATCH = 500;
export const FILL_BATCH = 40;

const bulkReply = z.object({
  added: z.array(z.string()),
  skipped: z.array(
    z.object({
      index: z.number(),
      id: z.string().optional().default(''),
      reason: z.enum(['invalid', 'exists', 'duplicate']),
      errors: z.unknown().optional(),
    }),
  ),
  pendingEmbedding: z.number().optional().default(0),
});

/** Adds many items at once, 500 per request. A failed batch stops the rest and is reported, not thrown. */
export async function bulkAddContent(kind: ContentKind, items: Item[]): Promise<BulkResult> {
  const result: BulkResult = { added: [], skipped: [], pendingEmbedding: 0, unsent: 0 };
  for (let start = 0; start < items.length; start += BULK_BATCH) {
    const batch = items.slice(start, start + BULK_BATCH);
    try {
      const response = await authFetch(`/api/admin/content/${kind}/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: batch }),
      });
      if (!response.ok) throw new ApiError(response.status);
      const reply = bulkReply.parse(await response.json());
      result.added.push(...reply.added);
      result.skipped.push(...reply.skipped.map((s) => ({ ...s, index: s.index + start })));
      // Each batch reports the items it added that the tutor has not learned yet; the total is their sum.
      result.pendingEmbedding += reply.pendingEmbedding;
    } catch (e) {
      result.unsent = items.length - start;
      result.failedStatus = e instanceof ApiError ? e.status : 0;
      break;
    }
  }
  return result;
}

/** What the AI knows about the words a learner typed in: the rest of the entry. */
export const filledWordSchema = z.object({
  word: z.string().optional().default(''),
  ipa: z.string().optional().default(''),
  pos: z.string().optional().default(''),
  meaning: z.string().optional().default(''),
  definition: z.string().optional().default(''),
  example: z.string().optional().default(''),
  level: z.string().optional().default(''),
});
export type FilledWord = z.infer<typeof filledWordSchema>;
export type WordHint = {
  word: string;
  meaning?: string;
  pos?: string;
  level?: string;
  topic?: string;
};

/**
 * Asks the AI to complete vocabulary entries, 40 per request, in order. `results[i]` belongs to `hints[i]`
 * and is null when its batch failed (503: the AI is busy or out of quota; 502: it answered badly).
 */
export async function fillWords(
  hints: WordHint[],
  onProgress?: (done: number) => void,
): Promise<{ results: (FilledWord | null)[]; failedStatus?: number }> {
  const results: (FilledWord | null)[] = hints.map(() => null);
  for (let start = 0; start < hints.length; start += FILL_BATCH) {
    const batch = hints.slice(start, start + FILL_BATCH);
    try {
      const response = await authFetch('/api/admin/content/word/fill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: batch }),
      });
      if (!response.ok) throw new ApiError(response.status);
      const reply = z.object({ items: z.array(filledWordSchema) }).parse(await response.json());
      if (reply.items.length !== batch.length) throw new ApiError(502);
      reply.items.forEach((item, i) => (results[start + i] = item));
      onProgress?.(start + batch.length);
    } catch (e) {
      return { results, failedStatus: e instanceof ApiError ? e.status : 0 };
    }
  }
  return { results };
}
