import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useSearchParams } from 'react-router-dom';
import ContentManager from './ContentManager';
import RagManager from './RagManager';
import DeleteAccountDialog from './DeleteAccountDialog';
import { useBi } from '../../i18n';
import { Notice, PageTitle } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { useApp } from '../../app/store';
import { ApiError, useAuth } from '../../services/auth';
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

const REFRESH_MS = 30_000;
type Band = 'online' | 'today' | 'week' | 'older' | 'never';
type RoleFilter = 'all' | 'admin' | 'learner' | 'locked';

function bandOf(user: AdminUser, now: number): Band {
  if (user.online) return 'online';
  if (!user.lastSeenAt) return 'never';
  const seen = new Date(user.lastSeenAt);
  if (seen.toDateString() === new Date(now).toDateString()) return 'today';
  return now - +seen < 7 * 86_400_000 ? 'week' : 'older';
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
  const [error, setError] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [confirmingAdmin, setConfirmingAdmin] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<AdminUser | null>(null);
  const usersHeading = useRef<HTMLHeadingElement>(null);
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
      setError(null);
    } catch (e) {
      if (ticket === loadTicket.current) setError(e instanceof ApiError ? e.status : 0);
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
        <p role="status" className="signin-wait">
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

  async function act(user: AdminUser, action: () => Promise<void>, successMessage?: string) {
    setBusy(user.id);
    setConfirming(null);
    setConfirmingAdmin(null);
    setError(null);
    try {
      await action();
      if (successMessage) setFeedback(successMessage);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.status : 0);
    } finally {
      setBusy(null);
    }
  }

  /** The account is gone: its row leaves at once, a toast says so, then the page reloads both lists. */
  function onDeleted(target: AdminUser, result: DeleteResult) {
    setUsers((prev) => prev.filter((u) => u.id !== target.id));
    setDeletingUser(null);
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

  const now = overview ? Date.parse(overview.at) : Date.now();
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const lastSeen = (iso?: string | null) => {
    if (!iso) return bi('Chưa mở app', 'Never seen');
    const minutes = Math.round((Date.parse(iso) - now) / 60_000);
    if (minutes > -60) return relative.format(minutes, 'minute');
    if (minutes > -24 * 60) return relative.format(Math.round(minutes / 60), 'hour');
    return new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
  };
  const updatedAtLabel = overview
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
  const activeSharePct =
    overview && overview.users ? Math.round((overview.activeToday / overview.users) * 100) : 0;
  const adminsPct =
    overview && overview.users ? Math.round((overview.admins / overview.users) * 100) : 0;
  const windowMinutes = overview ? Math.max(1, Math.round(overview.onlineWindowSeconds / 60)) : 2;
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(0, Math.min(100, sharePct)) / 100);

  const kpis = overview
    ? ([
        {
          accent: 'today',
          label: bi('Mở app hôm nay', 'Opened today'),
          value: overview.activeToday,
          note: bi(`${activeSharePct}% tổng tài khoản`, `${activeSharePct}% of total accounts`),
          icon: 'user',
        },
        {
          accent: 'attempts',
          label: bi('Lượt luyện tập', 'Practices'),
          value: overview.attemptsToday,
          note: bi('Bài tập ghi nhận hôm nay', 'Logged exercises today'),
          icon: 'check',
        },
        {
          accent: 'tom',
          label: bi('Câu hỏi cho Tom', 'Questions for Tom'),
          value: overview.questionsToday,
          note: bi('Lượt hỏi đáp AI hôm nay', 'Tutor chats today'),
          icon: 'assistant',
        },
        {
          accent: 'races',
          label: bi('Ván đua 60 giây', '60s races'),
          value: overview.gamesToday,
          note: bi('Trận đấu tốc độ hôm nay', 'Speed quizzes today'),
          icon: 'game',
        },
      ] as const)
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
  const adminsCount = users.filter((u) => u.isAdmin).length;
  const learnersCount = users.filter((u) => !u.isAdmin).length;
  const lockedCount = users.filter((u) => u.locked).length;
  const hasFilters = Boolean(search.trim()) || bandFilter !== 'all' || roleFilter !== 'all';

  return (
    <AdminShell>
      <PageTitle
        title={bi('Tổng quan', 'Overview')}
        meta={
          updatedAtLabel
            ? bi(
                `Tự động đồng bộ mỗi 30 giây · Cập nhật lúc ${updatedAtLabel}`,
                `Auto-sync every 30s · Updated at ${updatedAtLabel}`,
              )
            : bi('Bảng điều khiển hệ thống EnglishUp', 'EnglishUp operations console')
        }
      >
        <div className="admin-head-actions">
          <button
            type="button"
            className="admin-refresh-btn"
            disabled={refreshing}
            onClick={() => void load()}
          >
            <span className={refreshing ? 'admin-spin' : undefined} aria-hidden="true">
              <SkillIcon skill="sync" size={16} />
            </span>
            {bi('Làm mới', 'Refresh')}
          </button>
        </div>
      </PageTitle>

      {error !== null && (
        <Notice error>
          {error === 403
            ? bi('Tài khoản này không còn quyền quản trị.', 'This account is no longer an admin.')
            : error === 400
              ? bi(
                  'Không thể thực hiện thao tác này lên chính tài khoản của bạn.',
                  'You cannot perform this action on your own account.',
                )
              : bi(
                  'Không tải hoặc cập nhật được dữ liệu quản trị. Hãy kiểm tra máy chủ rồi thử lại.',
                  'Could not complete the admin request. Check the server and try again.',
                )}
        </Notice>
      )}

      {feedback && (
        <div className="admin-toast" role="status">
          <SkillIcon skill="check" size={16} />
          <span>{feedback}</span>
          <button
            type="button"
            className="admin-toast-close"
            aria-label={bi('Đóng thông báo', 'Dismiss message')}
            onClick={() => setFeedback(null)}
          >
            <SkillIcon skill="close" size={14} />
          </button>
        </div>
      )}

      {overview && (
        <section
          className="admin-section-block"
          aria-label={bi('Số liệu hôm nay', 'System metrics')}
        >
          <div className="admin-zone-label">
            <span className="admin-zone-pill">01</span>
            <span>
              {bi('Trạng thái vận hành & Hoạt động trong ngày', 'Live presence & daily activity')}
            </span>
          </div>
          <div className="admin-overview-grid admin-metrics">
            <article className="admin-metric admin-metric-online admin-hero">
              <svg className="admin-hero-deco" aria-hidden="true" focusable="false">
                <defs>
                  <pattern
                    id="admin-hero-dots"
                    width="18"
                    height="18"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="2" cy="2" r="1.1" fill="currentColor" opacity="0.65" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#admin-hero-dots)" />
                <svg viewBox="0 0 360 120" preserveAspectRatio="none">
                  <path
                    d="M-12 94 C 74 26, 174 108, 266 44 C 310 14, 342 26, 372 18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeDasharray="6 6"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </svg>

              <div className="admin-hero-top">
                <div className="admin-metric-head">
                  <span className="admin-light" aria-hidden="true" />
                  <span className="admin-metric-label">{bi('Đang online', 'Online now')}</span>
                </div>
                <span className="admin-hero-window">
                  {bi(`${windowMinutes} phút gần đây`, `${windowMinutes}m window`)}
                </span>
              </div>

              <div className="admin-hero-main">
                <div className="admin-hero-count">
                  <strong className="admin-metric-value">{overview.online}</strong>
                  <span className="admin-metric-sub">
                    {bi(
                      `${overview.online}/${overview.users} tài khoản`,
                      `${overview.online}/${overview.users} accounts`,
                    )}
                  </span>
                  <span className="admin-hero-offline">
                    {bi(`${overview.offline} tài khoản ngoại tuyến`, `${overview.offline} offline`)}
                  </span>
                </div>
                <div className="admin-hero-ring" aria-hidden="true">
                  <svg width="84" height="84" viewBox="0 0 84 84">
                    <circle
                      cx="42"
                      cy="42"
                      r={ringRadius}
                      fill="none"
                      stroke="rgb(255 255 255 / 16%)"
                      strokeWidth="6.5"
                    />
                    {sharePct > 0 && (
                      <circle
                        cx="42"
                        cy="42"
                        r={ringRadius}
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="6.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        transform="rotate(-90 42 42)"
                      />
                    )}
                  </svg>
                  <span className="admin-hero-ring-pct admin-num">{sharePct}%</span>
                </div>
              </div>

              <div className="admin-metric-foot">
                <div className="admin-bar-labels">
                  <span>
                    {bi('Trực tuyến', 'Online')}:{' '}
                    <strong className="admin-num">{overview.online}</strong>
                  </span>
                  <span>
                    {bi('Ngoại tuyến', 'Offline')}:{' '}
                    <strong className="admin-num">{overview.offline}</strong>
                  </span>
                </div>
                <div
                  className="admin-bar"
                  role="img"
                  aria-label={bi(
                    `${overview.online} trên ${overview.users} tài khoản đang online`,
                    `${overview.online} of ${overview.users} accounts online`,
                  )}
                >
                  <span style={{ width: `${share}%` }} />
                </div>
                <div className="admin-hero-dock">
                  <div className="admin-hero-stat">
                    <span>{bi('Tổng tài khoản', 'Total accounts')}</span>
                    <strong className="admin-num">{overview.users}</strong>
                  </div>
                  <div className="admin-hero-stat">
                    <span>{bi('Tỉ lệ dùng hôm nay', 'Daily reach')}</span>
                    <strong className="admin-num">{activeSharePct}%</strong>
                  </div>
                </div>
              </div>
            </article>

            <div className="admin-right-stack">
              <div className="admin-kpis-grid">
                {kpis.map((kpi) => (
                  <article key={kpi.accent} className="admin-metric" data-accent={kpi.accent}>
                    <div className="admin-metric-head">
                      <span className="admin-metric-icon" aria-hidden="true">
                        <SkillIcon skill={kpi.icon} size={18} />
                      </span>
                      <span className="admin-metric-label">{kpi.label}</span>
                    </div>
                    <div className="admin-kpi-body">
                      <strong className="admin-metric-value">{kpi.value}</strong>
                      <p className="admin-kpi-note">{kpi.note}</p>
                    </div>
                  </article>
                ))}
              </div>

              <div
                className="admin-gov-bar"
                aria-label={bi('Quản trị & kho tri thức', 'Governance and knowledge')}
              >
                <button
                  type="button"
                  className={`admin-gov-card${roleFilter === 'admin' ? ' active' : ''}`}
                  onClick={() => setRoleFilter((r) => (r === 'admin' ? 'all' : 'admin'))}
                >
                  <div className="admin-gov-top">
                    <span className="admin-gov-icon" data-tone="blue" aria-hidden="true">
                      <SkillIcon skill="shield" size={16} />
                    </span>
                    <span className="admin-gov-title">{bi('Quản trị viên', 'Administrators')}</span>
                  </div>
                  <div className="admin-gov-foot">
                    <strong className="admin-num">{overview.admins}</strong>
                    <span>{bi(`${adminsPct}% hệ thống`, `${adminsPct}% share`)}</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`admin-gov-card${roleFilter === 'locked' ? ' active' : ''}`}
                  data-alert={overview.locked > 0 ? 'true' : undefined}
                  onClick={() => setRoleFilter((r) => (r === 'locked' ? 'all' : 'locked'))}
                >
                  <div className="admin-gov-top">
                    <span
                      className="admin-gov-icon"
                      data-tone={overview.locked > 0 ? 'danger' : 'muted'}
                      aria-hidden="true"
                    >
                      <SkillIcon skill="lock" size={16} />
                    </span>
                    <span className="admin-gov-title">{bi('Tài khoản khoá', 'Locked')}</span>
                  </div>
                  <div className="admin-gov-foot">
                    <strong className="admin-num">{overview.locked}</strong>
                    <span>
                      {overview.locked > 0
                        ? bi('Lọc để kiểm tra', 'Filter locked')
                        : bi('Không có vi phạm', 'All clear')}
                    </span>
                  </div>
                </button>

                <Link className="admin-gov-card admin-gov-link" to="/admin?tab=rag">
                  <div className="admin-gov-top">
                    <span className="admin-gov-icon" data-tone="teal" aria-hidden="true">
                      <SkillIcon skill="assistant" size={16} />
                    </span>
                    <span className="admin-gov-title">{bi('Kho RAG Tom', 'Tom RAG base')}</span>
                  </div>
                  <div className="admin-gov-foot">
                    <strong className="admin-num">{overview.knowledgeChunks}</strong>
                    <span className="admin-gov-cta">
                      {bi('Quản lý', 'Manage')}
                      <SkillIcon skill="arrow" size={13} />
                    </span>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="admin-users" aria-labelledby="users-title">
        <div className="admin-users-head">
          <div className="admin-users-title-wrap">
            <div className="admin-zone-label">
              <span className="admin-zone-pill">02</span>
              <span>{bi('Danh bạ & Phân quyền hệ thống', 'Account directory & permissions')}</span>
            </div>
            <h2 id="users-title" ref={usersHeading} tabIndex={-1}>
              {bi('Người dùng', 'Users')} ({users.length})
            </h2>
            <p className="admin-users-sub">
              {hasFilters
                ? bi(
                    `Đang hiển thị ${visibleUsers.length}/${users.length} tài khoản phù hợp`,
                    `Showing ${visibleUsers.length} of ${users.length} matching accounts`,
                  )
                : bi(
                    'Sắp xếp theo thời điểm truy cập gần nhất · Xác nhận 2 bước với mọi thao tác nhạy cảm',
                    'Sorted by most recent activity · Two-step confirmation for sensitive actions',
                  )}
            </p>
          </div>

          <label className="admin-search">
            <span className="sr-only">{bi('Tìm người dùng', 'Search users')}</span>
            <SkillIcon skill="search" size={16} />
            <input
              type="search"
              placeholder={bi('Tìm email hoặc tên', 'Search email or name')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        <div className="admin-filter-toolbar">
          <div className="admin-filter-group">
            <span className="admin-filter-caption">{bi('Hoạt động', 'Activity')}</span>
            <div
              className="admin-band-filters"
              role="group"
              aria-label={bi('Lọc trạng thái', 'Filter activity')}
            >
              <button
                type="button"
                data-band="all"
                data-empty={roleUsers.length === 0 ? 'true' : undefined}
                aria-pressed={bandFilter === 'all'}
                onClick={() => setBandFilter('all')}
              >
                <span className="admin-status-dot" aria-hidden="true" />
                <span>{bi('Tất cả', 'All')}</span>{' '}
                <span className="admin-filter-count">({roleUsers.length})</span>
              </button>
              {bands.map((band) => {
                const count = roleUsers.filter((u) => bandOf(u, now) === band.id).length;
                return (
                  <button
                    key={band.id}
                    type="button"
                    data-band={band.id}
                    data-empty={count === 0 ? 'true' : undefined}
                    aria-pressed={bandFilter === band.id}
                    onClick={() => setBandFilter(band.id)}
                  >
                    <span className="admin-status-dot" data-hidden="true" aria-hidden="true" />
                    <span>{band.name}</span> <span className="admin-filter-count">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="admin-filter-group">
            <span className="admin-filter-caption">{bi('Vai trò & khoá', 'Role & lock')}</span>
            <div
              className="admin-role-filters"
              role="group"
              aria-label={bi('Lọc theo vai trò', 'Filter role')}
            >
              {(
                [
                  { id: 'all', label: bi('Mọi vai trò', 'All roles'), count: users.length },
                  { id: 'admin', label: bi('Quản trị', 'Admins'), count: adminsCount },
                  { id: 'learner', label: bi('Học viên', 'Learners'), count: learnersCount },
                  { id: 'locked', label: bi('Bị khoá', 'Locked'), count: lockedCount },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-empty={opt.count === 0 ? 'true' : undefined}
                  aria-pressed={roleFilter === opt.id}
                  onClick={() => setRoleFilter(opt.id)}
                >
                  <span>{opt.label}</span> <span className="admin-filter-count">({opt.count})</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {visibleUsers.length > 0 && (
          <div className="admin-col-headers" aria-hidden="true">
            <span />
            <span>{bi('Tài khoản', 'Account')}</span>
            <span>{bi('Vai trò & hiển thị', 'Role & status')}</span>
            <span>{bi('Luyện tập & hoạt động', 'Progress & activity')}</span>
            <span className="admin-col-right">{bi('Thao tác', 'Actions')}</span>
          </div>
        )}

        {bands
          .filter((band) => bandFilter === 'all' || bandFilter === band.id)
          .map((band) => {
            const members = roleUsers.filter((u) => bandOf(u, now) === band.id);
            if (!members.length) return null;
            return (
              <section key={band.id} className={`admin-band ${band.id}`} aria-label={band.name}>
                <h3>
                  <span className="admin-status-dot" data-band={band.id} aria-hidden="true" />
                  {band.name} <span className="admin-band-count">{members.length}</span>
                </h3>
                <ol>
                  {members.map((u) => {
                    const self = u.email === email;
                    const displayName = u.displayName?.trim();
                    const avatarState = u.locked
                      ? 'locked'
                      : u.isAdmin
                        ? 'admin'
                        : u.online
                          ? 'online'
                          : 'offline';
                    const initial = (displayName || u.email).charAt(0).toUpperCase();
                    return (
                      <li key={u.id} className={self ? 'self' : undefined}>
                        <div
                          className="admin-user-avatar"
                          data-state={avatarState}
                          aria-hidden="true"
                        >
                          {initial}
                          <span className={u.online ? 'admin-light' : 'admin-light off'} />
                        </div>

                        <div className="admin-who">
                          <div className="admin-who-email">
                            <strong title={u.email}>{u.email}</strong>
                            {self && <span className="admin-self-chip">{bi('Bạn', 'You')}</span>}
                          </div>
                          {displayName && <small>{displayName}</small>}
                        </div>

                        <div className="admin-tags">
                          {u.isAdmin ? (
                            <em className="admin-tag">{bi('Quản trị', 'Admin')}</em>
                          ) : (
                            <em className="admin-tag learner">{bi('Học viên', 'Learner')}</em>
                          )}
                          {u.locked && (
                            <em className="admin-tag locked">{bi('Bị khoá', 'Locked')}</em>
                          )}
                          {u.showOnLeaderboard && (
                            <em className="admin-tag board">{bi('BXH', 'Board')}</em>
                          )}
                        </div>

                        <div className="admin-metrics-cell">
                          <p className="admin-facts">
                            <span className="admin-num">{u.points}</span> {bi('điểm', 'pts')} ·{' '}
                            <span className="admin-num">{u.attempts}</span>{' '}
                            {bi('lượt', 'practices')}
                          </p>
                          <p className="admin-seen">
                            {u.online ? (
                              <span className="admin-seen-pill">
                                {bi('Đang online', 'Online now')}
                              </span>
                            ) : (
                              lastSeen(u.lastSeenAt)
                            )}
                          </p>
                        </div>

                        <div className="admin-actions">
                          {u.showOnLeaderboard && (
                            <button
                              type="button"
                              disabled={busy === u.id}
                              onClick={() =>
                                void act(
                                  u,
                                  () => hideFromLeaderboard(u.id),
                                  bi(
                                    `Đã ẩn ${u.email} khỏi bảng xếp hạng.`,
                                    `Hid ${u.email} from leaderboard.`,
                                  ),
                                )
                              }
                            >
                              <SkillIcon skill="eyeOff" size={15} />
                              {bi('Ẩn khỏi BXH', 'Hide from board')}
                            </button>
                          )}

                          {!self &&
                            (u.isAdmin ? (
                              <button
                                type="button"
                                className="admin-role-revoke"
                                disabled={busy === u.id}
                                onClick={() =>
                                  void act(
                                    u,
                                    () => setAdminRole(u.id, false),
                                    bi(
                                      `Đã thu hồi quyền quản trị của ${u.email}.`,
                                      `Revoked admin role from ${u.email}.`,
                                    ),
                                  )
                                }
                              >
                                <SkillIcon skill="shield" size={15} />
                                {bi('Huỷ quản trị', 'Revoke admin')}
                              </button>
                            ) : confirmingAdmin === u.id ? (
                              <>
                                <button
                                  type="button"
                                  className="admin-role-confirm"
                                  disabled={busy === u.id}
                                  onClick={() =>
                                    void act(
                                      u,
                                      () => setAdminRole(u.id, true),
                                      bi(
                                        `Đã duyệt quyền quản trị cho ${u.email}.`,
                                        `Granted admin access to ${u.email}.`,
                                      ),
                                    )
                                  }
                                >
                                  <SkillIcon skill="check" size={15} />
                                  {bi('Xác nhận duyệt', 'Confirm admin')}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy === u.id}
                                  onClick={() => setConfirmingAdmin(null)}
                                >
                                  {bi('Huỷ', 'Cancel')}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="admin-role-grant"
                                disabled={busy === u.id}
                                onClick={() => {
                                  setConfirming(null);
                                  setConfirmingAdmin(u.id);
                                }}
                              >
                                <SkillIcon skill="shield" size={15} />
                                {bi('Duyệt quản trị', 'Grant admin')}
                              </button>
                            ))}

                          {!self &&
                            (u.locked ? (
                              <button
                                type="button"
                                className="admin-unlock"
                                disabled={busy === u.id}
                                onClick={() =>
                                  void act(
                                    u,
                                    () => setLocked(u.id, false),
                                    bi(`Đã mở khoá ${u.email}.`, `Unlocked ${u.email}.`),
                                  )
                                }
                              >
                                <SkillIcon skill="lock" size={15} />
                                {bi('Mở khoá', 'Unlock')}
                              </button>
                            ) : confirming === u.id ? (
                              <>
                                <button
                                  type="button"
                                  className="danger"
                                  disabled={busy === u.id}
                                  onClick={() =>
                                    void act(
                                      u,
                                      () => setLocked(u.id, true),
                                      bi(`Đã khoá tài khoản ${u.email}.`, `Locked ${u.email}.`),
                                    )
                                  }
                                >
                                  <SkillIcon skill="lock" size={15} />
                                  {bi('Xác nhận khoá', 'Confirm lock')}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy === u.id}
                                  onClick={() => setConfirming(null)}
                                >
                                  {bi('Huỷ', 'Cancel')}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="danger-outline"
                                disabled={busy === u.id}
                                onClick={() => {
                                  setConfirmingAdmin(null);
                                  setConfirming(u.id);
                                }}
                              >
                                <SkillIcon skill="lock" size={15} />
                                {bi('Khoá', 'Lock')}
                              </button>
                            ))}

                          {!self && (
                            <button
                              type="button"
                              className="admin-delete-btn"
                              disabled={busy === u.id}
                              aria-label={bi(`Xoá tài khoản ${u.email}`, `Delete ${u.email}`)}
                              onClick={() => {
                                setConfirming(null);
                                setConfirmingAdmin(null);
                                setDeletingUser(u);
                              }}
                            >
                              <SkillIcon skill="trash" size={15} />
                              {bi('Xoá', 'Delete')}
                            </button>
                          )}

                          {self && !u.showOnLeaderboard && (
                            <span className="admin-self-note">
                              {bi('Phiên quản trị hiện tại', 'Current admin session')}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}

        {overview && !visibleUsers.length && (
          <div className="admin-empty-state">
            <p className="muted">
              {bi('Không có người dùng phù hợp với bộ lọc.', 'No matching users.')}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setBandFilter('all');
                  setRoleFilter('all');
                }}
              >
                {bi('Xoá bộ lọc', 'Clear filters')}
              </button>
            )}
          </div>
        )}
      </section>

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

/** The admin frame: sticky header aligned to the main container, 3-tab navigation, and app actions. */
function AdminShell({ children }: { children: React.ReactNode }) {
  const bi = useBi();
  const leave = useSignOut();
  const { settings, update } = useApp();
  const email = useAuth((state) => state.email);
  const checkedFor = useAdmin((state) => state.checkedFor);
  const tabParam = useSearchParams()[0].get('tab');
  // Opening /admin directly (or after a reload) checks the role here; the learning shell is not mounted.
  useEffect(() => {
    if (email && checkedFor !== email) void refreshAdmin();
  }, [email, checkedFor]);
  return (
    <div className="admin-shell">
      <a className="skip" href="#main">
        Skip to content / Đến nội dung
      </a>
      <header className="admin-top">
        <div className="admin-top-inner">
          <Link className="admin-brand" to="/admin">
            <span className="brand-mark" aria-hidden="true">
              e<span>↗</span>
            </span>
            <span className="admin-brand-name">EnglishUp</span>
            <span className="admin-badge">{bi('Quản trị', 'Admin')}</span>
          </Link>
          <nav className="admin-nav" aria-label={bi('Khu quản trị', 'Admin areas')}>
            <NavLink
              to="/admin"
              end
              className={({ isActive }) => (isActive && !tabParam ? 'active' : '')}
            >
              <SkillIcon skill="dashboard" size={16} />
              {bi('Tổng quan', 'Overview')}
            </NavLink>
            <NavLink
              to="/admin?tab=content"
              className={() => (tabParam === 'content' ? 'active' : '')}
            >
              <SkillIcon skill="reading" size={16} />
              {bi('Học liệu', 'Content')}
            </NavLink>
            <NavLink to="/admin?tab=rag" className={() => (tabParam === 'rag' ? 'active' : '')}>
              <SkillIcon skill="assistant" size={16} />
              {bi('Quản lý RAG', 'RAG management')}
            </NavLink>
          </nav>
          <div className="admin-top-actions">
            <Link className="button admin-learn-link" to="/">
              <SkillIcon skill="home" size={15} />
              {bi('Vào góc học tập', 'Learning app')}
            </Link>
            <button
              type="button"
              className="admin-top-pill"
              aria-label={bi('Chuyển ngôn ngữ giao diện', 'Switch interface language')}
              onClick={() => void update({ language: settings.language === 'vi' ? 'en' : 'vi' })}
            >
              <SkillIcon skill="globe" size={15} />
              {settings.language.toUpperCase()}
            </button>
            <button
              type="button"
              className="admin-top-pill admin-icon-btn"
              aria-label={
                settings.theme === 'dark'
                  ? bi('Chuyển sang giao diện sáng', 'Switch to light theme')
                  : bi('Chuyển sang giao diện tối', 'Switch to dark theme')
              }
              onClick={() => void update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            >
              <SkillIcon skill={settings.theme === 'dark' ? 'sun' : 'moon'} size={15} />
            </button>
            {email && (
              <button type="button" onClick={() => void leave()}>
                <SkillIcon skill="logout" size={16} />
                {bi('Đăng xuất', 'Sign out')}
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="admin-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
