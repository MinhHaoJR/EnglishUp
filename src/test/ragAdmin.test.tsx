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

const lesson =
  'Linking words join ideas. Use however to show contrast, and therefore to show a result. Write ng.van.a@gmail.com for help.';

/** One typed document: an email to read before adding, two hidden characters already removed. */
const typedPreview = {
  files: [],
  documents: [
    {
      title: 'Linking words',
      fileName: null,
      text: lesson,
      words: 21,
      hash: 'h1',
      ready: true,
      issues: [
        { code: 'hidden-chars', severity: 'info', detail: null, count: 2 },
        { code: 'personal-email', severity: 'warning', detail: 'ng•••@gmail.com', count: 1 },
      ],
      chunks: [{ title: 'Linking words', text: lesson, words: 21 }],
    },
  ],
  readyDocuments: 1,
  readyChunks: 1,
};

/** A Markdown file: one document to add, one already saved, and characters the file lost. */
const filePreview = {
  files: [
    {
      fileName: 'tips.md',
      format: 'markdown',
      documents: 2,
      issues: [{ code: 'file-encoding', severity: 'warning', detail: null, count: 2 }],
    },
  ],
  documents: [
    {
      title: 'Study tips',
      fileName: 'tips.md',
      text: 'Read a little every day.\n\nWrite one sentence about it.',
      words: 10,
      hash: 'h2',
      ready: true,
      issues: [],
      chunks: [
        { title: 'Study tips', text: 'Read a little every day.', words: 5 },
        { title: 'Study tips › Writing', text: 'Write one sentence about it.', words: 5 },
      ],
    },
    {
      title: 'Old tips',
      fileName: 'tips.md',
      text: 'Already saved text.',
      words: 3,
      hash: 'h3',
      ready: false,
      issues: [{ code: 'duplicate-saved', severity: 'error', detail: 'Old tips', count: null }],
      chunks: [{ title: 'Old tips', text: 'Already saved text.', words: 3 }],
    },
  ],
  readyDocuments: 1,
  readyChunks: 2,
};

const savedDocument = {
  id: 7,
  title: 'Linking words',
  fileName: null,
  words: 21,
  chunks: 1,
  embedded: 1,
  createdAt: '2026-12-03T08:00:00Z',
  createdBy: 'admin@example.test',
};

let fetchMock: ReturnType<typeof vi.fn>;
let documents: unknown[];
let preview: unknown;
let created: unknown;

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
  documents = [];
  preview = typedPreview;
  created = { saved: [{ id: 7, title: 'Linking words', chunks: 1 }], embedded: 1, remaining: 0 };

  fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (path === '/api/admin/overview') return Promise.resolve(json(overview));
    if (path === '/api/admin/users' || path.startsWith('/api/admin/users?'))
      return Promise.resolve(json(users));
    if (path === '/api/admin/rag/status') return Promise.resolve(json(ragStatus));
    if (path.startsWith('/api/admin/rag/chunks') && method === 'GET')
      return Promise.resolve(json(ragChunks));
    if (path === '/api/admin/rag/documents' && method === 'GET')
      return Promise.resolve(json(documents));
    if (path === '/api/admin/rag/documents/preview' && method === 'POST')
      return Promise.resolve(json(preview));
    if (path === '/api/admin/rag/documents' && method === 'POST') {
      documents = [savedDocument];
      return Promise.resolve(json(created));
    }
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

test('RAG tab shows the health ledger, embeds pending passages, removes stale ones, tests retrieval and deletes a passage', async () => {
  showAdmin('/admin?tab=rag');

  expect(await screen.findByRole('heading', { name: 'Quản lý RAG' })).toBeInTheDocument();
  expect(await screen.findByText('90% nguồn đã nhúng')).toBeInTheDocument();
  expect(screen.getByText('gemini-embedding-001 · 183 đoạn trong kho')).toBeInTheDocument();
  expect(await screen.findByText('Morning habits')).toBeInTheDocument();
  expect(screen.getByText('Archived tip')).toBeInTheDocument();
  expect(
    screen.getByText('Chưa có tài liệu nào. Tài liệu bạn xác nhận ở trên sẽ hiện ở đây.'),
  ).toBeInTheDocument();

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

test('a typed document is previewed beside its passages and is added only after its warning is read', async () => {
  showAdmin('/admin?tab=rag');
  const scan = await screen.findByRole('button', { name: 'Dò xét và xem trước' });
  expect(scan).toBeDisabled();

  // A title is needed for Tom to cite the document.
  await userEvent.type(screen.getByLabelText('Nội dung'), lesson);
  await userEvent.click(scan);
  expect(screen.getByText('Nhập tiêu đề để Tom trích dẫn được nguồn.')).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([p]) => p === '/api/admin/rag/documents/preview')).toBe(false);

  await userEvent.type(screen.getByLabelText('Tiêu đề'), 'Linking words');
  await userEvent.click(scan);
  expect(await screen.findByRole('heading', { name: 'Xem trước' })).toHaveFocus();
  expect(bodyOf('/api/admin/rag/documents/preview')).toEqual({
    files: [],
    documents: [{ title: 'Linking words', text: lesson }],
  });

  // The document opens with what changed, what to read, and the two sides of the diptych.
  expect(screen.getByText('Cần xem 1')).toBeInTheDocument();
  expect(screen.getByText(/Đã bỏ 2 ký tự ẩn/)).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /Văn bản sẽ lưu/ })).toHaveTextContent(lesson);
  expect(screen.getByRole('heading', { name: /Tom sẽ đọc/ })).toBeInTheDocument();
  expect(
    screen.getByText('Dùng 1 trong 1.000 lượt nhúng miễn phí mỗi ngày · Kho: 183 → 184 đoạn'),
  ).toBeInTheDocument();

  const confirm = screen.getByRole('button', { name: 'Xác nhận nạp' });
  expect(confirm).toBeDisabled();
  expect(screen.getByText('Còn 1 cảnh báo chưa đánh dấu đã xem.')).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('checkbox', { name: /Có 1 địa chỉ email \(ví dụ ng•••@gmail\.com\)/ }),
  );
  expect(confirm).toBeEnabled();

  await userEvent.click(confirm);
  expect(bodyOf('/api/admin/rag/documents')).toEqual({
    documents: [{ title: 'Linking words', text: lesson, fileName: null }],
  });
  expect(
    await screen.findByText('Đã nạp 1 tài liệu, 1 đoạn. Tom đã có thể dùng ngay.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Xem trước' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Tiêu đề')).toHaveValue('');

  // The page reloads its figures and lists the new document.
  expect(await screen.findByRole('rowheader', { name: 'Linking words' })).toBeInTheDocument();
});

test('files are read in the browser, a blocked document stays out, and a quota stop offers to embed the rest', async () => {
  const user = userEvent.setup({ applyAccept: false });
  preview = filePreview;
  created = {
    saved: [{ id: 8, title: 'Study tips', chunks: 2 }],
    embedded: 0,
    remaining: 2,
    embedError: 'quota',
  };
  showAdmin('/admin?tab=rag');

  await user.click(await screen.findByRole('tab', { name: 'Tải tệp' }));
  const markdown =
    '# Study tips\n\nRead a little every day.\n\n## Writing\n\nWrite one sentence about it.';
  await user.upload(screen.getByLabelText('Chọn tệp tài liệu'), [
    new File([markdown], 'tips.md', { type: 'text/markdown' }),
    new File(['%PDF-1.7'], 'slides.pdf', { type: 'application/pdf' }),
  ]);
  const chosen = screen.getByRole('list', { name: 'Tệp đã chọn' });
  expect(within(chosen).getByText('tips.md')).toBeInTheDocument();
  expect(within(chosen).getByText('Không nhận loại tệp này')).toBeInTheDocument();

  // Only the readable file is sent, with its text.
  await user.click(screen.getByRole('button', { name: 'Dò xét và xem trước' }));
  await screen.findByRole('heading', { name: 'Xem trước' });
  expect(bodyOf('/api/admin/rag/documents/preview')).toEqual({
    files: [{ fileName: 'tips.md', content: markdown }],
    documents: [],
  });
  expect(screen.getByText('2 ký tự không đọc được; hãy lưu tệp ở dạng UTF-8.')).toBeInTheDocument();

  // The saved duplicate is blocked and opened to show why; the other one is ready.
  expect(screen.getByRole('checkbox', { name: 'Nạp “Old tips”' })).toBeDisabled();
  expect(screen.getByRole('checkbox', { name: 'Nạp “Study tips”' })).toBeChecked();
  expect(screen.getByText('Trùng nội dung với tài liệu đã nạp “Old tips”.')).toBeInTheDocument();
  expect(screen.getByText('Bị chặn')).toBeInTheDocument();
  expect(screen.getByText('Nạp 1 tài liệu, 2 đoạn')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Xác nhận nạp' }));
  expect(bodyOf('/api/admin/rag/documents')).toEqual({
    documents: [
      {
        title: 'Study tips',
        text: 'Read a little every day.\n\nWrite one sentence about it.',
        fileName: 'tips.md',
      },
    ],
  });
  expect(
    await screen.findByText('Đã nạp 1 tài liệu, 2 đoạn. Đã nhúng 0/2 đoạn; 2 đoạn đang chờ.'),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Gemini đã dùng hết 1\.000 lượt nhúng miễn phí của hôm nay/),
  ).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Nhúng tiếp' }));
  expect(bodyOf('/api/admin/rag/ingest')).toEqual({ max: 100, sourceType: 'document' });
});

test('an added document shows its passages and is deleted in two steps', async () => {
  documents = [savedDocument];
  showAdmin('/admin?tab=rag');

  const row = (await screen.findByRole('rowheader', { name: 'Linking words' })).closest('tr')!;
  await userEvent.click(within(row).getByRole('button', { name: 'Xem đoạn' }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.map(([p]) => p)).toContain(
      '/api/admin/rag/chunks?sourceType=document&q=doc-7-&page=0&pageSize=20',
    ),
  );

  await userEvent.click(within(row).getByRole('button', { name: 'Xoá “Linking words”' }));
  expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
  await userEvent.click(within(row).getByRole('button', { name: 'Xác nhận xoá' }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.some(
        ([p, i]) => p === '/api/admin/rag/documents/7' && i?.method === 'DELETE',
      ),
    ).toBe(true),
  );
});

test('RAG tab says what to do when the server has no RAG routes', async () => {
  fetchMock.mockImplementation((path: string) => {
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
