import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Account from '../features/account/Account';
import Achievements from '../features/achievements/Achievements';
import { useAuth } from '../services/auth';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const board = (period: string, myRowShown = true) => ({
  period,
  entries: [
    { rank: 1, displayName: 'Lan', points: 120, isMe: false },
    { rank: 2, displayName: 'Minh', points: 45, isMe: myRowShown },
  ],
  myPoints: 45,
  myRowShown,
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'learner@example.test',
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  useAuth.setState({ email: 'learner@example.test' });
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
});

const show = (element: React.ReactElement, url = '/') =>
  render(<MemoryRouter initialEntries={[url]}>{element}</MemoryRouter>);

describe('Achievements page', () => {
  it('asks signed-out learners to sign in', () => {
    useAuth.setState({ email: null });
    show(<Achievements />);
    expect(screen.getByRole('link', { name: 'đăng nhập hoặc tạo tài khoản' })).toHaveAttribute(
      'href',
      '/login?next=/achievements',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows earned and locked badges and switches leaderboard periods', async () => {
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/api/achievements'
          ? json([
              { code: 'first-practice', points: 10, earnedAt: '2026-11-08T10:00:00Z' },
              { code: 'streak-7', points: 50 },
            ])
          : json(board(path.endsWith('all') ? 'all' : 'week')),
      ),
    );
    show(<Achievements />);

    const badges = await screen.findByRole('list', { name: 'Huy hiệu' });
    expect(within(badges).getByText('Bước đầu tiên').closest('li')).not.toHaveClass('locked');
    expect(within(badges).getByText('Một tuần bền bỉ').closest('li')).toHaveClass('locked');
    expect(within(badges).getByText('Chưa đạt · +50 điểm')).toBeInTheDocument();

    expect(screen.getByRole('tab', { name: 'Thành tích' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'ach-panel-badges');

    await userEvent.click(screen.getByRole('tab', { name: 'Bảng xếp hạng' }));
    expect(screen.getByRole('tab', { name: 'Bảng xếp hạng' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const rows = screen.getAllByRole('listitem').filter((row) => row.closest('[role="list"]'));
    expect(rows[1]).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('Minh (bạn)')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Mọi thời gian' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/leaderboard?period=all'),
    );
  });

  it('moves between sections with the arrow keys', async () => {
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/achievements' ? json([]) : json(board('week'))),
    );
    show(<Achievements />);
    const first = screen.getByRole('tab', { name: 'Thành tích' });
    first.focus();
    await userEvent.keyboard('{ArrowRight}');
    const second = screen.getByRole('tab', { name: 'Bảng xếp hạng' });
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('aria-controls', 'ach-panel-leaderboard');
    expect(first).toHaveAttribute('tabindex', '-1');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Thành tích' })).toHaveFocus();
  });

  it('tells hidden learners how to appear and reports load failures', async () => {
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/achievements' ? json([]) : json(board('week', false))),
    );
    const { unmount } = show(<Achievements />, '/achievements?tab=leaderboard');
    expect(await screen.findByText(/Bạn có 45 điểm nhưng đang ẩn/)).toBeInTheDocument();
    unmount();

    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new TypeError('offline'));
    show(<Achievements />);
    expect(await screen.findByText(/Không tải được thành tích/)).toBeInTheDocument();
  });
});

describe('Account profile form', () => {
  it('saves a trimmed display name and the leaderboard choice', async () => {
    fetchMock.mockImplementation((path: string, init?: RequestInit) =>
      Promise.resolve(
        path === '/api/profile' && init?.method === 'PUT'
          ? json(JSON.parse(init.body as string))
          : path === '/api/profile'
            ? json({ displayName: 'Học viên 1234', showOnLeaderboard: false })
            : json({}),
      ),
    );
    show(<Account />);

    const name = await screen.findByRole('textbox', { name: 'Tên hiển thị' });
    await userEvent.clear(name);
    await userEvent.type(name, '  Minh Hào ');
    await userEvent.click(screen.getByRole('checkbox', { name: /Hiện tôi trên bảng xếp hạng/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    expect(await screen.findByText('Đã lưu hồ sơ.')).toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([, init]) => (init as RequestInit)?.method === 'PUT');
    expect(JSON.parse((put![1] as RequestInit).body as string)).toEqual({
      displayName: 'Minh Hào',
      showOnLeaderboard: true,
    });
  });

  it('previews the leaderboard row live, without the email', async () => {
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/api/profile'
          ? json({ displayName: 'Học viên 1234', showOnLeaderboard: true })
          : json({}, 500),
      ),
    );
    show(<Account />);
    const name = await screen.findByRole('textbox', { name: 'Tên hiển thị' });
    const preview = screen.getByRole('figure');
    expect(within(preview).getByText('Học viên 1234')).toBeInTheDocument();
    await userEvent.clear(name);
    await userEvent.type(name, 'Minh');
    expect(within(preview).getByText('Minh')).toBeInTheDocument();
    expect(within(preview).queryByText(/learner@example.test/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /Hiện tôi trên bảng xếp hạng/ }));
    expect(within(preview).getByText('Bạn đang ẩn khỏi bảng xếp hạng.')).toBeInTheDocument();
  });

  it('explains a rejected save', async () => {
    fetchMock.mockImplementation((path: string, init?: RequestInit) =>
      Promise.resolve(
        init?.method === 'PUT'
          ? json({ errors: { displayName: ['bad'] } }, 400)
          : path === '/api/profile'
            ? json({ displayName: 'Học viên 1234', showOnLeaderboard: false })
            : json({}),
      ),
    );
    show(<Account />);
    await screen.findByRole('textbox', { name: 'Tên hiển thị' });
    await userEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));
    expect(await screen.findByText(/Không lưu được/)).toBeInTheDocument();
  });
});

describe('Account password section', () => {
  const openPassword = () =>
    render(
      <MemoryRouter initialEntries={['/account?tab=password']}>
        <Account />
      </MemoryRouter>,
    );

  it('changes the password with the current one and clears the form', async () => {
    fetchMock.mockImplementation((path: string, init?: RequestInit) =>
      Promise.resolve(
        path === '/api/manage/info' && init?.method === 'POST'
          ? json({ email: 'learner@example.test', isEmailConfirmed: false })
          : path === '/api/profile'
            ? json({ displayName: 'Học viên 1234', showOnLeaderboard: false })
            : json({}, 500),
      ),
    );
    openPassword();
    const submit = screen.getByRole('button', { name: 'Đổi mật khẩu' });
    await userEvent.type(screen.getByLabelText('Mật khẩu hiện tại'), 'Learn#2026');
    await userEvent.type(screen.getByLabelText('Mật khẩu mới'), 'Fresh#2027');
    await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'Fresh#2028');
    expect(screen.getByText('Hai mật khẩu mới chưa giống nhau.')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await userEvent.clear(screen.getByLabelText('Nhập lại mật khẩu mới'));
    await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'Fresh#2027');
    await userEvent.click(submit);
    expect(await screen.findByText('Đã đổi mật khẩu.')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(
      ([p, init]) => p === '/api/manage/info' && (init as RequestInit)?.method === 'POST',
    );
    expect(JSON.parse((post![1] as RequestInit).body as string)).toEqual({
      oldPassword: 'Learn#2026',
      newPassword: 'Fresh#2027',
    });
    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveValue('');
  });

  it('says when the current password is wrong', async () => {
    fetchMock.mockImplementation((path: string, init?: RequestInit) =>
      Promise.resolve(
        path === '/api/manage/info' && init?.method === 'POST'
          ? json({ errors: { PasswordMismatch: ['Incorrect password.'] } }, 400)
          : json({}, 500),
      ),
    );
    openPassword();
    await userEvent.type(screen.getByLabelText('Mật khẩu hiện tại'), 'Wrong#2026');
    await userEvent.type(screen.getByLabelText('Mật khẩu mới'), 'Fresh#2027');
    await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'Fresh#2027');
    await userEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeInTheDocument();
  });
});

describe('Account scenic decoration', () => {
  it('renders the scenic hero banner, passport card and privacy artwork', async () => {
    fetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/api/profile'
          ? json({ displayName: 'Minh Anh', showOnLeaderboard: true })
          : json({}),
      ),
    );
    const { container } = show(<Account />, '/account?tab=privacy');
    const hero = await screen.findByRole('region', { name: 'Tài khoản' });
    expect(hero.querySelector('img.account-hero-backdrop')).toHaveAttribute(
      'src',
      '/art/overview-sky.jpg',
    );
    expect(container.querySelector('img.account-cover-img')).toHaveAttribute(
      'src',
      '/art/overview-sky.jpg',
    );
    expect(await screen.findByText('Minh Anh', { selector: 'h1' })).toBeInTheDocument();
    expect(container.querySelector('.privacy-hero img')).toHaveAttribute(
      'src',
      '/art/data-safe.webp',
    );
  });
});
