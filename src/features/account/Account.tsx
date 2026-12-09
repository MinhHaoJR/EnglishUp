import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useBi, useT } from '../../i18n';
import { Notice, useLive } from '../../components/shared';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { useApp } from '../../app/store';
import { AuthError, changePassword, useAuth } from '../../services/auth';
import { syncNow, useSync } from '../../services/sync';
import { db } from '../../services/storage';
import { useSignOut } from './useSignOut';
import { dayKey } from '../../services/srs';
import { getProgress, skills } from '../../services/progress';
import {
  fetchAchievements,
  fetchLeaderboard,
  fetchProfile,
  saveProfile,
  type Achievement,
  type Profile,
} from '../../services/community';
import { badgeText } from '../achievements/Achievements';
import { SakuraPetals } from '../dashboard/PathArt';
import { PasswordRules, passwordRules } from './SignIn';
import '../../styles/account.css';

/*
Brief: the user's reference is a classic account-settings page (profile card and section menu on the
left, the chosen section's form on the right). That convention is played straight, dressed in the
app's wayfinding world: a sign-blue cover on the card, a yellow monogram, menu rows like the sidebar
directory (tile, label, chevron; the current one tinted with the yellow dot). Only sections the
product really has: profile, points and sync, journey, password, privacy, sign out.
*/

type Tab = 'profile' | 'points' | 'journey' | 'password' | 'privacy';
type Day = { time: number; skills: Set<string>; count: number; seconds: number; badges: string[] };

const initial = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

export default function Account() {
  const bi = useBi();
  const leave = useSignOut();
  const email = useAuth((state) => state.email);
  const [params] = useSearchParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const { points } = useSync();
  const { value: attempts = [] } = useLive(() => db.attempts.toArray());
  const placementLevel = useApp((state) => state.settings.placement?.level);

  useEffect(() => {
    if (!email) return;
    let current = true;
    fetchProfile()
      .then((loaded) => current && setProfile(loaded))
      .catch(() => current && setProfileError(true));
    return () => {
      current = false;
    };
  }, [email]);

  // Signed-out learners sign in on the full-screen entrance and come back here.
  if (!email) return <Navigate to="/login?next=/account" replace />;

  const { streak } = getProgress(attempts);

  // Each section wears its own jewel tone in the sidebar menu.
  const sections: { id: Tab; icon: IconName; menuIcon: IconName; tone: string; label: string }[] = [
    { id: 'profile', icon: 'user', menuIcon: 'home', tone: 'blue', label: bi('Hồ sơ', 'Profile') },
    {
      id: 'points',
      icon: 'sync',
      menuIcon: 'sync',
      tone: 'teal',
      label: bi('Điểm & đồng bộ', 'Points & sync'),
    },
    {
      id: 'journey',
      icon: 'streak',
      menuIcon: 'streak',
      tone: 'orange',
      label: bi('Hành trình học', 'Learning journey'),
    },
    {
      id: 'password',
      icon: 'lock',
      menuIcon: 'lock',
      tone: 'violet',
      label: bi('Đổi mật khẩu', 'Change password'),
    },
    {
      id: 'privacy',
      icon: 'shield',
      menuIcon: 'shield',
      tone: 'navy',
      label: bi('Quyền riêng tư', 'Privacy'),
    },
  ];
  const tab = sections.find((s) => s.id === params.get('tab')) ?? sections[0];
  const name = profile?.displayName.trim();

  return (
    <>
      <section className="account-hero" aria-label={bi('Tài khoản', 'Account')}>
        <img
          src="/art/overview-sky.jpg"
          alt=""
          className="account-hero-backdrop"
          aria-hidden="true"
          draggable={false}
        />
        <SakuraPetals />
        <div className="account-hero-main">
          <span className="account-hero-emblem" aria-hidden="true">
            <SkillIcon skill="user" size={28} />
          </span>
          <div className="account-hero-text">
            <p className="account-hero-eyebrow">
              <span className="account-hero-dot" aria-hidden="true" />
              <span>{bi('Hồ sơ & Đồng bộ · EnglishUp', 'Profile & Sync · EnglishUp')}</span>
              <span className="account-hero-level">{placementLevel ?? 'A1 → C2'}</span>
            </p>
            <h1 className="account-hero-title">
              {name || bi('Tài khoản học tập', 'Learning Account')}
            </h1>
            <p className="account-hero-sub">
              {bi(
                'Quản lý hồ sơ cá nhân, điểm thưởng, chuỗi ngày học và đồng bộ tiến độ đa thiết bị.',
                'Manage your learner profile, reward points, study streak and cross-device progress sync.',
              )}
            </p>
          </div>
        </div>
        <dl className="account-hero-stats">
          <div>
            <dt>{bi('Tổng điểm', 'Total points')}</dt>
            <dd>{points?.total ?? 0}</dd>
          </div>
          <div>
            <dt>{bi('Chuỗi ngày', 'Day streak')}</dt>
            <dd>{streak}</dd>
          </div>
          <div>
            <dt>{bi('Bài đã luyện', 'Practices')}</dt>
            <dd>{attempts.length}</dd>
          </div>
        </dl>
      </section>
      <div className="account">
        <aside className="account-side">
          <div className="account-card">
            <span className="account-cover" aria-hidden="true">
              <img
                src="/art/overview-sky.jpg"
                alt=""
                className="account-cover-img"
                aria-hidden="true"
                draggable={false}
              />
              <svg className="account-laurel left" viewBox="0 0 40 80">
                <path d="M28 78C14 62 12 40 20 6" />
                <path d="M19 62c-8-1-12-6-13-12 7 0 12 5 13 12z M17 46c-7-2-10-8-10-14 7 1 11 7 10 14z M18 30c-6-3-8-9-7-15 6 2 9 8 7 15z M23 16c-3-5-2-11 2-14 3 5 2 10-2 14z" />
              </svg>
              <svg className="account-laurel right" viewBox="0 0 40 80">
                <path d="M28 78C14 62 12 40 20 6" />
                <path d="M19 62c-8-1-12-6-13-12 7 0 12 5 13 12z M17 46c-7-2-10-8-10-14 7 1 11 7 10 14z M18 30c-6-3-8-9-7-15 6 2 9 8 7 15z M23 16c-3-5-2-11 2-14 3 5 2 10-2 14z" />
              </svg>
            </span>
            <span className="account-avatar" aria-hidden="true">
              {initial(name || email)}
              <span className="account-verified">
                <SkillIcon skill="check" size={14} />
              </span>
            </span>
            <strong className="account-name">{name || email}</strong>
            {placementLevel && (
              <span className="account-level-badge">
                <SkillIcon skill="cap" size={14} />
                {bi(`Trình độ: ${placementLevel}`, `Level: ${placementLevel}`)}
              </span>
            )}
            {name && (
              <small className="account-email">
                <SkillIcon skill="mail" size={16} />
                {email}
              </small>
            )}
            <Link className="account-view" to="/achievements">
              <SkillIcon skill="chart" size={18} />
              {bi('Xem thành tích', 'View achievements')}
              <SkillIcon skill="arrow" size={16} />
            </Link>
          </div>
          <nav className="account-menu" aria-label={bi('Mục tài khoản', 'Account sections')}>
            <ul>
              {sections.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`?tab=${s.id}`}
                    replace
                    aria-current={s.id === tab.id ? 'page' : undefined}
                    data-tone={s.tone}
                  >
                    <span className="account-menu-tile" aria-hidden="true">
                      <SkillIcon skill={s.menuIcon} size={22} />
                    </span>
                    {s.label}
                    <SkillIcon skill="chevron" size={16} />
                  </Link>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => void leave()}>
                  <span className="account-menu-tile" aria-hidden="true">
                    <SkillIcon skill="logout" size={18} />
                  </span>
                  {bi('Đăng xuất', 'Sign out')}
                </button>
              </li>
            </ul>
          </nav>
        </aside>

        <section className="account-pane" aria-labelledby="account-pane-title">
          <div className="account-pane-head">
            <h2 id="account-pane-title">
              <span className="account-pane-icon" aria-hidden="true">
                <SkillIcon skill={tab.icon} size={22} />
              </span>
              {tab.label}
            </h2>
            <span className="account-status">
              <span aria-hidden="true" />
              {bi('Đang hoạt động', 'Active')}
            </span>
          </div>
          {tab.id === 'profile' &&
            (profile ? (
              <ProfileSection email={email} profile={profile} setProfile={setProfile} />
            ) : profileError ? (
              <Notice error>{bi('Không tải được hồ sơ.', 'Could not load your profile.')}</Notice>
            ) : (
              <p className="muted">{bi('Đang tải hồ sơ…', 'Loading your profile…')}</p>
            ))}
          {tab.id === 'points' && <PointsSection />}
          {tab.id === 'journey' && <JourneySection />}
          {tab.id === 'password' && <PasswordSection />}
          {tab.id === 'privacy' && <PrivacySection />}
        </section>
      </div>
    </>
  );
}

/** Email (read only), display name and leaderboard opt-in, with a live preview of the public row. */
function ProfileSection({
  email,
  profile,
  setProfile,
}: {
  email: string;
  profile: Profile;
  setProfile: (profile: Profile) => void;
}) {
  const bi = useBi();
  const { points, lastSynced } = useSync();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [rank, setRank] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    fetchLeaderboard('all')
      .then((board) => current && setRank(board.entries.find((e) => e.isMe)?.rank ?? null))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [lastSynced]);

  return (
    <div className="profile-layout">
      <div className="profile-showcase">
        <img
          className="profile-art"
          src="/art/profile-card.webp"
          width={220}
          height={244}
          alt=""
          draggable={false}
        />
        <span className="profile-showcase-tag">
          <SkillIcon skill="cap" size={14} />
          {bi('Thẻ học viên EnglishUp', 'EnglishUp Learner Card')}
        </span>
      </div>
      <form
        className="account-form"
        onSubmit={(event) => {
          event.preventDefault();
          setState('saving');
          saveProfile(profile)
            .then((saved) => {
              setProfile(saved);
              setState('saved');
            })
            .catch(() => setState('error'));
        }}
      >
        <label>
          <span className="account-label">
            <SkillIcon skill="mail" size={20} />
            Email
          </span>
          <input type="email" value={email} readOnly aria-describedby="email-note" />
          <small id="email-note">
            <SkillIcon skill="info" size={16} />
            {bi('Dùng để đăng nhập; không ai khác thấy.', 'Used to sign in; nobody else sees it.')}
          </small>
        </label>
        <label>
          <span className="account-label">
            <SkillIcon skill="cap" size={20} />
            {bi('Tên hiển thị', 'Display name')}
          </span>
          <input
            required
            minLength={2}
            maxLength={40}
            value={profile.displayName}
            onChange={(e) => {
              setProfile({ ...profile, displayName: e.target.value });
              setState('idle');
            }}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={profile.showOnLeaderboard}
            onChange={(e) => {
              setProfile({ ...profile, showOnLeaderboard: e.target.checked });
              setState('idle');
            }}
          />
          {bi(
            'Hiện tôi trên bảng xếp hạng (chỉ tên hiển thị và điểm, không hiện email)',
            'Show me on the leaderboard (display name and points only, never my email)',
          )}
        </label>
        <figure className="profile-preview">
          {profile.showOnLeaderboard ? (
            <div className="profile-row">
              <span className="profile-rank">{rank ?? '–'}</span>
              <span className="profile-monogram" aria-hidden="true">
                {initial(profile.displayName)}
              </span>
              <strong>{profile.displayName.trim() || '…'}</strong>
              <span className="profile-points">
                {points?.total ?? 0} {bi('điểm', 'pts')}
              </span>
            </div>
          ) : (
            <div className="profile-row hidden">
              <SkillIcon skill="eyeOff" size={24} />
              <strong>
                {bi('Bạn đang ẩn khỏi bảng xếp hạng.', 'You are hidden from the leaderboard.')}
              </strong>
            </div>
          )}
          <figcaption>
            {bi(
              'Xem trước hàng của bạn trên bảng xếp hạng mọi thời gian.',
              'A preview of your all-time leaderboard row.',
            )}
          </figcaption>
        </figure>
        {state === 'saved' && <p role="status">{bi('Đã lưu hồ sơ.', 'Profile saved.')}</p>}
        {state === 'error' && (
          <Notice error>
            {bi(
              'Không lưu được. Tên hiển thị cần 2–40 ký tự; hãy kiểm tra kết nối.',
              'Could not save. Display names need 2–40 characters; check your connection.',
            )}
          </Notice>
        )}
        <div className="actions">
          <button className="primary profile-save" disabled={state === 'saving'}>
            <SkillIcon skill="save" size={20} />
            {bi('Lưu hồ sơ', 'Save profile')}
          </button>
        </div>
      </form>
    </div>
  );
}

/** The score plate (total, today against the cap, streak) and syncing. */
function PointsSection() {
  const bi = useBi();
  const locale = useApp((state) => (state.settings.language === 'vi' ? 'vi-VN' : 'en-US'));
  const { status, lastSynced, points } = useSync();
  const { value: attempts = [] } = useLive(() => db.attempts.toArray());
  const { streak } = getProgress(attempts);
  const cap = points?.dailyCap ?? 300;
  return (
    <>
      <div className="profile-plate">
        <dl className="profile-score">
          <div>
            <dt>{bi('Tổng điểm', 'Total points')}</dt>
            <dd>{points?.total ?? '–'}</dd>
          </div>
          <div>
            <dt>{bi('Điểm hôm nay', 'Points today')}</dt>
            <dd>
              {points?.today ?? 0}
              <small> / {cap}</small>
            </dd>
            <progress
              value={points?.today ?? 0}
              max={cap}
              aria-label={bi('Điểm hôm nay', 'Points today')}
            />
          </div>
          <div>
            <dt>{bi('Chuỗi ngày', 'Day streak')}</dt>
            <dd>{streak}</dd>
          </div>
        </dl>
        <p className="profile-small">
          {bi(
            `Mỗi lượt luyện tập được 1–5 điểm theo kết quả, tối đa ${cap} điểm mỗi ngày; máy chủ tính điểm sau khi đồng bộ.`,
            `Each practice earns 1–5 points by result, up to ${cap} a day; the server awards them after syncing.`,
          )}
        </p>
      </div>
      <div className="account-sync">
        <div className="account-sync-status">
          <SkillIcon skill="sync" size={18} />
          <p role="status">
            {status === 'syncing'
              ? bi('Đang đồng bộ…', 'Syncing…')
              : lastSynced
                ? `${bi('Đồng bộ lần cuối', 'Last synced')}: ${new Date(lastSynced).toLocaleTimeString(locale)}`
                : bi('Chưa đồng bộ trong phiên này.', 'Not synced in this session.')}
          </p>
        </div>
        <button className="primary" disabled={status === 'syncing'} onClick={() => void syncNow()}>
          {bi('Đồng bộ ngay', 'Sync now')}
        </button>
      </div>
      {status === 'error' && (
        <Notice error>
          {bi(
            'Không đồng bộ được. Dữ liệu trên thiết bị này vẫn an toàn; hãy thử lại khi có mạng.',
            'Sync failed. Data on this device is safe; try again when you are online.',
          )}
        </Notice>
      )}
      <p className="muted">
        {bi(
          'Tiến độ được gộp giữa thiết bị này và tài khoản khi mở ứng dụng, sau mỗi lượt luyện tập hoặc khi bấm Đồng bộ. Xoá từ hay đặt lại dữ liệu chỉ có tác dụng trên thiết bị này.',
          'Progress merges between this device and your account when the app opens, after each practice or when you select Sync. Deleting words or resetting data only affects this device.',
        )}
      </p>
    </>
  );
}

/** The last active days as stops on a route, in skill-line colours, with badge days marked. */
function JourneySection() {
  const bi = useBi();
  const t = useT();
  const locale = useApp((state) => (state.settings.language === 'vi' ? 'vi-VN' : 'en-US'));
  const { lastSynced } = useSync();
  const { value: attempts = [] } = useLive(() => db.attempts.toArray());
  const [badges, setBadges] = useState<Achievement[]>([]);

  useEffect(() => {
    let current = true;
    fetchAchievements()
      .then((list) => current && setBadges(list.filter((b) => b.earnedAt)))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [lastSynced]);

  const days = new Map<string, Day>();
  const day = (time: number) => {
    const key = dayKey(time);
    if (!days.has(key))
      days.set(key, { time, skills: new Set(), count: 0, seconds: 0, badges: [] });
    return days.get(key)!;
  };
  for (const a of attempts) {
    const d = day(a.timestamp);
    d.skills.add(a.skill);
    d.count++;
    d.seconds += a.duration;
  }
  for (const b of badges) day(Date.parse(b.earnedAt!)).badges.push(b.code);
  const journey = [...days.values()].sort((a, b) => b.time - a.time).slice(0, 10);

  if (!journey.length)
    return (
      <p className="muted">
        {bi(
          'Chưa có buổi học nào trên thiết bị này. Hoàn thành một bài để bắt đầu hành trình.',
          'No sessions on this device yet. Finish a lesson to start your journey.',
        )}
      </p>
    );
  return (
    <ol className="journey">
      {journey.map((d) => (
        <li key={dayKey(d.time)} className={d.badges.length ? 'milestone' : undefined}>
          <span className="journey-dot" aria-hidden="true" />
          <div className="journey-card">
            <time dateTime={dayKey(d.time)}>
              {new Date(d.time).toLocaleDateString(locale, {
                weekday: 'short',
                day: 'numeric',
                month: 'numeric',
              })}
            </time>
            <div className="journey-body">
              {d.count > 0 && (
                <p>
                  <span className="journey-lines">
                    {skills
                      .filter((s) => d.skills.has(s))
                      .map((s) => (
                        <span key={s} className="line-tile small" data-skill={s} title={t(s)}>
                          <SkillIcon skill={s} size={16} />
                          <span className="sr-only">{t(s)}</span>
                        </span>
                      ))}
                  </span>
                  <span className="journey-stats">
                    {bi(`${d.count} lượt`, `${d.count} practices`)} ·{' '}
                    {Math.max(1, Math.round(d.seconds / 60))} {t('minutes')}
                  </span>
                </p>
              )}
              {d.badges.map((code) => (
                <p key={code} className="journey-badge">
                  <SkillIcon skill="achievements" size={16} />
                  {bi('Huy hiệu', 'Badge')}:{' '}
                  {bi(badgeText[code]?.[0] ?? code, badgeText[code]?.[1] ?? code)}
                </p>
              ))}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Current password, new password with the live rule list, and a confirmation. */
function PasswordSection() {
  const bi = useBi();
  const [form, setForm] = useState({ current: '', next: '', again: '' });
  const [state, setState] = useState<
    'idle' | 'saving' | 'saved' | 'invalid' | 'password' | 'network'
  >('idle');
  const mismatch = form.again !== '' && form.again !== form.next;
  const ready = passwordRules.every((rule) => rule.test(form.next)) && !mismatch && form.current;
  const messages = {
    invalid: bi('Mật khẩu hiện tại không đúng.', 'The current password is incorrect.'),
    password: bi(
      'Mật khẩu mới chưa đủ các điều kiện bên dưới.',
      'The new password does not meet the rules below.',
    ),
    network: bi(
      'Không kết nối được máy chủ. Mật khẩu chưa đổi; hãy thử lại khi có mạng.',
      'Cannot reach the server. The password is unchanged; try again when you are online.',
    ),
  };
  return (
    <>
      <div className="password-tip">
        <SkillIcon skill="shield" size={20} />
        <span>
          {bi(
            'Nên đặt mật khẩu riêng tối thiểu 8 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt để bảo vệ tiến độ học.',
            'Use a dedicated password with at least 8 characters combining upper-case, lower-case, a digit and a symbol.',
          )}
        </span>
      </div>
      <form
        className="account-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          setState('saving');
          changePassword(form.current, form.next)
            .then(() => {
              setForm({ current: '', next: '', again: '' });
              setState('saved');
            })
            .catch((e: unknown) =>
              setState(
                e instanceof AuthError && e.kind === 'invalid'
                  ? 'invalid'
                  : e instanceof AuthError && e.kind === 'password'
                    ? 'password'
                    : 'network',
              ),
            );
        }}
      >
        <label>
          {bi('Mật khẩu hiện tại', 'Current password')}
          <input
            type="password"
            required
            autoComplete="current-password"
            value={form.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
          />
        </label>
        <label>
          {bi('Mật khẩu mới', 'New password')}
          <input
            type="password"
            required
            autoComplete="new-password"
            aria-describedby="new-password-rules"
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
          />
        </label>
        <PasswordRules id="new-password-rules" password={form.next} />
        <label>
          {bi('Nhập lại mật khẩu mới', 'Repeat the new password')}
          <input
            type="password"
            required
            autoComplete="new-password"
            aria-invalid={mismatch || undefined}
            aria-describedby={mismatch ? 'password-mismatch' : undefined}
            value={form.again}
            onChange={(e) => setForm({ ...form, again: e.target.value })}
          />
        </label>
        {mismatch && (
          <small className="account-field-error" id="password-mismatch">
            {bi('Hai mật khẩu mới chưa giống nhau.', 'The two new passwords do not match.')}
          </small>
        )}
        {state === 'saved' && <p role="status">{bi('Đã đổi mật khẩu.', 'Password changed.')}</p>}
        {(state === 'invalid' || state === 'password' || state === 'network') && (
          <Notice error>{messages[state]}</Notice>
        )}
        <div className="actions">
          <button className="primary" disabled={!ready || state === 'saving'}>
            {bi('Đổi mật khẩu', 'Change password')}
          </button>
        </div>
      </form>
    </>
  );
}

/** Where each kind of data lives and who sees it; the facts, not a settings maze. */
function PrivacySection() {
  const bi = useBi();
  const rows: { icon: IconName; title: string; text: React.ReactNode }[] = [
    {
      icon: 'dashboard',
      title: bi('Trên thiết bị này', 'On this device'),
      text: (
        <>
          {bi(
            'Bài đã học, từ đã lưu và lịch ôn nằm trong trình duyệt. Sao lưu, nhập lại hoặc xoá chúng trong',
            'Lessons, saved words and reviews live in the browser. Back them up, import or reset them in',
          )}{' '}
          <Link to="/settings">{bi('Cài đặt', 'Settings')}</Link>.
        </>
      ),
    },
    {
      icon: 'sync',
      title: bi('Trên tài khoản', 'In your account'),
      text: bi(
        'Tiến độ được đồng bộ lên máy chủ EnglishUp để dùng trên nhiều thiết bị và tính điểm. Email chỉ dùng để đăng nhập.',
        'Progress syncs to the EnglishUp server so you can use other devices and earn points. Your email is only for signing in.',
      ),
    },
    {
      icon: 'achievements',
      title: bi('Bảng xếp hạng', 'Leaderboard'),
      text: bi(
        'Chỉ hiện tên hiển thị và điểm, và chỉ khi bạn bật trong mục Hồ sơ.',
        'Shows only your display name and points, and only if you turn it on under Profile.',
      ),
    },
    {
      icon: 'assistant',
      title: bi('Trợ giảng Tom', 'Tutor Tom'),
      text: bi(
        'Câu hỏi được gửi tới Google Gemini (gói miễn phí, Google có thể dùng để cải thiện dịch vụ). Trên bản online, câu trả lời Tom đọc to cũng được gửi tới Google để tạo giọng. Đừng nhập thông tin cá nhân.',
        'Questions go to Google Gemini (free tier; Google may use them to improve its services). In the online version, the answers Tom reads aloud are also sent to Google to make the voice. Do not enter personal information.',
      ),
    },
    {
      icon: 'speaking',
      title: bi('Thi nói với AI', 'AI speaking test'),
      text: bi(
        'Mỗi câu trả lời bằng giọng nói được gửi qua máy chủ EnglishUp tới Google Gemini để chép lời và chấm, rồi bỏ đi, không lưu lại. Hình camera chỉ dùng để nhận diện khuôn mặt ngay trên máy bạn, không gửi đi đâu.',
        'Each spoken answer goes through the EnglishUp server to Google Gemini to be transcribed and marked, then is discarded, never stored. The camera picture is only used for the face check on your own device and is never sent.',
      ),
    },
    {
      icon: 'speaking',
      title: bi('Ghi âm', 'Recordings'),
      text: bi(
        'Bản ghi chỉ nằm trong bộ nhớ khi bạn luyện nói, không bao giờ được lưu hay gửi lên máy chủ EnglishUp. Nếu bạn bật nhận dạng giọng nói, trình duyệt có thể gửi âm thanh tới dịch vụ của nó.',
        'Recordings stay in memory while you practise speaking and are never saved or sent to the EnglishUp server. If you turn on speech recognition, the browser may send audio to its own service.',
      ),
    },
  ];
  return (
    <>
      <div className="privacy-hero">
        <img src="/art/data-safe.webp" alt="" width={72} height={72} draggable={false} />
        <div>
          <strong>
            {bi(
              'Dữ liệu học tập thuộc quyền kiểm soát của bạn',
              'Your study data stays under your control',
            )}
          </strong>
          <p>
            {bi(
              'Bạn có thể luyện ngoại tuyến ngay trên thiết bị, chọn ẩn khỏi bảng xếp hạng và sao lưu bất cứ lúc nào.',
              'Practise offline on this device, stay hidden from the leaderboard, and export a backup anytime.',
            )}
          </p>
        </div>
      </div>
      <dl className="account-privacy">
        {rows.map((row) => (
          <div key={row.title}>
            <dt>
              <span className="account-menu-tile" aria-hidden="true">
                <SkillIcon skill={row.icon} size={18} />
              </span>
              {row.title}
            </dt>
            <dd>{row.text}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
