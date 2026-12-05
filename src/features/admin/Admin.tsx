import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import ContentManager from './ContentManager';
import RagManager from './RagManager';
import DeleteAccountDialog from './DeleteAccountDialog';
import { AdminPageHead, AdminSection, AdminToast, useFocusNext } from './AdminUi';
import { useBi } from '../../i18n';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { useApp } from '../../app/store';
import { ApiError, AuthError, useAuth } from '../../services/auth';
import { useSignOut } from '../account/useSignOut';
import '../../styles/admin.css';
import {
  fetchOverview,
  fetchUsers,
  hideFromLeaderboard,
  refreshAdmin,
  setAdminRole,
  setLocked,
  useAdmin,
  type AdminUser,
  type DeleteResult,
  type Overview,
} from '../../services/admin';

type Bi = (vi: string, en: string) => string;

const REFRESH_MS = 30_000;
type Band = 'online' | 'today' | 'week' | 'older' | 'never';
type RoleFilter = 'all' | 'admin' | 'learner' | 'locked';
/** A row action that waits for its second click. */
type Pending = { id: string; kind: 'lock' | 'grant' | 'revoke' };

function bandOf(user: AdminUser, now: number): Band {
  if (user.online) return 'online';
  if (!user.lastSeenAt) return 'never';
  const seen = new Date(user.lastSeenAt);
  if (seen.toDateString() === new Date(now).toDateString()) return 'today';
  return now - +seen < 7 * 86_400_000 ? 'week' : 'older';
}

/** Why the console could not load, and what to do about it. */
function loadErrorText(error: unknown, bi: Bi) {
  if (error instanceof AuthError && error.kind === 'network')
    return bi(
      'Không kết nối được máy chủ API. Kiểm tra EnglishUp.Api đang chạy rồi bấm Thử lại.',
      'Cannot reach the API server. Check that EnglishUp.Api is running, then retry.',
    );
  if (error instanceof ApiError && error.status === 403)
    return bi(
      'Tài khoản này không còn quyền quản trị. Hãy đăng nhập bằng tài khoản quản trị.',
      'This account is no longer an admin. Sign in with an admin account.',
    );
  return bi(
    'Không tải được dữ liệu quản trị. Hãy kiểm tra máy chủ rồi bấm Thử lại.',
    'Could not load the admin data. Check the server, then retry.',
  );
}

/** Why a row action failed; shown inside that row. */
function actionErrorText(error: unknown, bi: Bi) {
  if (error instanceof AuthError)
    return error.kind === 'network'
      ? bi(
          'Mất kết nối tới máy chủ, thay đổi chưa được lưu. Kiểm tra mạng hoặc API rồi thử lại.',
          'Lost the connection to the server; nothing was saved. Check the network or the API, then try again.',
        )
      : bi(
          'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử lại.',
          'Your session has expired. Sign in again, then retry.',
        );
  if (error instanceof ApiError) {
    if (error.status === 400)
      return bi(
        'Không thể thực hiện thao tác này lên chính tài khoản của bạn.',
        'You cannot do this to your own account.',
      );
    if (error.status === 403)
      return bi(
        'Tài khoản của bạn không còn quyền quản trị nên máy chủ từ chối.',
        'Your account is no longer an admin, so the server refused.',
      );
    if (error.status === 404)
      return bi(
        'Tài khoản này không còn tồn tại; danh sách đang được làm mới.',
        'This account no longer exists; the list is being refreshed.',
      );
    return bi(
      `Máy chủ báo lỗi (HTTP ${error.status}). Hãy thử lại.`,
      `The server failed (HTTP ${error.status}). Try again.`,
    );
  }
  return bi('Không lưu được thay đổi. Hãy thử lại.', 'Could not save the change. Try again.');
}

export default function Admin() {
  const bi = useBi();
  const locale = useApp((state) => (state.settings.language === 'vi' ? 'vi-VN' : 'en-US'));
  const email = useAuth((state) => state.email);
  const { isAdmin, checkedFor } = useAdmin();
  const [params] = useSearchParams();
  const rawTab = params.get('tab');
  const tab = rawTab === 'content' ? 'content' : rawTab === 'rag' ? 'rag' : 'overview';
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [bandFilter, setBandFilter] = useState<'all' | Band>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [loadError, setLoadError] = useState<unknown>(null);
  const [rowError, setRowError] = useState<{ id: string; error: unknown } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [deletingUser, setDeletingUser] = useState<AdminUser | null>(null);
  const usersHeading = useRef<HTMLHeadingElement>(null);
  const setFocusNext = useFocusNext(usersHeading);
  // Only the latest load may write: a refresh that started before a delete must not bring the row back.
  const loadTicket = useRef(0);

  async function load(term = search) {
    const ticket = ++loadTicket.current;
    setRefreshing(true);
    try {
      const [o, u] = await Promise.all([fetchOverview(), fetchUsers(term)]);
      if (ticket !== loadTicket.current) return;
      setOverview(o);
      setUsers(u);
      setLoadError(null);
    } catch (e) {
      if (ticket === loadTicket.current) setLoadError(e ?? new Error('load failed'));
    } finally {
      if (ticket === loadTicket.current) setRefreshing(false);
    }
  }

  // Refresh on a timer so the online count stays live; searching reloads after a short pause.
  useEffect(() => {
    if (!email || !isAdmin || checkedFor !== email || tab !== 'overview') return;
    const pause = setTimeout(() => void load(search), 300);
    const timer = setInterval(() => void load(search), REFRESH_MS);
    return () => {
      clearTimeout(pause);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, isAdmin, checkedFor, search, tab]);

  // Signed out: sign in first. A learner account belongs in the learning app, not here.
  if (!email) return <Navigate to="/login?next=/admin" replace />;
  if (checkedFor !== email)
    return (
      <AdminShell>
        <p role="status" className="ac-wait">
          {bi('Đang kiểm tra quyền…', 'Checking access…')}
        </p>
      </AdminShell>
    );
  if (!isAdmin) return <Navigate to="/" replace />;
  if (tab === 'content')
    return (
      <AdminShell>
        <ContentManager />
      </AdminShell>
    );
  if (tab === 'rag')
    return (
      <AdminShell>
        <RagManager />
      </AdminShell>
    );

  /** Runs a row action; success shows a toast and reloads, failure is explained in the row. */
  async function act(
    user: AdminUser,
    key: string,
    action: () => Promise<void>,
    success: string,
    next: string[],
  ) {
    setBusy(user.id);
    setPending(null);
    setRowError(null);
    try {
      await action();
      setFeedback(success);
      await load();
      setFocusNext([...next.map((n) => `${user.id}:${n}`), `${user.id}:`]);
    } catch (e) {
      setRowError({ id: user.id, error: e });
      setFocusNext([`${user.id}:${key}`, `${user.id}:`]);
      if (e instanceof ApiError && e.status === 404) void load();
    } finally {
      setBusy(null);
    }
  }

  function ask(user: AdminUser, kind: Pending['kind']) {
    setRowError(null);
    setPending({ id: user.id, kind });
    setFocusNext([`${user.id}:cancel`]);
  }

  function cancel() {
    if (pending) setFocusNext([`${pending.id}:${pending.kind}`, `${pending.id}:`]);
    setPending(null);
  }

  /** The account is gone: its row leaves at once, a toast says so, then the page reloads both lists. */
  function onDeleted(target: AdminUser, result: DeleteResult) {
    setUsers((prev) => prev.filter((u) => u.id !== target.id));
    setDeletingUser(null);
    setPending(null);
    setRowError(null);
    setFeedback(
      result === 'deleted'
        ? bi(
            `Đã xoá tài khoản ${target.email} khỏi hệ thống.`,
            `Deleted ${target.email} from the system.`,
          )
        : bi(
            `Tài khoản ${target.email} đã được xoá trước đó.`,
            `Account ${target.email} was already deleted.`,
          ),
    );
    usersHeading.current?.focus();
    void load();
  }

  const num = new Intl.NumberFormat(locale);
  const now = overview ? Date.parse(overview.at) : Date.now();
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const lastSeen = (iso?: string | null) => {
    if (!iso) return bi('Chưa mở app lần nào', 'Never opened the app');
    const minutes = Math.round((Date.parse(iso) - now) / 60_000);
    if (minutes > -60) return relative.format(minutes, 'minute');
    if (minutes > -24 * 60) return relative.format(Math.round(minutes / 60), 'hour');
    return new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
  };
  const updatedAt = overview
    ? new Date(overview.at).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;
  const bands: { id: Band; name: string }[] = [
    { id: 'online', name: bi('Online', 'Online') },
    { id: 'today', name: bi('Hôm nay', 'Today') },
    { id: 'week', name: bi('7 ngày', '7 days') },
    { id: 'older', name: bi('Lâu hơn', 'Older') },
    { id: 'never', name: bi('Chưa mở app', 'Never seen') },
  ];

  const share = overview && overview.users ? (overview.online / overview.users) * 100 : 0;
  const sharePct = Math.round(share);
  const activePct =
    overview && overview.users ? Math.round((overview.activeToday / overview.users) * 100) : 0;
  const windowMinutes = overview ? Math.max(1, Math.round(overview.onlineWindowSeconds / 60)) : 2;
  const ringRadius = 36;
  const ringLength = 2 * Math.PI * ringRadius;

  const kpis: {
    id: string;
    tone: 'cobalt' | 'emerald' | 'teal';
    icon: IconName;
    label: string;
    value: number;
    note: string;
  }[] = overview
    ? [
        {
          id: 'today',
          tone: 'cobalt',
          icon: 'user',
          label: bi('Mở app hôm nay', 'Opened today'),
          value: overview.activeToday,
          note: bi(`${activePct}% tổng số tài khoản`, `${activePct}% of all accounts`),
        },
        {
          id: 'attempts',
          tone: 'emerald',
          icon: 'check',
          label: bi('Lượt luyện tập', 'Practices'),
          value: overview.attemptsToday,
          note: bi('Bài làm được ghi nhận hôm nay', 'Exercises logged today'),
        },
        {
          id: 'tom',
          tone: 'teal',
          icon: 'assistant',
          label: bi('Câu hỏi cho Tom', 'Questions for Tom'),
          value: overview.questionsToday,
          note: bi('Lượt hỏi trợ giảng AI hôm nay', 'Tutor questions today'),
        },
        {
          id: 'races',
          tone: 'cobalt',
          icon: 'game',
          label: bi('Ván đua 60 giây', '60-second races'),
          value: overview.gamesToday,
          note: bi('Ván chơi xong hôm nay', 'Races finished today'),
        },
      ]
    : [];

  const matchesRole = (u: AdminUser) => {
    if (roleFilter === 'admin') return u.isAdmin;
    if (roleFilter === 'learner') return !u.isAdmin;
    if (roleFilter === 'locked') return u.locked;
    return true;
  };
  const roleUsers = users.filter(matchesRole);
  const visibleUsers =
    bandFilter === 'all' ? roleUsers : roleUsers.filter((u) => bandOf(u, now) === bandFilter);
  const roleOptions: { id: RoleFilter; label: string; count: number }[] = [
    { id: 'all', label: bi('Mọi vai trò', 'All roles'), count: users.length },
    { id: 'admin', label: bi('Quản trị', 'Admins'), count: users.filter((u) => u.isAdmin).length },
    {
      id: 'learner',
      label: bi('Học viên', 'Learners'),
      count: users.filter((u) => !u.isAdmin).length,
    },
    { id: 'locked', label: bi('Bị khoá', 'Locked'), count: users.filter((u) => u.locked).length },
  ];
  const filtered = bandFilter !== 'all' || roleFilter !== 'all';
  const hasFilters = Boolean(search.trim()) || filtered;
  const clearFilters = () => {
    setSearch('');
    setBandFilter('all');
    setRoleFilter('all');
  };

  function hideButton(u: AdminUser) {
    if (!u.showOnLeaderboard) return null;
    return (
      <button
        type="button"
        data-action={`${u.id}:hide`}
        disabled={busy === u.id}
        onClick={() =>
          void act(
            u,
            'hide',
            () => hideFromLeaderboard(u.id),
            bi(`Đã ẩn ${u.email} khỏi bảng xếp hạng.`, `Hid ${u.email} from the leaderboard.`),
            ['grant', 'revoke'],
          )
        }
      >
        <SkillIcon skill="eyeOff" size={15} />
        {bi('Ẩn khỏi BXH', 'Hide from board')}
      </button>
    );
  }

  function rowActions(u: AdminUser) {
    const rowBusy = busy === u.id;
    const waiting = pending?.id === u.id ? pending.kind : null;
    const confirmPair = (kind: Pending['kind'], label: string, onConfirm: () => void) => (
      <span className="ac-confirm" data-kind={kind}>
        <button
          type="button"
          className="ac-confirm-yes"
          data-action={`${u.id}:confirm`}
          disabled={rowBusy}
          onClick={onConfirm}
        >
          <SkillIcon skill="check" size={15} />
          {label}
        </button>
        <button type="button" data-action={`${u.id}:cancel`} disabled={rowBusy} onClick={cancel}>
          {bi('Huỷ', 'Cancel')}
        </button>
      </span>
    );

    const role = u.isAdmin ? (
      waiting === 'revoke' ? (
        confirmPair(
          'revoke',
          bi('Xác nhận huỷ quyền', 'Confirm revoke'),
          () =>
            void act(
              u,
              'revoke',
              () => setAdminRole(u.id, false),
              bi(`Đã huỷ quyền quản trị của ${u.email}.`, `Revoked admin access from ${u.email}.`),
              ['grant'],
            ),
        )
      ) : (
        <button
          type="button"
          data-action={`${u.id}:revoke`}
          disabled={rowBusy}
          onClick={() => ask(u, 'revoke')}
        >
          <SkillIcon skill="shield" size={15} />
          {bi('Huỷ quản trị', 'Revoke admin')}
        </button>
      )
    ) : waiting === 'grant' ? (
      confirmPair(
        'grant',
        bi('Xác nhận duyệt', 'Confirm admin'),
        () =>
          void act(
            u,
            'grant',
            () => setAdminRole(u.id, true),
            bi(`Đã duyệt quyền quản trị cho ${u.email}.`, `Granted admin access to ${u.email}.`),
            ['revoke'],
          ),
      )
    ) : (
      <button
        type="button"
        data-action={`${u.id}:grant`}
        disabled={rowBusy}
        onClick={() => ask(u, 'grant')}
      >
        <SkillIcon skill="shield" size={15} />
        {bi('Duyệt quản trị', 'Grant admin')}
      </button>
    );

    const lock = u.locked ? (
      <button
        type="button"
        data-action={`${u.id}:unlock`}
        disabled={rowBusy}
        onClick={() =>
          void act(
            u,
            'unlock',
            () => setLocked(u.id, false),
            bi(`Đã mở khoá ${u.email}.`, `Unlocked ${u.email}.`),
            ['lock'],
          )
        }
      >
        <SkillIcon skill="lock" size={15} />
        {bi('Mở khoá', 'Unlock')}
      </button>
    ) : waiting === 'lock' ? (
      confirmPair(
        'lock',
        bi('Xác nhận khoá', 'Confirm lock'),
        () =>
          void act(
            u,
            'lock',
            () => setLocked(u.id, true),
            bi(`Đã khoá tài khoản ${u.email}.`, `Locked ${u.email}.`),
            ['unlock'],
          ),
      )
    ) : (
      <button
        type="button"
        data-action={`${u.id}:lock`}
        disabled={rowBusy}
        onClick={() => ask(u, 'lock')}
      >
        <SkillIcon skill="lock" size={15} />
        {bi('Khoá', 'Lock')}
      </button>
    );

    return (
      <>
        {hideButton(u)}
        {role}
        {lock}
        <span className="ac-actions-rule" aria-hidden="true" />
        <button
          type="button"
          className="danger-outline ac-delete"
          data-action={`${u.id}:delete`}
          disabled={rowBusy}
          aria-label={bi(`Xoá tài khoản ${u.email}`, `Delete ${u.email}`)}
          onClick={() => {
            setPending(null);
            setRowError(null);
            setDeletingUser(u);
          }}
        >
          <SkillIcon skill="trash" size={15} />
          {bi('Xoá', 'Delete')}
        </button>
      </>
    );
  }

  return (
    <AdminShell>
      <AdminPageHead
        title={bi('Tổng quan', 'Overview')}
        meta={
          updatedAt
            ? bi(
                `Tự cập nhật mỗi 30 giây · Lần cuối lúc ${updatedAt}`,
                `Refreshes every 30 seconds · Last update ${updatedAt}`,
              )
            : bi('Đang tải số liệu…', 'Loading figures…')
        }
      >
        <button
          type="button"
          className="ac-refresh"
          aria-busy={refreshing}
          disabled={refreshing}
          onClick={() => void load()}
        >
          <span className={refreshing ? 'ac-spin' : undefined} aria-hidden="true">
            <SkillIcon skill="sync" size={16} />
          </span>
          {bi('Làm mới', 'Refresh')}
        </button>
      </AdminPageHead>

      {loadError !== null && (
        <div className="ac-alert" role="alert">
          <SkillIcon skill="alert" size={18} />
          <p>{loadErrorText(loadError, bi)}</p>
          <button type="button" onClick={() => void load()}>
            {bi('Thử lại', 'Retry')}
          </button>
        </div>
      )}

      <AdminSection
        id="zone-presence"
        number="01"
        title={bi('Hiện diện & hoạt động hôm nay', 'Presence & today’s activity')}
        description={bi(
          'Ai đang mở app ngay lúc này và học viên đã làm gì từ đầu ngày.',
          'Who has the app open right now, and what learners have done since midnight.',
        )}
        tools={
          <p className="ac-band-note">
            {bi(
              `Online: mở app trong ${windowMinutes} phút gần nhất`,
              `Online: app open in the last ${windowMinutes} minutes`,
            )}
          </p>
        }
      >
        {overview ? (
          <div className="ac-overview">
            <article className="ac-hero" aria-label={bi('Đang online', 'Online now')}>
              <div className="ac-hero-top">
                <p className="ac-hero-label">
                  <span className="ac-live" aria-hidden="true" />
                  {bi('Đang online', 'Online now')}
                </p>
                <span className="ac-hero-window">
                  {bi(`${windowMinutes} phút gần đây`, `Last ${windowMinutes} min`)}
                </span>
              </div>

              <div className="ac-hero-main">
                <div className="ac-hero-count">
                  <strong className="ac-hero-value">{num.format(overview.online)}</strong>
                  <span className="ac-hero-of">
                    {bi(
                      `${overview.online}/${overview.users} tài khoản`,
                      `${overview.online}/${overview.users} accounts`,
                    )}
                  </span>
                </div>
                <div className="ac-ring" aria-hidden="true">
                  <svg width="92" height="92" viewBox="0 0 92 92">
                    <circle className="ac-ring-track" cx="46" cy="46" r={ringRadius} />
                    {sharePct > 0 && (
                      <circle
                        className="ac-ring-fill"
                        cx="46"
                        cy="46"
                        r={ringRadius}
                        strokeDasharray={ringLength}
                        strokeDashoffset={ringLength * (1 - Math.min(100, sharePct) / 100)}
                        transform="rotate(-90 46 46)"
                      />
                    )}
                  </svg>
                  <span className="ac-ring-pct">{sharePct}%</span>
                </div>
              </div>

              <div className="ac-hero-split">
                <div className="ac-hero-legend">
                  <span>
                    <i className="ac-dot" data-tone="online" aria-hidden="true" />
                    {bi('Trực tuyến', 'Online')} <b>{num.format(overview.online)}</b>
                  </span>
                  <span>
                    <i className="ac-dot" data-tone="offline" aria-hidden="true" />
                    {bi('Ngoại tuyến', 'Offline')} <b>{num.format(overview.offline)}</b>
                  </span>
                </div>
                <div
                  className="ac-hero-bar"
                  role="img"
                  aria-label={bi(
                    `${overview.online} trên ${overview.users} tài khoản đang online`,
                    `${overview.online} of ${overview.users} accounts online`,
                  )}
                >
                  <span style={{ width: `${share}%` }} />
                </div>
              </div>

              <dl className="ac-hero-tiles">
                <div>
                  <dt>{bi('Tổng tài khoản', 'Total accounts')}</dt>
                  <dd>{num.format(overview.users)}</dd>
                </div>
                <div>
                  <dt>{bi('Tỉ lệ dùng hôm nay', 'Used today')}</dt>
                  <dd>{activePct}%</dd>
                </div>
              </dl>
            </article>

            <div className="ac-overview-side">
              <ul className="ac-kpis" aria-label={bi('Hoạt động hôm nay', 'Today’s activity')}>
                {kpis.map((kpi) => (
                  <li key={kpi.id} className="ac-kpi" data-tone={kpi.tone}>
                    <div className="ac-kpi-head">
                      <span className="ac-kpi-icon" aria-hidden="true">
                        <SkillIcon skill={kpi.icon} size={18} />
                      </span>
                      <p className="ac-kpi-label">{kpi.label}</p>
                    </div>
                    <p className="ac-kpi-value">{num.format(kpi.value)}</p>
                    <p className="ac-kpi-note">{kpi.note}</p>
                  </li>
                ))}
              </ul>

              <div className="ac-quick">
                <button
                  type="button"
                  className="ac-quick-card"
                  data-tone="cobalt"
                  aria-pressed={roleFilter === 'admin'}
                  onClick={() => setRoleFilter((r) => (r === 'admin' ? 'all' : 'admin'))}
                >
                  <span className="ac-quick-icon" aria-hidden="true">
                    <SkillIcon skill="shield" size={16} />
                  </span>
                  <span className="ac-quick-title">{bi('Quản trị viên', 'Administrators')}</span>
                  <span className="ac-quick-value">{num.format(overview.admins)}</span>
                  <span className="ac-quick-hint">
                    {roleFilter === 'admin'
                      ? bi('Đang lọc danh sách', 'Filtering the list')
                      : bi('Lọc danh sách bên dưới', 'Filter the list below')}
                  </span>
                </button>
                <button
                  type="button"
                  className="ac-quick-card"
                  data-tone={overview.locked > 0 ? 'crimson' : 'neutral'}
                  aria-pressed={roleFilter === 'locked'}
                  onClick={() => setRoleFilter((r) => (r === 'locked' ? 'all' : 'locked'))}
                >
                  <span className="ac-quick-icon" aria-hidden="true">
                    <SkillIcon skill="lock" size={16} />
                  </span>
                  <span className="ac-quick-title">{bi('Tài khoản khoá', 'Locked accounts')}</span>
                  <span className="ac-quick-value">{num.format(overview.locked)}</span>
                  <span className="ac-quick-hint">
                    {roleFilter === 'locked'
                      ? bi('Đang lọc danh sách', 'Filtering the list')
                      : overview.locked > 0
                        ? bi('Lọc để rà soát', 'Filter to review')
                        : bi('Không có tài khoản bị khoá', 'No locked accounts')}
                  </span>
                </button>
                <Link className="ac-quick-card" data-tone="teal" to="/admin?tab=rag">
                  <span className="ac-quick-icon" aria-hidden="true">
                    <SkillIcon skill="assistant" size={16} />
                  </span>
                  <span className="ac-quick-title">{bi('Kho RAG Tom', 'Tom’s RAG store')}</span>
                  <span className="ac-quick-value">{num.format(overview.knowledgeChunks)}</span>
                  <span className="ac-quick-hint">
                    {bi('đoạn kiến thức · Mở Quản lý RAG', 'passages · Open RAG management')}
                    <SkillIcon skill="arrow" size={13} />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        ) : (
          loadError === null && (
            <div className="ac-overview ac-overview-loading" aria-hidden="true">
              <div className="ac-skeleton ac-skeleton-hero" />
              <div className="ac-skeleton ac-skeleton-side" />
            </div>
          )
        )}
      </AdminSection>

      <AdminSection
        id="users-title"
        number="02"
        className="ac-users"
        headingRef={usersHeading}
        title={`${bi('Người dùng', 'Users')} (${users.length})`}
        description={
          hasFilters
            ? bi(
                `Đang hiện ${visibleUsers.length}/${users.length} tài khoản khớp tìm kiếm và bộ lọc.`,
                `Showing ${visibleUsers.length} of ${users.length} accounts that match the search and filters.`,
              )
            : bi(
                'Xếp theo lần mở app gần nhất; khoá, phân quyền và xoá đều cần xác nhận.',
                'Ordered by last visit; locking, roles and deletion each ask for confirmation.',
              )
        }
        tools={
          <label className="ac-search">
            <span className="ac-sr">{bi('Tìm người dùng', 'Search users')}</span>
            <SkillIcon skill="search" size={16} />
            <input
              type="search"
              placeholder={bi('Tìm email hoặc tên', 'Search email or name')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        }
      >
        <div className="ac-filterbox">
          <div className="ac-filter-group">
            <span className="ac-filter-caption">{bi('Hoạt động', 'Activity')}</span>
            <div
              className="ac-chips"
              role="group"
              aria-label={bi('Lọc theo hoạt động', 'Filter by activity')}
            >
              <button
                type="button"
                className="ac-chip"
                aria-pressed={bandFilter === 'all'}
                onClick={() => setBandFilter('all')}
              >
                {bi('Tất cả', 'All')} <span className="ac-chip-count">{roleUsers.length}</span>
              </button>
              {bands.map((band) => {
                const count = roleUsers.filter((u) => bandOf(u, now) === band.id).length;
                return (
                  <button
                    key={band.id}
                    type="button"
                    className="ac-chip"
                    data-empty={count === 0 || undefined}
                    aria-pressed={bandFilter === band.id}
                    onClick={() => setBandFilter(band.id)}
                  >
                    <i className="ac-dot" data-tone={band.id} aria-hidden="true" />
                    {band.name} <span className="ac-chip-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ac-filter-group">
            <span className="ac-filter-caption">{bi('Vai trò & khoá', 'Role & lock')}</span>
            <div className="ac-filter-row">
              <div
                className="ac-chips"
                role="group"
                aria-label={bi('Lọc theo vai trò', 'Filter by role')}
              >
                {roleOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="ac-chip"
                    data-empty={opt.count === 0 || undefined}
                    aria-pressed={roleFilter === opt.id}
                    onClick={() => setRoleFilter(opt.id)}
                  >
                    {opt.label} <span className="ac-chip-count">{opt.count}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ac-link-btn"
                disabled={!hasFilters}
                onClick={clearFilters}
              >
                {bi('Xoá bộ lọc', 'Clear filters')}
              </button>
            </div>
          </div>
        </div>

        <div className="ac-userlist">
          {visibleUsers.length > 0 && (
            <div className="ac-userhead" aria-hidden="true">
              <span />
              <span>{bi('Tài khoản', 'Account')}</span>
              <span>{bi('Vai trò', 'Role')}</span>
              <span>{bi('Luyện tập · lần mở app', 'Practice · last visit')}</span>
              <span>{bi('Thao tác', 'Actions')}</span>
            </div>
          )}

          {bands
            .filter((band) => bandFilter === 'all' || bandFilter === band.id)
            .map((band) => {
              const members = roleUsers.filter((u) => bandOf(u, now) === band.id);
              if (!members.length) return null;
              return (
                <section key={band.id} className="ac-usergroup" aria-label={band.name}>
                  <h3 className="ac-usergroup-title">
                    <i className="ac-dot" data-tone={band.id} aria-hidden="true" />
                    {band.name}
                    <span className="ac-count">{members.length}</span>
                  </h3>
                  <ol className="ac-rows">
                    {members.map((u) => {
                      const self = u.email === email;
                      const name = u.displayName?.trim();
                      const state = u.locked
                        ? 'locked'
                        : u.isAdmin
                          ? 'admin'
                          : u.online
                            ? 'online'
                            : 'idle';
                      return (
                        <li
                          key={u.id}
                          className="ac-user"
                          data-self={self || undefined}
                          aria-busy={busy === u.id || undefined}
                        >
                          <span className="ac-avatar" data-state={state} aria-hidden="true">
                            {(name || u.email).charAt(0).toUpperCase()}
                            {u.online && <span className="ac-avatar-live" />}
                          </span>

                          <div className="ac-who">
                            <p className="ac-who-main">
                              <strong className="ac-email" title={u.email}>
                                {u.email}
                              </strong>
                              {self && <span className="ac-you">{bi('Bạn', 'You')}</span>}
                            </p>
                            <p className="ac-who-sub" data-empty={!name || undefined}>
                              {name || bi('Chưa đặt tên hiển thị', 'No display name')}
                            </p>
                          </div>

                          <div className="ac-tags">
                            {u.isAdmin ? (
                              <em className="ac-tag" data-tone="cobalt">
                                {bi('Quản trị', 'Admin')}
                              </em>
                            ) : (
                              <em className="ac-tag">{bi('Học viên', 'Learner')}</em>
                            )}
                            {u.locked && (
                              <em className="ac-tag" data-tone="crimson">
                                {bi('Bị khoá', 'Locked')}
                              </em>
                            )}
                            {u.showOnLeaderboard && (
                              <em className="ac-tag" data-tone="emerald">
                                {bi('Trên BXH', 'On board')}
                              </em>
                            )}
                          </div>

                          <div className="ac-stats">
                            <p className="ac-stats-main">
                              <b>{num.format(u.points)}</b> {bi('điểm', 'pts')}
                              <span aria-hidden="true"> · </span>
                              <b>{num.format(u.attempts)}</b> {bi('lượt', 'practices')}
                            </p>
                            <p className="ac-seen">
                              {u.online ? (
                                <span className="ac-seen-live">
                                  {bi('Đang online', 'Online now')}
                                </span>
                              ) : (
                                lastSeen(u.lastSeenAt)
                              )}
                            </p>
                          </div>

                          <div className="ac-row-actions">
                            {self ? (
                              <>
                                {hideButton(u)}
                                <span className="ac-self-note">
                                  {bi('Phiên quản trị của bạn', 'Your admin session')}
                                </span>
                              </>
                            ) : (
                              rowActions(u)
                            )}
                          </div>

                          {rowError?.id === u.id && (
                            <p className="ac-row-error" role="alert">
                              <SkillIcon skill="alert" size={15} />
                              {actionErrorText(rowError.error, bi)}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              );
            })}

          {overview && !visibleUsers.length && (
            <div className="ac-empty">
              <SkillIcon skill="search" size={20} />
              <p>
                {hasFilters
                  ? bi('Không có người dùng phù hợp với bộ lọc.', 'No matching users.')
                  : bi('Chưa có tài khoản nào.', 'No accounts yet.')}
              </p>
              {hasFilters && (
                <p className="ac-empty-hint">
                  {bi(
                    'Bấm “Xoá bộ lọc” ở trên để xem lại toàn bộ danh sách.',
                    'Use “Clear filters” above to see the whole list again.',
                  )}
                </p>
              )}
            </div>
          )}
        </div>
      </AdminSection>

      <AdminToast message={feedback} onClose={() => setFeedback(null)} />

      {deletingUser && (
        <DeleteAccountDialog
          user={deletingUser}
          onClose={() => setDeletingUser(null)}
          onDeleted={onDeleted}
        />
      )}
    </AdminShell>
  );
}

const tabs = [
  { id: 'overview', to: '/admin', icon: 'dashboard', vi: 'Tổng quan', en: 'Overview' },
  { id: 'content', to: '/admin?tab=content', icon: 'reading', vi: 'Học liệu', en: 'Content' },
  { id: 'rag', to: '/admin?tab=rag', icon: 'assistant', vi: 'Quản lý RAG', en: 'RAG management' },
] as const;

/** The admin frame: a sticky bar on the page column with the three areas and the app actions. */
function AdminShell({ children }: { children: React.ReactNode }) {
  const bi = useBi();
  const leave = useSignOut();
  const { settings, update } = useApp();
  const email = useAuth((state) => state.email);
  const checkedFor = useAdmin((state) => state.checkedFor);
  const tabParam = useSearchParams()[0].get('tab');
  const current = tabParam === 'content' || tabParam === 'rag' ? tabParam : 'overview';
  const dark = settings.theme === 'dark';
  // Opening /admin directly (or after a reload) checks the role here; the learning shell is not mounted.
  useEffect(() => {
    if (email && checkedFor !== email) void refreshAdmin();
  }, [email, checkedFor]);
  return (
    <div className="admin-shell">
      <a className="skip" href="#main">
        {bi('Đến nội dung chính', 'Skip to content')}
      </a>
      <header className="ac-top">
        <div className="ac-top-inner">
          <Link className="ac-brand" to="/admin">
            <span className="brand-mark" aria-hidden="true">
              e<span>↗</span>
            </span>
            <span className="ac-brand-name">EnglishUp</span>
            <span className="ac-brand-badge">{bi('Quản trị', 'Admin')}</span>
          </Link>
          <nav className="ac-tabs" aria-label={bi('Khu quản trị', 'Admin areas')}>
            {tabs.map((item) => (
              <Link
                key={item.id}
                className="ac-tab"
                to={item.to}
                aria-current={current === item.id ? 'page' : undefined}
              >
                <SkillIcon skill={item.icon} size={16} />
                {bi(item.vi, item.en)}
              </Link>
            ))}
          </nav>
          <div className="ac-top-actions">
            <Link className="ac-top-btn" to="/">
              <SkillIcon skill="home" size={16} />
              <span className="ac-top-label">{bi('Vào góc học tập', 'Learning app')}</span>
            </Link>
            <div
              className="ac-seg"
              role="group"
              aria-label={bi('Ngôn ngữ giao diện', 'Interface language')}
            >
              <button
                type="button"
                aria-pressed={settings.language === 'vi'}
                onClick={() => void update({ language: 'vi' })}
              >
                VI
              </button>
              <button
                type="button"
                aria-pressed={settings.language === 'en'}
                onClick={() => void update({ language: 'en' })}
              >
                EN
              </button>
            </div>
            <div className="ac-seg" role="group" aria-label={bi('Giao diện', 'Theme')}>
              <button
                type="button"
                aria-pressed={!dark}
                onClick={() => void update({ theme: 'light' })}
              >
                <SkillIcon skill="sun" size={15} />
                <span className="ac-top-label">{bi('Sáng', 'Light')}</span>
              </button>
              <button
                type="button"
                aria-pressed={dark}
                onClick={() => void update({ theme: 'dark' })}
              >
                <SkillIcon skill="moon" size={15} />
                <span className="ac-top-label">{bi('Tối', 'Dark')}</span>
              </button>
            </div>
            {email && (
              <button type="button" className="ac-top-btn" onClick={() => void leave()}>
                <SkillIcon skill="logout" size={16} />
                <span className="ac-top-label">{bi('Đăng xuất', 'Sign out')}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="ac-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
