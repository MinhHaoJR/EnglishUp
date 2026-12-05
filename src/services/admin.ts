import { z } from 'zod';
import { create } from 'zustand';
import { ApiError, authFetch, fetchJson, useAuth } from './auth';

/**
 * Whether the signed-in account is in the server's Admin role (checked on the server, not trusted).
 * `checkedFor` is the email the answer belongs to, so a page never acts on the previous account's answer.
 */
export const useAdmin = create<{ isAdmin: boolean; checkedFor: string | null }>(() => ({
  isAdmin: false,
  checkedFor: null,
}));

const meSchema = z.object({ email: z.string(), isAdmin: z.boolean() });

export async function refreshAdmin() {
  const email = useAuth.getState().email;
  if (!email) return useAdmin.setState({ isAdmin: false, checkedFor: null });
  let isAdmin = false;
  try {
    isAdmin = (await fetchJson(meSchema, '/api/me')).isAdmin;
  } catch {
    /* Offline or rejected: treat as a learner; the server still guards /api/admin. */
  }
  // Another account signed in meanwhile: its own check will answer.
  if (useAuth.getState().email === email) useAdmin.setState({ isAdmin, checkedFor: email });
}

/**
 * Tells the server the app is open: once now, every minute while the tab is visible, and when it
 * becomes visible again. The admin page counts anyone seen in the last two minutes as online.
 */
export function startPresence(intervalMs = 60_000) {
  const beat = () => {
    if (!useAuth.getState().email || document.visibilityState !== 'visible') return;
    void authFetch('/api/presence', { method: 'POST' }).catch(() => undefined);
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') beat();
  };
  const stopAuth = useAuth.subscribe((state, previous) => {
    if (state.email === previous.email) return;
    beat();
    void refreshAdmin();
  });
  beat();
  void refreshAdmin();
  const timer = setInterval(beat, intervalMs);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    stopAuth();
  };
}

const overviewSchema = z.object({
  users: z.number().int(),
  online: z.number().int(),
  offline: z.number().int(),
  activeToday: z.number().int(),
  locked: z.number().int(),
  admins: z.number().int(),
  attemptsToday: z.number().int(),
  questionsToday: z.number().int(),
  gamesToday: z.number().int(),
  knowledgeChunks: z.number().int(),
  onlineWindowSeconds: z.number().int(),
  at: z.string(),
});
export type Overview = z.infer<typeof overviewSchema>;

const usersSchema = z.array(
  z.object({
    id: z.string(),
    email: z.string(),
    displayName: z.string().nullish(),
    showOnLeaderboard: z.boolean(),
    isAdmin: z.boolean(),
    locked: z.boolean(),
    lastSeenAt: z.string().nullish(),
    online: z.boolean(),
    points: z.number().int(),
    attempts: z.number().int(),
  }),
);
export type AdminUser = z.infer<typeof usersSchema>[number];

export const fetchOverview = () => fetchJson(overviewSchema, '/api/admin/overview');

export const fetchUsers = (search = '') =>
  fetchJson(
    usersSchema,
    `/api/admin/users${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`,
  );

async function post(path: string, body?: unknown) {
  const response = await authFetch(path, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new ApiError(response.status);
}

export const setLocked = (id: string, locked: boolean) =>
  post(`/api/admin/users/${encodeURIComponent(id)}/lock`, { locked });

export const setAdminRole = (id: string, isAdmin: boolean) =>
  post(`/api/admin/users/${encodeURIComponent(id)}/admin`, { isAdmin });

export const hideFromLeaderboard = (id: string) =>
  post(`/api/admin/users/${encodeURIComponent(id)}/hide`);

/** How a delete ended: removed now, or already gone (another admin or another tab got there first). */
export type DeleteResult = 'deleted' | 'already-deleted';

/**
 * Deletes an account and everything it owns. Rejects with ApiError on any other answer; a bare 404 means
 * the server has no delete route (an older build), which is not the same as an account that is gone.
 */
export async function deleteUser(id: string): Promise<DeleteResult> {
  const path = `/api/admin/users/${encodeURIComponent(id)}`;
  let response = await authFetch(path, { method: 'DELETE' });
  // A proxy that refuses DELETE: the server takes the same request as a POST.
  if (response.status === 405) response = await authFetch(`${path}/delete`, { method: 'POST' });
  if (response.ok) return 'deleted';
  if (response.status === 404 && (await errorCode(response)) === 'account_not_found')
    return 'already-deleted';
  throw new ApiError(response.status);
}

/** The `error` field of a JSON error reply, if there is one. */
async function errorCode(response: Response) {
  try {
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null && 'error' in body ? String(body.error) : null;
  } catch {
    return null;
  }
}

const ragSourceStatsSchema = z.object({
  sourceType: z.string(),
  totalSources: z.number().int(),
  embedded: z.number().int(),
  pending: z.number().int(),
  stale: z.number().int(),
});
export type RagSourceStats = z.infer<typeof ragSourceStatsSchema>;

const ragStatusSchema = z.object({
  embeddingModel: z.string(),
  totalChunks: z.number().int(),
  totalSources: z.number().int(),
  embedded: z.number().int(),
  pending: z.number().int(),
  stale: z.number().int(),
  byType: z.array(ragSourceStatsSchema),
});
export type RagStatus = z.infer<typeof ragStatusSchema>;

const ragChunkSchema = z.object({
  id: z.number().int(),
  sourceType: z.string(),
  sourceId: z.string(),
  title: z.string(),
  text: z.string(),
  embeddingModel: z.string(),
  contentHash: z.string(),
  stale: z.boolean(),
});
export type RagChunk = z.infer<typeof ragChunkSchema>;

const ragChunkPageSchema = z.object({
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  items: z.array(ragChunkSchema),
});
export type RagChunkPage = z.infer<typeof ragChunkPageSchema>;

const ingestReportSchema = z.object({
  added: z.number().int(),
  updated: z.number().int(),
  unchanged: z.number().int(),
  removed: z.number().int(),
  remaining: z.number().int(),
});
export type IngestReport = z.infer<typeof ingestReportSchema>;

const ragSearchHitSchema = z.object({
  chunkId: z.number().int(),
  sourceType: z.string(),
  sourceId: z.string(),
  title: z.string(),
  text: z.string(),
  score: z.number(),
});
export type RagSearchHit = z.infer<typeof ragSearchHitSchema>;

const ragCleanupSchema = z.object({ removed: z.number().int() });

async function sendJson<T>(
  path: string,
  method: 'POST' | 'DELETE',
  // The output type: a schema with .catch() accepts any input.
  schema?: z.ZodType<T, z.ZodTypeDef, unknown>,
  body?: unknown,
) {
  const response = await authFetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new ApiError(response.status);
  return schema ? schema.parse(await response.json()) : (undefined as T);
}

export const fetchRagStatus = () => fetchJson(ragStatusSchema, '/api/admin/rag/status');

export function fetchRagChunks(params: {
  sourceType?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}) {
  const qs = new URLSearchParams();
  if (params.sourceType) qs.set('sourceType', params.sourceType);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.pageSize !== undefined) qs.set('pageSize', String(params.pageSize));
  const query = qs.toString();
  return fetchJson(ragChunkPageSchema, `/api/admin/rag/chunks${query ? `?${query}` : ''}`);
}

export const ingestRag = (input: { max?: number; sourceType?: string }) =>
  sendJson('/api/admin/rag/ingest', 'POST', ingestReportSchema, {
    max: input.max ?? 100,
    sourceType: input.sourceType || null,
  });

export const cleanupRag = () => sendJson('/api/admin/rag/cleanup', 'POST', ragCleanupSchema);

export const deleteRagChunk = (id: number) => sendJson(`/api/admin/rag/chunks/${id}`, 'DELETE');

export const testRagSearch = (query: string, k = 5) =>
  sendJson('/api/admin/rag/search', 'POST', z.array(ragSearchHitSchema), { query, k });

/*
 * Documents an admin adds to Tom's knowledge. The server reads files (txt, md, csv, json), cleans and checks
 * every document and shows how it will be split, without saving; the admin then confirms what to add.
 */
const documentIssueSchema = z.object({
  code: z.string(),
  // error: cannot be added; warning: the admin must look first; info: changed for them.
  severity: z.enum(['error', 'warning', 'info']).catch('info'),
  detail: z.string().nullish(),
  count: z.number().int().nullish(),
});
export type DocumentIssue = z.infer<typeof documentIssueSchema>;

const documentPreviewSchema = z.object({
  title: z.string(),
  fileName: z.string().nullish(),
  text: z.string(),
  words: z.number().int(),
  hash: z.string(),
  ready: z.boolean(),
  issues: z.array(documentIssueSchema),
  chunks: z.array(z.object({ title: z.string(), text: z.string(), words: z.number().int() })),
});
export type DocumentPreview = z.infer<typeof documentPreviewSchema>;

const documentPreviewResultSchema = z.object({
  files: z.array(
    z.object({
      fileName: z.string(),
      format: z.string(),
      documents: z.number().int(),
      issues: z.array(documentIssueSchema),
    }),
  ),
  documents: z.array(documentPreviewSchema),
  readyDocuments: z.number().int(),
  readyChunks: z.number().int(),
});
export type DocumentPreviewResult = z.infer<typeof documentPreviewResultSchema>;

const documentCreateResultSchema = z.object({
  saved: z.array(z.object({ id: z.number().int(), title: z.string(), chunks: z.number().int() })),
  embedded: z.number().int(),
  remaining: z.number().int(),
  // quota, busy or unavailable: the documents are saved and wait for the next embedding run.
  embedError: z.string().nullish(),
});
export type DocumentCreateResult = z.infer<typeof documentCreateResultSchema>;

const knowledgeDocumentSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  fileName: z.string().nullish(),
  words: z.number().int(),
  chunks: z.number().int(),
  embedded: z.number().int(),
  createdAt: z.string(),
  createdBy: z.string(),
});
export type KnowledgeDocument = z.infer<typeof knowledgeDocumentSchema>;

export type DocumentInput = { title: string; text: string; fileName?: string | null };

export const previewRagDocuments = (input: {
  files?: { fileName: string; content: string }[];
  documents?: DocumentInput[];
}) =>
  sendJson('/api/admin/rag/documents/preview', 'POST', documentPreviewResultSchema, {
    files: input.files ?? [],
    documents: input.documents ?? [],
  });

export const createRagDocuments = (documents: DocumentInput[]) =>
  sendJson('/api/admin/rag/documents', 'POST', documentCreateResultSchema, { documents });

export const fetchRagDocuments = () =>
  fetchJson(z.array(knowledgeDocumentSchema), '/api/admin/rag/documents');

export const deleteRagDocument = (id: number) =>
  sendJson(`/api/admin/rag/documents/${id}`, 'DELETE');
