import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Admin from '../features/admin/Admin';
import { useAuth } from '../services/auth';
import { startPresence, useAdmin } from '../services/admin';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const now = new Date().toISOString();
const overview = {
  users: 3,
  online: 1,
  offline: 2,
  activeToday: 2,
  locked: 0,
  admins: 1,
  attemptsToday: 12,
  questionsToday: 3,
  gamesToday: 1,
  knowledgeChunks: 2102,
  onlineWindowSeconds: 120,
  at: now,
};
const users = [
  {
    id: 'a',
    email: 'admin@example.test',
    displayName: 'Admin',
    showOnLeaderboard: false,
    isAdmin: true,
    locked: false,
    lastSeenAt: now,
    online: true,
    points: 5,
    attempts: 2,
  },
  {
    id: 'b',
    email: 'lan@example.test',
    displayName: 'Lan',
    showOnLeaderboard: true,
    isAdmin: false,
    locked: false,
    lastSeenAt: '2020-01-01T00:00:00Z',
    online: false,
    points: 40,
    attempts: 9,
  },
  {
    id: 'c',
    email: 'new@example.test',
    showOnLeaderboard: false,
    isAdmin: false,
    locked: false,
    online: false,
    points: 0,
    attempts: 0,
  },
];

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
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
  fetchMock = vi.fn((path: string) =>
    Promise.resolve(
      path === '/api/admin/overview'
        ? json(overview)
        : path.startsWith('/api/admin/users?') || path === '/api/admin/users'
          ? json(users)
          : new Response(null, { status: 204 }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
  useAdmin.setState({ isAdmin: false, checkedFor: null });
});

const show = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<Admin />} />
        <Route path="/" element={<p>Learning app</p>} />
        <Route path="/login" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>,
  );

test('a learner account is sent to the learning app and no admin data is requested', () => {
  useAdmin.setState({ isAdmin: false, checkedFor: 'admin@example.test' });
  show();
  expect(screen.getByText('Learning app')).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([p]) => String(p).startsWith('/api/admin'))).toBe(false);
});

test('signed out, the admin page asks for sign-in', () => {
  useAuth.setState({ email: null });
  show();
  expect(screen.getByText('Sign-in page')).toBeInTheDocument();
});

test('the admin page has its own header with a way back to learning', async () => {
  show();
  const header = screen.getAllByRole('banner')[0];
  expect(within(header).queryByText('admin@example.test')).not.toBeInTheDocument();
  expect(within(header).getByText('Quản trị')).toBeInTheDocument();
  expect(within(header).getByRole('link', { name: 'Tổng quan' })).toHaveAttribute('href', '/admin');
  expect(within(header).getByRole('link', { name: 'Học liệu' })).toHaveAttribute(
    'href',
    '/admin?tab=content',
  );
  expect(within(header).getByRole('link', { name: 'Quản lý RAG' })).toHaveAttribute(
    'href',
    '/admin?tab=rag',
  );
  expect(within(header).getByRole('link', { name: 'Vào góc học tập' })).toHaveAttribute(
    'href',
    '/',
  );
  expect(within(header).getByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument();
  await screen.findByText('1/3 tài khoản');
});

test('shows the online split and puts users on the time spine', async () => {
  show();
  expect(await screen.findByText('1/3 tài khoản')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: '1 trên 3 tài khoản đang online' })).toBeInTheDocument();
  const online = screen.getByRole('region', { name: 'Online' });
  expect(within(online).getByText('admin@example.test')).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: 'Lâu hơn' })).getByText('lan@example.test'),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: 'Chưa mở app' })).getByText('new@example.test'),
  ).toBeInTheDocument();
  // Admins cannot lock or delete themselves.
  expect(within(online).queryByRole('button', { name: 'Khoá' })).not.toBeInTheDocument();
  expect(within(online).queryByRole('button', { name: /Xoá tài khoản/ })).not.toBeInTheDocument();
});

test('locking asks for confirmation, then calls the API', async () => {
  show();
  const row = (await screen.findByText('lan@example.test')).closest('li')!;
  await userEvent.click(within(row).getByRole('button', { name: 'Khoá' }));
  expect(fetchMock.mock.calls.some(([p]) => String(p).includes('/lock'))).toBe(false);
  await userEvent.click(within(row).getByRole('button', { name: 'Xác nhận khoá' }));
  const call = fetchMock.mock.calls.find(([p]) => p === '/api/admin/users/b/lock');
  expect(JSON.parse((call![1] as RequestInit).body as string)).toEqual({ locked: true });
});

test('approving an account for admin access asks for confirmation and calls /api/admin/users/:id/admin', async () => {
  show();
  const row = (await screen.findByText('lan@example.test')).closest('li')!;
  expect(within(row).getByText('Học viên')).toBeInTheDocument();
  await userEvent.click(within(row).getByRole('button', { name: 'Duyệt quản trị' }));
  expect(fetchMock.mock.calls.some(([p]) => String(p).includes('/admin/users/b/admin'))).toBe(
    false,
  );
  await userEvent.click(within(row).getByRole('button', { name: 'Xác nhận duyệt' }));
  const call = fetchMock.mock.calls.find(([p]) => p === '/api/admin/users/b/admin');
  expect(JSON.parse((call![1] as RequestInit).body as string)).toEqual({ isAdmin: true });
});

test('search filters on the server', async () => {
  show();
  await screen.findByText('lan@example.test');
  await userEvent.type(screen.getByRole('searchbox', { name: 'Tìm người dùng' }), 'lan');
  await vi.waitFor(() =>
    expect(fetchMock.mock.calls.some(([p]) => p === '/api/admin/users?search=lan')).toBe(true),
  );
});

test('presence heartbeats only while signed in', async () => {
  vi.useFakeTimers();
  const presence = () => fetchMock.mock.calls.filter(([p]) => p === '/api/presence').length;
  const stop = startPresence(1000);
  expect(presence()).toBe(1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(presence()).toBe(2);
  useAuth.setState({ email: null });
  await vi.advanceTimersByTimeAsync(3000);
  expect(presence()).toBe(2);
  stop();
  vi.useRealTimers();
});

test('zone 01 pairs the online sheet with four activity figures and three quick filters', async () => {
  show();
  await screen.findByText('1/3 tài khoản');
  const zone = screen.getByRole('region', { name: 'Hiện diện & hoạt động hôm nay' });
  const hero = within(zone).getByRole('article', { name: 'Đang online' });
  expect(within(hero).getByText('1/3 tài khoản')).toBeInTheDocument();
  expect(within(hero).getByText('Tổng tài khoản')).toBeInTheDocument();
  const kpis = within(zone).getByRole('list', { name: 'Hoạt động hôm nay' });
  for (const label of ['Mở app hôm nay', 'Lượt luyện tập', 'Câu hỏi cho Tom', 'Ván đua 60 giây'])
    expect(within(kpis).getByText(label)).toBeInTheDocument();
  expect(within(zone).getByRole('link', { name: /Kho RAG Tom/ })).toHaveAttribute(
    'href',
    '/admin?tab=rag',
  );

  // The admin quick card filters the list below and says so.
  const admins = within(zone).getByRole('button', { name: /Quản trị viên/ });
  expect(admins).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(admins);
  expect(admins).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText('lan@example.test')).not.toBeInTheDocument();
  expect(screen.getByText('admin@example.test')).toBeInTheDocument();
  await userEvent.click(within(zone).getByRole('button', { name: /Tài khoản khoá/ }));
  expect(screen.getByText('Không có người dùng phù hợp với bộ lọc.')).toBeInTheDocument();

  expect(screen.getByRole('button', { name: 'Làm mới' })).toBeInTheDocument();
});

test('the header marks only the open area as current', async () => {
  show();
  const nav = screen.getByRole('navigation', { name: 'Khu quản trị' });
  expect(within(nav).getByRole('link', { name: 'Tổng quan' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(within(nav).getByRole('link', { name: 'Học liệu' })).not.toHaveAttribute('aria-current');
  expect(within(nav).getByRole('link', { name: 'Quản lý RAG' })).not.toHaveAttribute(
    'aria-current',
  );
  await screen.findByText('1/3 tài khoản');
});

test('every inline confirm can be cancelled, and a failed action is explained in its row', async () => {
  fetchMock.mockImplementation((path: string) =>
    Promise.resolve(
      path === '/api/admin/overview'
        ? json(overview)
        : path.startsWith('/api/admin/users?') || path === '/api/admin/users'
          ? json(users)
          : new Response(null, { status: 500 }),
    ),
  );
  show();
  const row = (await screen.findByText('lan@example.test')).closest('li')!;

  await userEvent.click(within(row).getByRole('button', { name: 'Duyệt quản trị' }));
  await userEvent.click(within(row).getByRole('button', { name: 'Huỷ' }));
  expect(within(row).queryByRole('button', { name: 'Xác nhận duyệt' })).not.toBeInTheDocument();
  expect(within(row).getByRole('button', { name: 'Duyệt quản trị' })).toHaveFocus();

  await userEvent.click(within(row).getByRole('button', { name: 'Khoá' }));
  expect(within(row).getByRole('button', { name: 'Huỷ' })).toHaveFocus();
  await userEvent.click(within(row).getByRole('button', { name: 'Xác nhận khoá' }));
  expect(await within(row).findByRole('alert')).toHaveTextContent('Máy chủ báo lỗi (HTTP 500)');
  expect(screen.queryByText(/Đã khoá tài khoản/)).not.toBeInTheDocument();
});

/** Users and overview follow `remaining`; DELETE answers from `answers` in turn (the last one repeats). */
function serveDeletes(answers: (() => Response | Promise<Response>)[]) {
  let remaining = [...users];
  let turn = 0;
  fetchMock.mockImplementation((path: string, init?: RequestInit) => {
    if (path === '/api/admin/overview')
      return Promise.resolve(json({ ...overview, users: remaining.length }));
    if (path.startsWith('/api/admin/users?') || path === '/api/admin/users')
      return Promise.resolve(json(remaining));
    if (path === '/api/admin/users/b' && init?.method === 'DELETE') {
      const answer = answers[Math.min(turn++, answers.length - 1)];
      return Promise.resolve(answer());
    }
    if (path === '/api/admin/users/b/delete' && init?.method === 'POST') {
      remaining = remaining.filter((u) => u.id !== 'b');
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  return { gone: () => (remaining = remaining.filter((u) => u.id !== 'b')) };
}

const openDelete = async () => {
  const row = (await screen.findByText('lan@example.test')).closest('li')!;
  await userEvent.click(
    within(row).getByRole('button', { name: 'Xoá tài khoản lan@example.test' }),
  );
  return { row, dialog: screen.getByRole('dialog', { name: 'Xoá tài khoản vĩnh viễn?' }) };
};

test('the delete dialog names the account, starts on Cancel and closes without a request', async () => {
  serveDeletes([() => new Response(null, { status: 204 })]);
  show();
  const { dialog } = await openDelete();
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  for (const text of [
    'lan@example.test',
    'Lan',
    'Học viên',
    /Mọi dữ liệu của tài khoản sẽ bị xoá vĩnh viễn/,
  ])
    expect(within(dialog).getByText(text)).toBeInTheDocument();
  expect(within(dialog).getByText('40')).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Huỷ' })).toHaveFocus();

  // Tab stays inside the dialog.
  await userEvent.tab();
  expect(within(dialog).getByRole('button', { name: 'Xác nhận xoá' })).toHaveFocus();
  await userEvent.tab();
  expect(within(dialog).getByRole('button', { name: 'Huỷ' })).toHaveFocus();

  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await openDelete();
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
});

test('a failed delete is explained inside the dialog; a retry deletes and the row disappears', async () => {
  serveDeletes([
    () => new Response(null, { status: 500 }),
    // A proxy that refuses DELETE: the page retries as POST /delete.
    () => new Response(null, { status: 405 }),
  ]);
  show();
  const { row, dialog } = await openDelete();

  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận xoá' }));
  const alert = await within(dialog).findByRole('alert');
  expect(alert).toHaveTextContent('Máy chủ báo lỗi khi xoá (HTTP 500)');
  expect(alert).toHaveFocus();
  expect(row).toBeInTheDocument();

  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận xoá' }));
  expect(
    await screen.findByText('Đã xoá tài khoản lan@example.test khỏi hệ thống.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(
    fetchMock.mock.calls.some(
      ([path, init]) => path === '/api/admin/users/b/delete' && init?.method === 'POST',
    ),
  ).toBe(true);
  expect(row).not.toBeInTheDocument();
  // The reload brings the overview in line with the server.
  expect(await screen.findByText('1/2 tài khoản')).toBeInTheDocument();
  expect(screen.queryByText('lan@example.test')).not.toBeInTheDocument();
});

test('an API without the delete route keeps the dialog open and says to restart the server', async () => {
  serveDeletes([() => new Response(null, { status: 404 })]);
  show();
  const { dialog } = await openDelete();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận xoá' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Máy chủ API đang chạy bản cũ, chưa có chức năng xoá tài khoản.',
  );
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.queryByText(/đã được xoá trước đó/)).not.toBeInTheDocument();
});

test('an account deleted elsewhere closes the dialog and leaves the list', async () => {
  const server = serveDeletes([
    () => {
      server.gone();
      return json({ error: 'account_not_found' }, 404);
    },
  ]);
  show();
  const { dialog } = await openDelete();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận xoá' }));
  expect(
    await screen.findByText('Tài khoản lan@example.test đã được xoá trước đó.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('lan@example.test')).not.toBeInTheDocument();
});

test('a lost connection and a revoked admin role are explained in the dialog', async () => {
  serveDeletes([
    () => Promise.reject(new TypeError('Failed to fetch')),
    () => new Response(null, { status: 403 }),
  ]);
  show();
  const { dialog } = await openDelete();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận xoá' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Mất kết nối tới máy chủ');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận xoá' }));
  await vi.waitFor(() =>
    expect(within(dialog).getByRole('alert')).toHaveTextContent('không còn quyền quản trị'),
  );
});

test('role filter isolates admins or locked accounts and shows reset when empty', async () => {
  show();
  await screen.findByText('lan@example.test');
  const roleGroup = screen.getByRole('group', { name: 'Lọc theo vai trò' });
  await userEvent.click(within(roleGroup).getByRole('button', { name: /Quản trị/ }));
  expect(screen.getByText('admin@example.test')).toBeInTheDocument();
  expect(screen.queryByText('lan@example.test')).not.toBeInTheDocument();

  await userEvent.click(within(roleGroup).getByRole('button', { name: /Bị khoá/ }));
  expect(screen.getByText('Không có người dùng phù hợp với bộ lọc.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
  expect(screen.getByText('lan@example.test')).toBeInTheDocument();
});
