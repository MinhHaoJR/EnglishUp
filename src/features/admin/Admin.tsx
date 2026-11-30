import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, useSearchParams } from 'react-router-dom';
import ContentManager from './ContentManager';
import RagManager from './RagManager';
import { useBi } from '../../i18n';
import { Notice, PageTitle } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { useApp } from '../../app/store';
import { ApiError, logout, useAuth } from '../../services/auth';
import { clearOwnedSettingsOnSignOut } from '../../services/storage';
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
  type Overview,
} from '../../services/admin';

const REFRESH_MS = 30_000;
type Band = 'online' | 'today' | 'week' | 'older' | 'never';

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
  const [error, setError] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [confirmingAdmin, setConfirmingAdmin] = useState<string | null>(null);

  async function load(term = search) {
    try {
      const [o, u] = await Promise.all([fetchOverview(), fetchUsers(term)]);
      setOverview(o);
      setUsers(u);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.status : 0);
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

  async function act(user: AdminUser, action: () => Promise<void>) {
    setBusy(user.id);
    setConfirming(null);
    setConfirmingAdmin(null);
    try {
      await action();
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.status : 0);
    } finally {
      setBusy(null);
    }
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
  const bands: { id: Band; name: string }[] = [
    { id: 'online', name: bi('Online', 'Online') },
    { id: 'today', name: bi('Hôm nay', 'Today') },
    { id: 'week', name: bi('7 ngày', '7 days') },
    { id: 'older', name: bi('Lâu hơn', 'Older') },
    { id: 'never', name: bi('Chưa mở app', 'Never seen') },
  ];
  const share = overview && overview.users ? (overview.online / overview.users) * 100 : 0;
  const sharePct = Math.round(share);
  const ringRadius = 31;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(0, Math.min(100, sharePct)) / 100);
  const kpis = overview
    ? ([
        {
          accent: 'today',
          label: bi('Mở app hôm nay', 'Opened today'),
          value: overview.activeToday,
          icon: 'user',
        },
        {
          accent: 'attempts',
          label: bi('Lượt luyện tập', 'Practices'),
          value: overview.attemptsToday,
          icon: 'check',
        },
        {
          accent: 'tom',
          label: bi('Câu hỏi cho Tom', 'Questions for Tom'),
          value: overview.questionsToday,
          icon: 'assistant',
        },
        {
          accent: 'races',
          label: bi('Ván đua 60 giây', '60s races'),
          value: overview.gamesToday,
          icon: 'game',
        },
      ] as const)
    : [];

  return (
    <AdminShell>
      <PageTitle title={bi('Tổng quan', 'Overview')}>
        <button type="button" className="admin-refresh-btn" onClick={() => void load()}>
          <SkillIcon skill="sync" size={16} />
          {bi('Làm mới', 'Refresh')}
        </button>
      </PageTitle>
      {error !== null && (
        <Notice error>
          {error === 403
            ? bi('Tài khoản này không còn quyền quản trị.', 'This account is no longer an admin.')
            : bi(
                'Không tải được dữ liệu quản trị. Hãy kiểm tra máy chủ rồi thử lại.',
                'Could not load admin data. Check the server and try again.',
              )}
        </Notice>
      )}
      {overview && (
        <section
          className="admin-overview-grid admin-metrics"
          aria-label={bi('Số liệu hôm nay', 'System metrics')}
        >
          <article className="admin-metric admin-metric-online admin-hero">
            <svg className="admin-hero-deco" aria-hidden="true" focusable="false">
              <defs>
                <pattern id="admin-hero-dots" width="18" height="18" patternUnits="userSpaceOnUse">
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
            <div className="admin-metric-head">
              <span className="admin-light" aria-hidden="true" />
              <span className="admin-metric-label">{bi('Đang online', 'Online now')}</span>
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
              </div>
              <div className="admin-hero-ring" aria-hidden="true">
                <svg width="76" height="76" viewBox="0 0 76 76">
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="rgb(255 255 255 / 16%)"
                    strokeWidth="6"
                  />
                  {sharePct > 0 && (
                    <circle
                      cx="38"
                      cy="38"
                      r={ringRadius}
                      fill="none"
                      stroke="#fde047"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      transform="rotate(-90 38 38)"
                    />
                  )}
                </svg>
                <span className="admin-hero-ring-pct admin-num">{sharePct}%</span>
              </div>
            </div>
            <div className="admin-metric-foot">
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
              <div className="admin-hero-chips">
                <span className="admin-hero-chip">
                  <span className="admin-num">{overview.admins}</span>{' '}
                  {bi('quản trị', overview.admins === 1 ? 'admin' : 'admins')}
                </span>
                <span className="admin-hero-chip">
                  <span className="admin-num">{overview.locked}</span> {bi('bị khoá', 'locked')}
                </span>
                <span className="admin-hero-chip">
                  <span className="admin-num">{overview.knowledgeChunks}</span>{' '}
                  {bi('đoạn RAG', overview.knowledgeChunks === 1 ? 'RAG chunk' : 'RAG chunks')}
                </span>
              </div>
            </div>
          </article>
          <div className="admin-kpis-grid">
            {kpis.map((kpi) => (
              <article key={kpi.accent} className="admin-metric" data-accent={kpi.accent}>
                <div className="admin-metric-head">
                  <span className="admin-metric-icon" aria-hidden="true">
                    <SkillIcon skill={kpi.icon} size={18} />
                  </span>
                  <span className="admin-metric-label">{kpi.label}</span>
                </div>
                <strong className="admin-metric-value">{kpi.value}</strong>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="admin-users" aria-labelledby="users-title">
        <div className="admin-users-head">
          <h2 id="users-title">
            {bi('Người dùng', 'Users')} ({users.length})
          </h2>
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
        <div
          className="admin-band-filters"
          role="group"
          aria-label={bi('Lọc trạng thái', 'Filter activity')}
        >
          <button
            type="button"
            data-band="all"
            data-empty={users.length === 0 ? 'true' : undefined}
            aria-pressed={bandFilter === 'all'}
            onClick={() => setBandFilter('all')}
          >
            <span className="admin-status-dot" aria-hidden="true" />
            <span>{bi('Tất cả', 'All')}</span>{' '}
            <span className="admin-filter-count">({users.length})</span>
          </button>
          {bands.map((band) => {
            const count = users.filter((u) => bandOf(u, now) === band.id).length;
            return (
              <button
                key={band.id}
                type="button"
                data-band={band.id}
                data-empty={count === 0 ? 'true' : undefined}
                aria-pressed={bandFilter === band.id}
                onClick={() => setBandFilter(band.id)}
              >
                <span className="admin-status-dot" aria-hidden="true" />
                <span>{band.name}</span> <span className="admin-filter-count">({count})</span>
              </button>
            );
          })}
        </div>
        {bands
          .filter((band) => bandFilter === 'all' || bandFilter === band.id)
          .map((band) => {
            const members = users.filter((u) => bandOf(u, now) === band.id);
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
                          <strong>{u.email}</strong>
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
                        <p className="admin-facts">
                          <span className="admin-num">{u.points}</span> {bi('điểm', 'pts')} ·{' '}
                          <span className="admin-num">{u.attempts}</span> {bi('lượt', 'practices')}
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
                        <div className="admin-actions">
                          {u.showOnLeaderboard && (
                            <button
                              type="button"
                              disabled={busy === u.id}
                              onClick={() => void act(u, () => hideFromLeaderboard(u.id))}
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
                                onClick={() => void act(u, () => setAdminRole(u.id, false))}
                              >
                                <SkillIcon skill="shield" size={15} />
                                {bi('Huỷ quản trị', 'Revoke admin')}
                              </button>
                            ) : confirmingAdmin === u.id ? (
                              <button
                                type="button"
                                className="admin-role-confirm"
                                disabled={busy === u.id}
                                onClick={() => void act(u, () => setAdminRole(u.id, true))}
                              >
                                <SkillIcon skill="check" size={15} />
                                {bi('Xác nhận duyệt', 'Confirm admin')}
                              </button>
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
                                onClick={() => void act(u, () => setLocked(u.id, false))}
                              >
                                <SkillIcon skill="lock" size={15} />
                                {bi('Mở khoá', 'Unlock')}
                              </button>
                            ) : confirming === u.id ? (
                              <button
                                type="button"
                                className="danger"
                                disabled={busy === u.id}
                                onClick={() => void act(u, () => setLocked(u.id, true))}
                              >
                                <SkillIcon skill="lock" size={15} />
                                {bi('Xác nhận khoá', 'Confirm lock')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="danger-outline"
                                onClick={() => {
                                  setConfirmingAdmin(null);
                                  setConfirming(u.id);
                                }}
                              >
                                <SkillIcon skill="lock" size={15} />
                                {bi('Khoá', 'Lock')}
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        {overview && !users.length && (
          <p className="muted">{bi('Không có người dùng phù hợp.', 'No matching users.')}</p>
        )}
      </section>
    </AdminShell>
  );
}

/** The admin frame: sticky header aligned to the main container, 3-tab navigation, and app actions. */
function AdminShell({ children }: { children: React.ReactNode }) {
  const bi = useBi();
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
              <button
                type="button"
                onClick={() => {
                  logout();
                  void clearOwnedSettingsOnSignOut().then((guest) => {
                    if (guest) useApp.setState({ settings: guest });
                  });
                }}
              >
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
