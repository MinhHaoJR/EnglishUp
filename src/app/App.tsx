import { lazy, Suspense, useEffect, useRef, useState, useTransition, type MouseEvent } from 'react';
import {
  NavLink,
  Outlet,
  createBrowserRouter,
  RouterProvider,
  useLocation,
  useNavigate,
  Link,
  Navigate,
} from 'react-router-dom';
import { gateTarget, needsLevelTest } from './gate';
import { useApp } from './store';
import { useContent } from '../services/content';
import { useBi, useT } from '../i18n';
const NAV_HIDDEN_KEY = 'englishup.navHidden';
function readNavHidden() {
  try {
    return localStorage.getItem(NAV_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}
const loadDashboard = () => import('../features/dashboard/Dashboard');
const loadLanguageWorkspace = () => import('../features/languages/LanguageWorkspace');
const loadSettings = () => import('../features/settings/Settings');
const loadVocabulary = () => import('../features/vocabulary/Vocabulary');
const loadReading = () => import('../features/reading/Reading');
const loadListening = () => import('../features/listening/Listening');
const loadSpeaking = () => import('../features/speaking/Speaking');
const loadWriting = () => import('../features/writing/Writing');
const loadAccount = () => import('../features/account/Account');
const loadSignIn = () => import('../features/account/SignIn');
const loadAchievements = () => import('../features/achievements/Achievements');
const loadGame = () => import('../features/game/Game');
const loadAssistant = () => import('../features/assistant/Assistant');
const loadGrammar = () => import('../features/grammar/Grammar');
const loadAdminPage = () => import('../features/admin/Admin');
const loadRoadmap = () => import('../features/roadmap/Roadmap');
const loadVstep = () => import('../features/vstep/MockTest');
const loadOnboarding = () => import('../features/onboarding/Onboarding');
const loadWelcome = () => import('../features/welcome/Welcome');
const loadChatWidget = () => import('../features/assistant/ChatWidget');

const routeLoaders: Record<string, () => Promise<unknown>> = {
  '/': loadDashboard,
  '/roadmap': loadRoadmap,
  '/vstep': loadVstep,
  '/vocabulary': loadVocabulary,
  '/listening': loadListening,
  '/speaking': loadSpeaking,
  '/reading': loadReading,
  '/writing': loadWriting,
  '/grammar': loadGrammar,
  '/assistant': loadAssistant,
  '/game': loadGame,
  '/achievements': loadAchievements,
  '/settings': loadSettings,
  '/account': loadAccount,
  '/login': loadSignIn,
  '/admin': loadAdminPage,
  '/onboarding': loadOnboarding,
  '/placement': loadOnboarding,
  '/welcome': loadWelcome,
};
const MAIN_PRELOAD_ROUTES = [
  '/roadmap',
  '/vstep',
  '/vocabulary',
  '/listening',
  '/speaking',
  '/reading',
  '/writing',
  '/grammar',
  '/assistant',
  '/achievements',
  '/game',
  '/settings',
  '/account',
  '/',
] as const;
const preloadedRoutes = new Set<string>();
let preloadedChatWidget = false;

type NetworkInfo = {
  saveData?: boolean;
  effectiveType?: string;
};

export function shouldPreloadRoutes() {
  if (typeof navigator === 'undefined') return true;
  const connection = (navigator as Navigator & { connection?: NetworkInfo }).connection;
  if (!connection) return true;
  return (
    !connection.saveData &&
    connection.effectiveType !== 'slow-2g' &&
    connection.effectiveType !== '2g'
  );
}

export function preloadRoute(path: string): Promise<unknown> | undefined {
  const clean = path.split(/[?#]/)[0] || '/';
  const loader = routeLoaders[clean];
  if (!loader || preloadedRoutes.has(clean)) return undefined;
  preloadedRoutes.add(clean);
  try {
    return loader().catch(() => {
      preloadedRoutes.delete(clean);
    });
  } catch {
    preloadedRoutes.delete(clean);
    return undefined;
  }
}

const Dashboard = lazy(loadDashboard);
import LanguagePicker from '../features/languages/LanguagePicker';
import SkillIcon, { isIconName } from '../components/SkillIcon';
const LanguageWorkspace = lazy(loadLanguageWorkspace);
import { skillSchema } from '../data/schema';
const Settings = lazy(loadSettings);
const Vocabulary = lazy(loadVocabulary);
const Reading = lazy(loadReading);
const Listening = lazy(loadListening);
const Speaking = lazy(loadSpeaking);
const Writing = lazy(loadWriting);
const Account = lazy(loadAccount);
const SignIn = lazy(loadSignIn);
const Achievements = lazy(loadAchievements);
const Game = lazy(loadGame);
const Assistant = lazy(loadAssistant);
const Grammar = lazy(loadGrammar);
const AdminPage = lazy(loadAdminPage);
const Roadmap = lazy(loadRoadmap);
const MockTest = lazy(loadVstep);
const Onboarding = lazy(loadOnboarding);
const Welcome = lazy(loadWelcome);
const ChatWidget = lazy(loadChatWidget);
import { OfflineSign } from '../components/OfflineSign';
import { TopbarStreak } from './TopbarStreak';
import { restoreSession, useAuth } from '../services/auth';
import { startAutoSync, syncNow, useSync } from '../services/sync';
import { startPresence, useAdmin } from '../services/admin';
import { GUEST_LOCKED } from '../services/progress';
export const APP_NAME = 'EnglishUp';
const GUEST_LOCKED_SKILLS = GUEST_LOCKED;

function GuestSkillGate({ pathname }: { pathname: string }) {
  const bi = useBi();
  return (
    <section className="panel guest-lock-panel" aria-labelledby="guest-lock-title">
      <span className="line-tile" data-skill="grammar" aria-hidden="true">
        <SkillIcon skill="lock" size={24} />
      </span>
      <div>
        <h1 id="guest-lock-title">
          {bi('Đăng nhập để mở khoá kỹ năng này', 'Sign in to unlock this skill')}
        </h1>
        <p className="muted">
          {bi(
            'Đăng nhập miễn phí để mở khoá toàn bộ 6 kỹ năng và trợ giảng AI Tom.',
            'Sign in free to unlock all 6 skills and AI Tutor Tom.',
          )}
        </p>
        <div className="guest-lock-actions">
          <Link className="button primary" to={`/login?next=${encodeURIComponent(pathname)}`}>
            <SkillIcon skill="user" size={16} />
            {bi('Đăng nhập / Đăng ký', 'Sign in / Register')}
          </Link>
          <Link className="button" to="/vocabulary">
            <SkillIcon skill="vocabulary" size={16} />
            {bi('Học Từ vựng (Miễn phí)', 'Study Vocabulary (Free)')}
          </Link>
        </div>
      </div>
    </section>
  );
}
/** Home, then the six skill lines, then the services, grouped clearly for quick navigation. */
const navGroups = [
  {
    id: 'study',
    label: ['Học tập', 'Study'] as const,
    items: [
      ['/', 'dashboard'],
      ['/roadmap', 'roadmap'],
      ['/vstep', 'vstep'],
    ] as const,
  },
  {
    id: 'skills',
    label: ['6 Kỹ năng', 'Skills'] as const,
    items: [
      ['/vocabulary', 'vocabulary'],
      ['/listening', 'listening'],
      ['/speaking', 'speaking'],
      ['/reading', 'reading'],
      ['/writing', 'writing'],
      ['/grammar', 'grammar'],
    ] as const,
  },
  {
    id: 'explore',
    label: ['Công cụ & Tiến độ', 'Explore'] as const,
    items: [
      ['/assistant', 'assistant'],
      ['/game', 'game'],
      ['/achievements', 'achievements'],
      ['/welcome', 'about'],
      ['/settings', 'settings'],
    ] as const,
  },
] as const;

export function Layout() {
  const t = useT();
  const bi = useBi();
  const { settings, load, update, ready, error } = useApp();
  const lessons = useContent((state) => state.status);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [isPending, startTransition] = useTransition();
  const mountedRef = useRef(false);
  // Sentence patterns are English-only, so they never open the Japanese/Chinese workspace.
  const selectedSkill = skillSchema.exclude(['grammar']).safeParse(pathname.split('/')[1]);
  const email = useAuth((state) => state.email);
  const isAdmin = useAdmin((state) => state.isAdmin);
  const [menuOpen, setMenuOpen] = useState(false);
  const handleNavClick =
    (to: string, closeMenu = false) =>
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (closeMenu) setMenuOpen(false);
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.shiftKey
      ) {
        return;
      }
      e.preventDefault();
      preloadRoute(to);
      startTransition(() => {
        navigate(to);
      });
    };
  const warmHandlers = (to: string) => ({
    onMouseEnter: () => {
      if (shouldPreloadRoutes()) void preloadRoute(to);
    },
    onFocus: () => {
      if (shouldPreloadRoutes()) void preloadRoute(to);
    },
    onTouchStart: () => {
      if (shouldPreloadRoutes()) void preloadRoute(to);
    },
  });
  // Wide screens can fold the sidebar away for full-width study; the choice is remembered on this device.
  const [navHidden, setNavHidden] = useState(readNavHidden);
  const toggleNav = () =>
    setNavHidden((hidden) => {
      try {
        localStorage.setItem(NAV_HIDDEN_KEY, hidden ? '0' : '1');
      } catch {
        // Storage may be blocked; the toggle still works for this visit.
      }
      return !hidden;
    });
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);
  useEffect(() => {
    void (async () => {
      await restoreSession();
      if (useAuth.getState().email) await syncNow();
    })();
    const stopAutoSync = startAutoSync();
    const stopPresence = startPresence();
    // A sync may bring newer settings from another device.
    const stopReload = useSync.subscribe((state, previous) => {
      if (state.lastSynced !== previous.lastSynced) void useApp.getState().load();
    });
    return () => {
      stopAutoSync();
      stopPresence();
      stopReload();
    };
  }, []);
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    document.getElementById('main')?.focus();
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    const env = (import.meta as unknown as { env?: { VITEST?: unknown } }).env;
    if (!ready || env?.VITEST) return;
    if (!shouldPreloadRoutes()) return;
    if (pathname === '/welcome' || pathname === '/login' || pathname === '/admin') return;
    if (gateTarget(settings, pathname, email) || needsLevelTest(settings, email)) return;
    let cancelled = false;
    const candidates = email
      ? MAIN_PRELOAD_ROUTES
      : MAIN_PRELOAD_ROUTES.filter((route) => !GUEST_LOCKED_SKILLS.has(route.slice(1)));
    const tasks: (() => Promise<unknown>)[] = candidates
      .filter((route) => route !== pathname && !preloadedRoutes.has(route))
      .map((route) => () => preloadRoute(route) ?? Promise.resolve());
    if (email && !preloadedChatWidget) {
      tasks.push(() => {
        preloadedChatWidget = true;
        return loadChatWidget().catch(() => {
          preloadedChatWidget = false;
        });
      });
    }
    if (tasks.length === 0) return;
    const idleApi = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const hasIdle = typeof idleApi.requestIdleCallback === 'function';
    let timerId: number | undefined;
    let idleId: number | undefined;
    const scheduleNext = (delay = 0) => {
      if (cancelled || tasks.length === 0) return;
      const run = () => {
        if (cancelled || tasks.length === 0 || !shouldPreloadRoutes()) return;
        const next = tasks.shift()!;
        void next()
          .catch(() => undefined)
          .finally(() => {
            if (!cancelled && tasks.length > 0) scheduleNext(0);
          });
      };
      if (idleApi.requestIdleCallback && delay === 0) {
        idleId = idleApi.requestIdleCallback(run, { timeout: 2000 });
      } else {
        timerId = window.setTimeout(run, delay);
      }
    };
    scheduleNext(hasIdle ? 0 : 150);
    return () => {
      cancelled = true;
      if (idleId !== undefined && typeof idleApi.cancelIdleCallback === 'function') {
        idleApi.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) clearTimeout(timerId);
    };
  }, [ready, pathname, email, settings]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings]);
  // The admin area is a separate page with its own header and no learning shell.
  if (pathname === '/admin')
    return ready ? (
      <Suspense fallback={<p role="status">{t('loading')}</p>}>
        <Outlet />
      </Suspense>
    ) : (
      <p>{t('loading')}</p>
    );
  // The landing page and sign-in page use full-screen layouts outside the learning sidebar.
  if (pathname === '/welcome')
    return (
      <main id="main" className="welcome-main" tabIndex={-1}>
        <Suspense fallback={<p role="status">{t('loading')}</p>}>
          <Outlet />
        </Suspense>
      </main>
    );
  // The sign-in page is a full-screen entrance without the sidebar, tutor bubble or top bar.
  if (pathname === '/login')
    return (
      <main id="main" className="signin-main" tabIndex={-1}>
        {ready ? (
          <Suspense fallback={<p role="status">{t('loading')}</p>}>
            <Outlet />
          </Suspense>
        ) : (
          <p>{t('loading')}</p>
        )}
      </main>
    );
  const body = !ready ? (
    <p>{t('loading')}</p>
  ) : error ? (
    <p role="alert">{error}</p>
  ) : lessons === 'missing' ? (
    <div className="notice error" role="alert">
      <p>
        {settings.language === 'vi'
          ? 'Chưa tải được bài học. Lần đầu mở app cần có mạng; sau đó bạn học offline được.'
          : 'The lessons could not be loaded. The first visit needs the network; after that you can practise offline.'}
      </p>
      <button type="button" onClick={() => location.reload()}>
        {settings.language === 'vi' ? 'Thử lại' : 'Try again'}
      </button>
    </div>
  ) : !email && GUEST_LOCKED_SKILLS.has(pathname.split('/')[1] || '') ? (
    <GuestSkillGate pathname={pathname} />
  ) : (
    <Suspense fallback={<p role="status">{t('loading')}</p>}>
      {settings.learningLanguage !== 'en' && (pathname === '/' || selectedSkill.success) ? (
        <LanguageWorkspace
          key={`${settings.learningLanguage}-${pathname}`}
          skill={selectedSkill.success ? selectedSkill.data : undefined}
        />
      ) : (
        <Outlet key={settings.learningLanguage} />
      )}
    </Suspense>
  );
  // Until the learner finishes onboarding & level assessment, unplaced routes open the landing page.
  const gate = ready ? gateTarget(settings, pathname, email) : null;
  if (gate) return <Navigate to={gate} replace />;
  if (ready && needsLevelTest(settings, email))
    return (
      <div className="workspace gate" data-skill="placement">
        <header className="gate-head">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true">
              e<span>↗</span>
            </span>
            {APP_NAME}
          </span>
          <div className="gate-actions">
            <Link className="button" to="/welcome">
              {bi('Trang chủ', 'Home')}
            </Link>
            {email ? (
              <span className="topbar-chip" title={email}>
                <SkillIcon skill="user" size={14} />
                {email}
              </span>
            ) : (
              <Link className="button" to="/login?next=/">
                {settings.language === 'vi'
                  ? 'Đã có tài khoản? Đăng nhập'
                  : 'Have an account? Sign in'}
              </Link>
            )}
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {body}
        </main>
      </div>
    );
  const routeSegment = pathname.split('/')[1] || 'dashboard';
  const crumbIcon =
    routeSegment === 'account'
      ? 'user'
      : isIconName(routeSegment)
        ? routeSegment
        : routeSegment === 'onboarding'
          ? 'roadmap'
          : 'dashboard';
  const crumbLabel =
    routeSegment === 'account'
      ? bi('Tài khoản', 'Account')
      : routeSegment === 'onboarding'
        ? bi('Thiết lập lộ trình', 'Onboarding')
        : routeSegment === 'dashboard'
          ? t('dashboard')
          : routeSegment in
              {
                roadmap: 1,
                vstep: 1,
                vocabulary: 1,
                listening: 1,
                speaking: 1,
                reading: 1,
                writing: 1,
                grammar: 1,
                assistant: 1,
                game: 1,
                achievements: 1,
                settings: 1,
              }
            ? t(routeSegment as Parameters<typeof t>[0])
            : APP_NAME;

  return (
    <>
      <a className="skip" href="#main">
        Skip to content / Đến nội dung
      </a>
      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label={bi('Đóng menu', 'Close navigation')}
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        id="app-sidebar"
        className={`sidebar${menuOpen ? ' open' : ''}${navHidden ? ' folded' : ''}`}
      >
        <div className="sidebar-top">
          <NavLink
            className="brand sidebar-brand"
            to="/"
            title={navHidden ? APP_NAME : undefined}
            {...warmHandlers('/')}
            onClick={handleNavClick('/', true)}
          >
            <span className="brand-mark" aria-hidden="true">
              e<span>↗</span>
            </span>
            <span className="brand-name">{APP_NAME}</span>
          </NavLink>
          <button
            type="button"
            className="sidebar-close"
            aria-label={bi('Đóng menu', 'Close navigation')}
            onClick={() => setMenuOpen(false)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12 M18 6L6 18" />
            </svg>
          </button>
        </div>
        {ready && <LanguagePicker />}
        <nav aria-label={t('practice')}>
          {navGroups.map((group) => (
            <div className="nav-group" key={group.id}>
              <span className="nav-group-label">{bi(group.label[0], group.label[1])}</span>
              {group.items.map(([path, label]) => {
                const locked = !email && GUEST_LOCKED_SKILLS.has(label);
                return (
                  <NavLink
                    key={path}
                    to={path}
                    end={path === '/'}
                    data-skill={label}
                    title={navHidden ? t(label) : undefined}
                    {...warmHandlers(path)}
                    onClick={handleNavClick(path, true)}
                  >
                    <span className="nav-tile" aria-hidden="true">
                      <SkillIcon skill={label === 'about' ? 'info' : label} />
                    </span>
                    <span className="nav-label">{t(label)}</span>
                    {locked && (
                      <span className="nav-lock" aria-hidden="true">
                        <SkillIcon skill="lock" size={13} />
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
          {isAdmin && (
            <div className="nav-group">
              <span className="nav-group-label">{bi('Hệ thống', 'System')}</span>
              <NavLink
                to="/admin"
                data-skill="admin"
                title={navHidden ? t('admin') : undefined}
                {...warmHandlers('/admin')}
                onClick={handleNavClick('/admin', true)}
              >
                <span className="nav-tile" aria-hidden="true">
                  <SkillIcon skill="admin" />
                </span>
                <span className="nav-label">{t('admin')}</span>
              </NavLink>
            </div>
          )}
        </nav>
        <div className="sidebar-foot">
          <Link
            className="sidebar-account"
            to={email ? '/account' : `/login?next=${pathname}`}
            title={navHidden ? (email ?? bi('Đăng nhập', 'Sign in')) : undefined}
            {...warmHandlers(email ? '/account' : '/login')}
            onClick={handleNavClick(email ? '/account' : `/login?next=${pathname}`, true)}
          >
            <span className="sidebar-account-avatar" aria-hidden="true">
              {email ? email[0].toUpperCase() : <SkillIcon skill="user" size={16} />}
            </span>
            <span className="sidebar-account-text">
              <strong>{email ?? bi('Đăng nhập', 'Sign in')}</strong>
              <small>
                {email
                  ? bi('Hồ sơ & đồng bộ', 'Profile & sync')
                  : bi('Đồng bộ & hỏi Tom', 'Sync & ask Tom')}
              </small>
            </span>
            <SkillIcon skill="chevron" size={16} />
          </Link>
        </div>
      </aside>
      <div className={navHidden ? 'workspace nav-folded' : 'workspace'} data-skill={routeSegment}>
        {isPending && <div className="route-progress" aria-hidden="true" />}
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-fold"
              aria-expanded={!navHidden}
              aria-controls="app-sidebar"
              aria-label={
                navHidden
                  ? bi('Hiện thanh bên', 'Show sidebar')
                  : bi('Ẩn thanh bên', 'Hide sidebar')
              }
              title={
                navHidden
                  ? bi('Hiện thanh bên', 'Show sidebar')
                  : bi('Ẩn thanh bên', 'Hide sidebar')
              }
              onClick={toggleNav}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <path d="M9 4v16" />
                <path d={navHidden ? 'M13 10l2 2-2 2' : 'M16 10l-2 2 2 2'} />
              </svg>
            </button>
            <button
              type="button"
              className="topbar-menu"
              aria-expanded={menuOpen}
              aria-controls="app-sidebar"
              aria-label={bi('Mở menu điều hướng', 'Open navigation menu')}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h16 M4 12h16 M4 17h16" />
              </svg>
            </button>
            <NavLink
              className="topbar-brand"
              to="/"
              {...warmHandlers('/')}
              onClick={handleNavClick('/')}
            >
              <span className="brand-mark" aria-hidden="true">
                e<span>↗</span>
              </span>
              <span>{APP_NAME}</span>
            </NavLink>
            <span className="topbar-crumb">
              <span className="topbar-crumb-icon" aria-hidden="true">
                <SkillIcon skill={crumbIcon} size={15} />
              </span>
              <span>{crumbLabel}</span>
            </span>
          </div>
          <div className="topbar-right">
            <OfflineSign />
            {ready && (
              <>
                <TopbarStreak />
                <button
                  type="button"
                  className="topbar-chip"
                  aria-label={bi('Chuyển ngôn ngữ giao diện', 'Switch interface language')}
                  title={bi('Chuyển ngôn ngữ giao diện', 'Switch interface language')}
                  onClick={() =>
                    void update({ language: settings.language === 'vi' ? 'en' : 'vi' })
                  }
                >
                  <SkillIcon skill="globe" size={15} />
                  <span>{settings.language.toUpperCase()}</span>
                </button>
                <button
                  type="button"
                  className="topbar-icon"
                  aria-label={
                    settings.theme === 'dark'
                      ? bi('Chuyển sang giao diện sáng', 'Switch to light theme')
                      : bi('Chuyển sang giao diện tối', 'Switch to dark theme')
                  }
                  title={settings.theme === 'dark' ? t('light') : t('dark')}
                  onClick={() =>
                    void update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                  }
                >
                  <SkillIcon skill={settings.theme === 'dark' ? 'sun' : 'moon'} size={17} />
                </button>
              </>
            )}
            <Link
              className="avatar"
              to={email ? '/account' : `/login?next=${pathname}`}
              {...warmHandlers(email ? '/account' : '/login')}
              onClick={handleNavClick(email ? '/account' : `/login?next=${pathname}`)}
              aria-label={
                email ??
                (settings.language === 'vi'
                  ? 'Đăng nhập hoặc đăng ký'
                  : 'Sign in or create account')
              }
              title={email ?? undefined}
            >
              {email ? email[0].toUpperCase() : 'U'}
            </Link>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {body}
        </main>
      </div>
      {ready && email && (
        <Suspense fallback={null}>
          <ChatWidget />
        </Suspense>
      )}
    </>
  );
}
const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'vocabulary', element: <Vocabulary /> },
      { path: 'reading', element: <Reading /> },
      { path: 'listening', element: <Listening /> },
      { path: 'speaking', element: <Speaking /> },
      { path: 'writing', element: <Writing /> },
      { path: 'grammar', element: <Grammar /> },
      { path: 'settings', element: <Settings /> },
      { path: 'account', element: <Account /> },
      { path: 'login', element: <SignIn /> },
      { path: 'assistant', element: <Assistant /> },
      { path: 'game', element: <Game /> },
      { path: 'roadmap', element: <Roadmap /> },
      { path: 'vstep', element: <MockTest /> },
      { path: 'mock-test', element: <Navigate to="/vstep" replace /> },
      { path: 'onboarding', element: <Onboarding /> },
      { path: 'placement', element: <Onboarding /> },
      { path: 'achievements', element: <Achievements /> },
      { path: 'welcome', element: <Welcome /> },
      { path: 'admin', element: <AdminPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
function NotFound() {
  const t = useT();
  return (
    <section className="panel">
      <h1>404</h1>
      <p>Trang không tồn tại / Page not found</p>
      <Link className="button" to="/">
        {t('dashboard')}
      </Link>
    </section>
  );
}
export default function App() {
  return <RouterProvider router={router} />;
}
