import { vocabulary } from '../data/content';
import { seedRows } from '../data/seed';
import { applyContent, loadContent, useContent } from '../services/content';
import { db } from '../services/storage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(async () => {
  await db.lessons.clear();
  applyContent([]);
});

afterEach(async () => {
  applyContent(seedRows);
  vi.unstubAllGlobals();
  await db.lessons.clear();
});

test('a first visit waits for an API that is still waking up instead of giving up', async () => {
  // The free-plan API answers 502–504 through the proxy while it starts.
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response('waking up', { status: 503 }))
    .mockResolvedValueOnce(json(seedRows));
  vi.stubGlobal('fetch', fetchMock);

  await loadContent(true);

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(useContent.getState().status).toBe('live');
  expect(vocabulary.length).toBeGreaterThan(0);
  expect((await db.lessons.get('library'))?.rows).toHaveLength(seedRows.length);
});

test('other refusals are not asked again, so the learner hears about them at once', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('broken', { status: 500 }));
  vi.stubGlobal('fetch', fetchMock);

  await loadContent(true);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(useContent.getState().status).toBe('missing');
  expect(vocabulary).toHaveLength(0);
});
