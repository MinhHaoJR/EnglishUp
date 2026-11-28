import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useApp } from '../app/store';
import Admin from '../features/admin/Admin';
import { useAdmin } from '../services/admin';
import { useAuth } from '../services/auth';
import { db, defaults, resetData } from '../services/storage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const now = new Date().toISOString();

const overview = {
  users: 2,
  online: 1,
  offline: 1,
  activeToday: 2,
  locked: 0,
  admins: 1,
  attemptsToday: 8,
  questionsToday: 4,
  gamesToday: 1,
  knowledgeChunks: 180,
  onlineWindowSeconds: 120,
  at: now,
};

const users = [
  {
    id: 'admin-1',
    email: 'admin@example.test',
    displayName: 'Admin',
    showOnLeaderboard: false,
    isAdmin: true,
    locked: false,
    lastSeenAt: now,
    online: true,
    points: 10,
    attempts: 3,
  },
  {
    id: 'user-2',
    email: 'hoa@example.test',
    displayName: 'Hoa',
    showOnLeaderboard: true,
    isAdmin: false,
    locked: false,
    lastSeenAt: '2020-02-01T00:00:00Z',
    online: false,
    points: 60,
    attempts: 15,
  },
];

const ragStatus = {
  embeddingModel: 'gemini-embedding-001',
  totalChunks: 183,
  totalSources: 200,
  embedded: 180,
  pending: 20,
  stale: 3,
  byType: [
    { sourceType: 'reading', totalSources: 120, embedded: 110, pending: 10, stale: 2 },
    { sourceType: 'guide', totalSources: 80, embedded: 70, pending: 10, stale: 1 },
  ],
};

const ragChunks = {
  total: 2,
  page: 0,
  pageSize: 20,
  items: [
    {
      id: 41,
      sourceType: 'reading',
      sourceId: 'rd-morning',
      title: 'Morning habits',
      text: 'Building a steady morning routine helps reinforce daily English exposure.',
      embeddingModel: 'gemini-embedding-001',
      contentHash: 'hash41',
      stale: false,
    },
    {
      id: 42,
      sourceType: 'guide',
      sourceId: 'guide-old',
      title: 'Archived tip',
      text: 'Old deleted study tip.',
      embeddingModel: 'gemini-embedding-001',
      contentHash: 'hash42',
      stale: true,
    },
  ],
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  await resetData();
  await db.settings.put({ ...defaults, language: 'vi', theme: 'light' });
  useApp.setState({
    settings: { ...defaults, language: 'vi', theme: 'light' },
    ready: true,
    error: '',
  });
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'admin@example.test',
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  useAuth.setState({ email: 'admin@example.test' });
  useAdmin.setState({ isAdmin: true, checkedFor: 'admin@example.test' });

  fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path === '/api/admin/overview') return Promise.resolve(json(overview));
    if (path === '/api/admin/users' || path.startsWith('/api/admin/users?'))
      return Promise.resolve(json(users));
    if (path === '/api/admin/rag/status') return Promise.resolve(json(ragStatus));
    if (path.startsWith('/api/admin/rag/chunks') && (!init?.method || init.method === 'GET')) {
      return Promise.resolve(json(ragChunks));
    }
    if (path === '/api/admin/rag/ingest' && init?.method === 'POST') {
      return Promise.resolve(
        json({ added: 20, updated: 0, unchanged: 180, removed: 0, remaining: 0 }),
      );
    }
    if (path === '/api/admin/rag/cleanup' && init?.method === 'POST') {
      return Promise.resolve(json({ removed: 3 }));
    }
    if (path === '/api/admin/rag/search' && init?.method === 'POST') {
      return Promise.resolve(
        json([
          {
            chunkId: 41,
            sourceType: 'reading',
            sourceId: 'rd-morning',
            title: 'Morning habits',
            text: 'Building a steady morning routine helps reinforce daily English exposure.',
            score: 0.912,
          },
        ]),
      );
    }
    if (path === '/api/admin/rag/chunks/42' && init?.method === 'DELETE') {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
  useAdmin.setState({ isAdmin: false, checkedFor: null });
});

function showAdmin(initialEntry = '/admin') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/admin" element={<Admin />} />
        <Route path="/" element={<p>Learning app</p>} />
        <Route path="/login" element={<p>Login</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

test('admin overview navigates to RAG & content and filters user activity bands', async () => {
  showAdmin('/admin');

  await screen.findByText('hoa@example.test');
  expect(screen.getByRole('link', { name: 'Học liệu' })).toHaveAttribute(
    'href',
    '/admin?tab=content',
  );
  expect(screen.getByRole('link', { name: 'Quản lý RAG' })).toHaveAttribute(
    'href',
    '/admin?tab=rag',
  );

  // Filter by online band hides offline user Hoa.
  await userEvent.click(screen.getByRole('button', { name: /Online \(1\)/ }));
  const onlineRegion = screen.getByRole('region', { name: 'Online' });
  expect(within(onlineRegion).getByText('admin@example.test')).toBeInTheDocument();
  expect(screen.queryByText('hoa@example.test')).not.toBeInTheDocument();
});

test('RAG tab manages coverage, Gemini batch ingest, stale cleanup, search retrieval, and chunk deletion', async () => {
  showAdmin('/admin?tab=rag');

  expect(await screen.findByRole('heading', { name: 'Quản lý RAG' })).toBeInTheDocument();
  expect(await screen.findByText('90%')).toBeInTheDocument();
  expect(screen.getByText('180/200 nguồn')).toBeInTheDocument();
  expect(screen.getByText('Morning habits')).toBeInTheDocument();
  expect(screen.getByText('Archived tip')).toBeInTheDocument();

  // Select 250 items batch limit and trigger embedding sync.
  await userEvent.selectOptions(screen.getByLabelText('Giới hạn lô'), '250');
  await userEvent.click(screen.getByRole('button', { name: /Đồng bộ mục chờ/ }));

  const ingestCall = fetchMock.mock.calls.find(([p]) => p === '/api/admin/rag/ingest');
  expect(ingestCall).toBeDefined();
  expect(JSON.parse((ingestCall![1] as RequestInit).body as string)).toEqual({
    max: 250,
    sourceType: null,
  });
  expect(
    await screen.findByText(/Đồng bộ: \+20 mới, 0 cập nhật, 180 giữ nguyên/),
  ).toBeInTheDocument();

  // Trigger stale chunk cleanup.
  await userEvent.click(screen.getByRole('button', { name: /Dọn dư thừa \(3\)/ }));
  expect(await screen.findByText('Đã dọn 3 đoạn dư thừa.')).toBeInTheDocument();

  // Run live RAG retrieval search test.
  await userEvent.type(screen.getByLabelText('Câu hỏi kiểm thử'), 'morning routine');
  await userEvent.click(screen.getByRole('button', { name: 'Tìm thử' }));
  const searchCall = fetchMock.mock.calls.find(([p]) => p === '/api/admin/rag/search');
  expect(JSON.parse((searchCall![1] as RequestInit).body as string)).toEqual({
    query: 'morning routine',
    k: 5,
  });
  expect(await screen.findByText(/Độ khớp: 91\.2%/)).toBeInTheDocument();

  // Deleting a chunk requires two-step confirmation before calling DELETE.
  const staleRow = screen.getByText('Archived tip').closest('li')!;
  await userEvent.click(within(staleRow).getByRole('button', { name: 'Xoá' }));
  expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
  await userEvent.click(within(staleRow).getByRole('button', { name: 'Xác nhận xoá' }));
  await waitFor(() => {
    expect(
      fetchMock.mock.calls.some(
        ([p, i]) => p === '/api/admin/rag/chunks/42' && i?.method === 'DELETE',
      ),
    ).toBe(true);
  });
});

test('RAG tab reports an actionable 404 message if the backend lacks RAG routes', async () => {
  fetchMock.mockImplementation((path: string) => {
    if (path.startsWith('/api/admin/rag/'))
      return Promise.resolve(new Response(null, { status: 404 }));
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  showAdmin('/admin?tab=rag');

  expect(
    await screen.findByText(
      'Chưa tìm thấy API RAG trên máy chủ (404). Hãy khởi động lại server EnglishUp.Api với bản build mới nhất.',
    ),
  ).toBeInTheDocument();
});
