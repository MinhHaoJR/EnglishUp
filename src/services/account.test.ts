import { needsLevelTest } from '../app/gate';
import { useAuth } from './auth';
import {
  clearOwnedSettingsOnSignOut,
  db,
  defaults,
  ensureGmailLearnerReady,
  markNewAccount,
  prepareAccountSettings,
  resetData,
  type Attempt,
} from './storage';
import { signOut, syncNow, useSync } from './sync';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const attempt = (id: string): Attempt => ({
  id,
  skill: 'reading',
  score: 80,
  duration: 60,
  timestamp: 1000,
  label: 'Passage 1',
});
const onboarding = {
  purpose: 'work' as const,
  selfLevel: 'basic' as const,
  dailyMinutes: 20,
  completedAt: 1,
  version: 2,
};

/** One learner's device: a finished level test and path, practice, a review, a custom word and the lesson cache. */
async function device(owner?: string) {
  await db.settings.put({
    ...defaults,
    theme: 'dark',
    language: 'en',
    accountEmail: owner,
    onboarding,
    placement: { level: 'B1', score: 55, at: 1 },
    roadmap: { id: 'rm-b1-b2', done: {} },
    updated: 50,
  });
  await db.attempts.add(attempt(`${owner ?? 'guest'}-practice`));
  await db.reviews.add({
    id: 'w-1',
    ease: 2.5,
    interval: 1,
    repetitions: 1,
    due: 1,
    introduced: 1,
    lastReviewed: 1,
    correct: 1,
    total: 1,
  });
  await db.drafts.put({ id: 'p-1', text: 'A draft', updated: 1 });
  await db.lessons.put({ id: 'library', rows: [{ kind: 'word' }], saved: 1 });
}
const counts = async () => ({
  attempts: await db.attempts.count(),
  reviews: await db.reviews.count(),
  drafts: await db.drafts.count(),
  lessons: await db.lessons.count(),
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  await resetData();
  await db.lessons.clear();
  useSync.setState({ status: 'idle', lastSynced: null, points: null });
  useAuth.setState({ email: null });
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
});

function signIn(email: string) {
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email,
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  useAuth.setState({ email });
}

describe('one account per device at a time', () => {
  test("signing in clears another account's learning data, keeping the library and interface choices", async () => {
    await device('first@example.test');
    const settings = await prepareAccountSettings('Second@Example.test');
    expect(await counts()).toEqual({ attempts: 0, reviews: 0, drafts: 0, lessons: 1 });
    expect(settings).toMatchObject({
      accountEmail: 'second@example.test',
      theme: 'dark',
      language: 'en',
    });
    expect(settings.placement).toBeUndefined();
    expect(settings.roadmap).toBeUndefined();
    // The new account takes its own level test unless the server sends one back.
    expect(needsLevelTest(settings, 'second@example.test')).toBe(true);
  });

  test('the same account keeps everything on its device', async () => {
    await device('learner@example.test');
    const settings = await prepareAccountSettings(' LEARNER@example.test ');
    expect(await counts()).toEqual({ attempts: 1, reviews: 1, drafts: 1, lessons: 1 });
    expect(settings.placement?.level).toBe('B1');
  });

  test('a guest who creates an account brings their progress and level test into it', async () => {
    await device();
    markNewAccount('new@example.test');
    const settings = await prepareAccountSettings('new@example.test');
    expect(await counts()).toEqual({ attempts: 1, reviews: 1, drafts: 1, lessons: 1 });
    expect(settings).toMatchObject({
      accountEmail: 'new@example.test',
      roadmap: { id: 'rm-b1-b2' },
    });
    // Newer than anything on the server, so the first sync stores it for the account.
    expect(settings.updated).toBeGreaterThan(50);
    expect(needsLevelTest(settings, 'new@example.test')).toBe(false);
  });

  test("a guest signing in to an existing account starts from that account's own data", async () => {
    await device();
    // A registration for someone else does not count for this sign-in.
    markNewAccount('someone-else@example.test');
    const settings = await prepareAccountSettings('existing@example.test');
    expect(await counts()).toEqual({ attempts: 0, reviews: 0, drafts: 0, lessons: 1 });
    expect(settings.placement).toBeUndefined();
  });

  test('a Google or Gmail account is not given a level and path it never tested for', async () => {
    await prepareAccountSettings('newlearner@gmail.com');
    const settings = await ensureGmailLearnerReady('newlearner@gmail.com');
    expect(settings.placement).toBeUndefined();
    expect(settings.roadmap).toBeUndefined();
    expect(needsLevelTest(settings, 'newlearner@gmail.com')).toBe(true);
  });

  test('a sync never sends data that belongs to another account', async () => {
    await device('first@example.test');
    signIn('second@example.test');
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/sync' ? json({ attempts: [], records: [] }) : json({}, 404)),
    );
    expect(await syncNow()).toBe(true);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      attempts: unknown[];
      records: unknown[];
    };
    expect(sent).toEqual({ attempts: [], records: [] });
    expect(await db.attempts.count()).toBe(0);
  });
});

describe('signing out', () => {
  test('sends unsent practice first, then leaves the device clean for the next learner', async () => {
    await device('learner@example.test');
    signIn('learner@example.test');
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/sync' ? json({ attempts: [], records: [] }) : json({}, 404)),
    );
    const result = await signOut();
    expect(result).toMatchObject({ ok: true });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string) as { attempts: Attempt[] };
    expect(sent.attempts.map((a) => a.id)).toEqual(['learner@example.test-practice']);
    expect(useAuth.getState().email).toBeNull();
    expect(await counts()).toEqual({ attempts: 0, reviews: 0, drafts: 0, lessons: 1 });
    const guest = await db.settings.get('main');
    expect(guest).toMatchObject({ theme: 'dark', language: 'en' });
    expect(guest?.accountEmail).toBeUndefined();
    expect(needsLevelTest(guest!, null)).toBe(true);
  });

  test('keeps everything when the upload fails, unless the learner signs out anyway', async () => {
    await device('learner@example.test');
    signIn('learner@example.test');
    fetchMock.mockRejectedValue(new Error('offline'));
    expect(await signOut()).toEqual({ ok: false });
    expect(useAuth.getState().email).toBe('learner@example.test');
    expect(await db.attempts.count()).toBe(1);

    expect(await signOut(true)).toMatchObject({ ok: true });
    expect(useAuth.getState().email).toBeNull();
    expect(await db.attempts.count()).toBe(0);
  });

  test('the landing page sign-out clears the device too', async () => {
    await device('learner@example.test');
    const guest = await clearOwnedSettingsOnSignOut();
    expect(await counts()).toEqual({ attempts: 0, reviews: 0, drafts: 0, lessons: 1 });
    expect(guest.accountEmail).toBeUndefined();
  });
});
