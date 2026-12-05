import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useApp } from '../app/store';
import Admin from '../features/admin/Admin';
import { useAdmin } from '../services/admin';
import { useAuth } from '../services/auth';
import { type ContentRow } from '../services/content';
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

const sampleGuideRows: ContentRow[] = [
  {
    kind: 'guide',
    id: 'g-greeting-hello',
    data: {
      id: 'g-greeting-hello',
      category: 'greeting',
      question: { vi: 'Tom là ai và giúp gì?', en: 'Who is Tom and how does he help?' },
      answer: {
        vi: 'Tom là trợ giảng tiếng Anh hỗ trợ giải thích từ vựng và ngữ pháp.',
        en: 'Tom is the English tutor who explains vocabulary and grammar.',
      },
      keywords: ['xin chào tom'],
    },
    hidden: false,
    updatedAt: now,
  },
];

let fetchMock: ReturnType<typeof vi.fn>;
let contentRows: ContentRow[];

const bodyOf = (path: string, method = 'POST') =>
  JSON.parse(
    (fetchMock.mock.calls.find(([p, i]) => p === path && i?.method === method)![1] as RequestInit)
      .body as string,
  );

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
  contentRows = [...sampleGuideRows];

  fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (path === '/api/admin/overview') return Promise.resolve(json(overview));
    if (path === '/api/admin/users' || path.startsWith('/api/admin/users?'))
      return Promise.resolve(json(users));
    if (path === '/api/content' && method === 'GET') return Promise.resolve(json(contentRows));
    if (path.startsWith('/api/admin/content/guide/') && method === 'PUT') {
      const id = path.split('/').pop()!;
      const parsed = JSON.parse(init?.body as string) as { data: unknown };
      const saved: ContentRow = {
        kind: 'guide',
        id,
        data: parsed.data,
        hidden: false,
        updatedAt: now,
      };
      contentRows = [...contentRows.filter((r) => r.id !== id), saved];
      return Promise.resolve(json(saved));
    }
    if (path.startsWith('/api/admin/content/guide/') && method === 'DELETE') {
      const id = path.split('/').pop()!;
      contentRows = contentRows.filter((r) => r.id !== id);
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (path === '/api/admin/rag/status') return Promise.resolve(json(ragStatus));
    if (path.startsWith('/api/admin/rag/chunks') && method === 'GET')
      return Promise.resolve(json(ragChunks));
    if (path === '/api/admin/rag/ingest' && method === 'POST') {
      return Promise.resolve(
        json({ added: 20, updated: 0, unchanged: 180, removed: 0, remaining: 0 }),
      );
    }
    if (path === '/api/admin/rag/cleanup' && method === 'POST') {
      return Promise.resolve(json({ removed: 3 }));
    }
    if (path === '/api/admin/rag/search' && method === 'POST') {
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
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(async () => {
  await db.lessons.clear();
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

  // Filter by online band hides offline user Hoa (the chip shows its count in a pill).
  await userEvent.click(screen.getByRole('button', { name: 'Online 1' }));
  const onlineRegion = screen.getByRole('region', { name: 'Online' });
  expect(within(onlineRegion).getByText('admin@example.test')).toBeInTheDocument();
  expect(screen.queryByText('hoa@example.test')).not.toBeInTheDocument();
});

test('RAG tab shows the health ledger, omits document management, embeds pending passages, removes stale ones, tests retrieval and deletes a passage', async () => {
  showAdmin('/admin?tab=rag');

  expect(await screen.findByRole('heading', { name: 'Quản lý RAG' })).toBeInTheDocument();
  expect(await screen.findByText('90% nguồn đã nhúng')).toBeInTheDocument();
  expect(screen.getByText('gemini-embedding-001 · 183 đoạn trong kho')).toBeInTheDocument();
  expect(await screen.findByText('Morning habits')).toBeInTheDocument();
  expect(screen.getByText('Archived tip')).toBeInTheDocument();

  // Document intake and added documents table have been removed from Admin RAG.
  expect(screen.queryByRole('heading', { name: /Tài liệu đã nạp/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Dò xét và xem trước' })).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([p]) => p === '/api/admin/rag/documents')).toBe(false);

  // Embed the pending passages 250 at a time.
  await userEvent.selectOptions(screen.getByLabelText('Mỗi lần'), '250');
  await userEvent.click(screen.getByRole('button', { name: 'Nhúng mục chờ' }));
  expect(bodyOf('/api/admin/rag/ingest')).toEqual({ max: 250, sourceType: null });
  expect(
    await screen.findByText('Đã nhúng 20 đoạn mới, cập nhật 0, giữ nguyên 180; còn 0 chờ.'),
  ).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Dọn dư thừa' }));
  expect(await screen.findByText('Đã dọn 3 đoạn dư thừa.')).toBeInTheDocument();

  // Ask as a learner would.
  await userEvent.type(screen.getByLabelText('Câu hỏi'), 'morning routine');
  await userEvent.click(screen.getByRole('button', { name: 'Tìm thử' }));
  expect(bodyOf('/api/admin/rag/search')).toEqual({ query: 'morning routine', k: 5 });
  expect(await screen.findByText(/Độ khớp 91\.2%/)).toBeInTheDocument();

  // Deleting a passage takes two steps.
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

test('RAG tab integrates Tutor Tom guides directly (add, expand, and two-step delete) and refreshes RAG status', async () => {
  showAdmin('/admin?tab=rag');

  const guidesSection = await screen.findByRole('region', { name: /Hướng dẫn trợ giảng Tom/ });
  expect(within(guidesSection).getByText('1 mục · 1 nhóm')).toBeInTheDocument();

  // Header shortcut focuses the integrated Tutor Tom guides heading.
  await userEvent.click(screen.getByRole('button', { name: 'Hướng dẫn Tom' }));
  expect(screen.getByRole('heading', { name: /Hướng dẫn trợ giảng Tom/ })).toHaveFocus();

  // Add a new Tutor Tom guide right inside RAG management.
  const statusCallsBefore = fetchMock.mock.calls.filter(
    ([p]) => p === '/api/admin/rag/status',
  ).length;
  await userEvent.click(
    within(guidesSection).getByRole('button', { name: '+ Thêm hướng dẫn trợ giảng' }),
  );
  const form = within(guidesSection)
    .getByRole('heading', { name: /Thêm mục mới/ })
    .closest('form')!;
  fireEvent.change(within(form).getByLabelText('Câu hỏi (tiếng Việt)'), {
    target: { value: 'Cách ôn từ vựng?' },
  });
  fireEvent.change(within(form).getByLabelText('Câu hỏi (tiếng Anh)'), {
    target: { value: 'How do I review words?' },
  });
  fireEvent.change(within(form).getByLabelText('Câu trả lời (tiếng Việt)'), {
    target: { value: 'Vào mục Từ vựng mỗi ngày để ôn thẻ đến hạn.' },
  });
  fireEvent.change(within(form).getByLabelText('Câu trả lời (tiếng Anh)'), {
    target: { value: 'Open Vocabulary daily to review due cards.' },
  });
  fireEvent.change(within(form).getByLabelText(/^Cách hỏi khác/), {
    target: { value: 'ôn thẻ từ vựng' },
  });
  await userEvent.click(within(form).getByRole('button', { name: 'Lưu vào cơ sở dữ liệu' }));

  expect(await within(guidesSection).findByText('Đã lưu hướng dẫn trợ giảng.')).toBeInTheDocument();
  expect(within(guidesSection).getByText('2 mục · 1 nhóm')).toBeInTheDocument();
  await waitFor(() => {
    const statusCallsAfter = fetchMock.mock.calls.filter(
      ([p]) => p === '/api/admin/rag/status',
    ).length;
    expect(statusCallsAfter).toBeGreaterThan(statusCallsBefore);
  });

  // Expand the Greetings group and delete the original guide in two steps.
  await userEvent.click(within(guidesSection).getByRole('button', { name: /^Chào hỏi/ }));
  const guideRow = within(guidesSection).getByText('Tom là ai và giúp gì?').closest('li')!;
  await userEvent.click(within(guideRow).getByRole('button', { name: 'Xoá' }));
  expect(
    fetchMock.mock.calls.some(
      ([p, i]) => p === '/api/admin/content/guide/g-greeting-hello' && i?.method === 'DELETE',
    ),
  ).toBe(false);
  await userEvent.click(within(guideRow).getByRole('button', { name: 'Xác nhận xoá vĩnh viễn' }));
  await waitFor(() => {
    expect(
      fetchMock.mock.calls.some(
        ([p, i]) => p === '/api/admin/content/guide/g-greeting-hello' && i?.method === 'DELETE',
      ),
    ).toBe(true);
  });
});

test('legacy /admin?tab=content&kind=guide URL redirects straight to /admin?tab=rag', async () => {
  showAdmin('/admin?tab=content&kind=guide');
  expect(await screen.findByRole('heading', { name: 'Quản lý RAG' })).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { name: /Hướng dẫn trợ giảng Tom/ }),
  ).toBeInTheDocument();
});

test('RAG tab says what to do when the server has no RAG routes', async () => {
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/content') return Promise.resolve(json(contentRows));
    if (path.startsWith('/api/admin/rag/'))
      return Promise.resolve(new Response(null, { status: 404 }));
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  showAdmin('/admin?tab=rag');

  expect(
    (await screen.findAllByText('Máy chủ chưa có API này; hãy chạy bản EnglishUp.Api mới nhất.'))
      .length,
  ).toBeGreaterThan(0);
});
