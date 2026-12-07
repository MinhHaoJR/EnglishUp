import { z } from 'zod';
import { fetchJson, authFetch, ApiError, readApiError } from './auth';

const citationSchema = z.object({
  n: z.number().int().positive(),
  sourceType: z.string(),
  sourceId: z.string(),
  title: z.string(),
  score: z.number(),
});
export type Citation = z.infer<typeof citationSchema>;

const replySchema = z.object({
  conversationId: z.string().uuid(),
  answer: z.string(),
  citations: z.array(citationSchema),
  questionsLeft: z.number().int().nonnegative(),
});
export type AssistantReply = z.infer<typeof replySchema>;

const conversationsSchema = z.array(
  z.object({ id: z.string().uuid(), title: z.string(), updatedAt: z.string() }),
);
export type ConversationSummary = z.infer<typeof conversationsSchema>[number];

const messagesSchema = z.array(
  z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
    createdAt: z.string(),
    citations: z.array(citationSchema),
  }),
);
export type ChatMessage = z.infer<typeof messagesSchema>[number];

export const MAX_QUESTION_LENGTH = 1000;

const metaEventSchema = z.object({
  conversationId: z.string().uuid(),
  questionsLeft: z.number().int().nonnegative(),
});
const deltaEventSchema = z.object({ text: z.string() });
const errorEventSchema = z.object({ status: z.number().int().optional() });

export type AskStreamCallbacks = {
  onMeta?: (conversationId: string, questionsLeft: number) => void;
  onDelta?: (text: string) => void;
};

/** Rejects with ApiError 429 when today's questions are used up, 503 when the AI quota is. */
export const ask = (question: string, conversationId: string | null) =>
  fetchJson(replySchema, '/api/assistant/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: question.trim(), conversationId }),
  });

function parseSseBlock(block: string): { event: string; data: string } | null {
  const lines = block.split('\n');
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') dataLines.push(value);
  }
  if (!dataLines.length) return null;
  return { event, data: dataLines.join('\n') };
}

/**
 * Asks Tutor Tom and streams answer chunks over SSE when the server offers `text/event-stream`, falling back
 * seamlessly to a plain JSON reply (e.g. in tests or proxies that buffer JSON).
 */
export async function askStream(
  question: string,
  conversationId: string | null,
  callbacks: AskStreamCallbacks = {},
): Promise<AssistantReply> {
  const response = await authFetch('/api/assistant/ask', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
    },
    body: JSON.stringify({ question: question.trim(), conversationId }),
  });
  if (!response.ok) throw await readApiError(response);

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    return replySchema.parse(await response.json());
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalReply: AssistantReply | null = null;

  const handleBlock = (raw: string) => {
    const parsedEvent = parseSseBlock(raw);
    if (!parsedEvent) return;
    const payload: unknown = JSON.parse(parsedEvent.data);
    if (parsedEvent.event === 'meta') {
      const meta = metaEventSchema.parse(payload);
      callbacks.onMeta?.(meta.conversationId, meta.questionsLeft);
    } else if (parsedEvent.event === 'delta') {
      const delta = deltaEventSchema.parse(payload);
      if (delta.text) callbacks.onDelta?.(delta.text);
    } else if (parsedEvent.event === 'done') {
      finalReply = replySchema.parse(payload);
    } else if (parsedEvent.event === 'error') {
      const err = errorEventSchema.parse(payload);
      throw new ApiError(err.status ?? 503);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n');
      let boundary: number;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (block.trim()) handleBlock(block);
      }
    }
    if (done) {
      buffer += decoder.decode().replace(/\r\n/g, '\n');
      if (buffer.trim()) handleBlock(buffer);
      break;
    }
  }

  if (!finalReply) throw new ApiError(502);
  return finalReply;
}

export const fetchConversations = () =>
  fetchJson(conversationsSchema, '/api/assistant/conversations');

export const fetchConversation = (id: string) =>
  fetchJson(messagesSchema, `/api/assistant/conversations/${id}`);

export async function deleteConversation(id: string) {
  const response = await authFetch(`/api/assistant/conversations/${id}`, { method: 'DELETE' });
  if (!response.ok) throw await readApiError(response);
}

/** Where a cited source can be practised in the app. */
export const sourcePath = (sourceType: string) =>
  ({
    word: '/vocabulary',
    reading: '/reading',
    listening: '/listening',
    writing: '/writing',
    grammar: '/grammar',
    guide: '/',
    roadmap: '/roadmap',
    quiz: '/game?mode=grammar',
    relation: '/vocabulary?tab=relations',
    speaking: '/speaking',
  })[sourceType] ?? '/';
