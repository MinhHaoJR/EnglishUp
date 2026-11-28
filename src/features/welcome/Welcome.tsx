import { Link } from 'react-router-dom';
import { hasCompletedMandatoryOnboarding } from '../../app/gate';
import { useApp } from '../../app/store';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { logout, useAuth } from '../../services/auth';
import { clearOwnedSettingsOnSignOut } from '../../services/storage';
import { TutorAvatar } from '../assistant/Chat';
import './landing.css';

const featurePills: { icon: IconName; label: [string, string] }[] = [
  { icon: 'placement', label: ['18 câu đầu vào', '18 placement items'] },
  { icon: 'vocabulary', label: ['3.828 mục từ vựng', '3,828 vocabulary items'] },
  { icon: 'sync', label: ['Đồng bộ đa thiết bị', 'Multi-device sync'] },
];

export default function Welcome() {
  const { settings, update } = useApp();
  const { email } = useAuth();
  const vi = settings.language === 'vi';
  const bi = (viText: string, enText: string) => (vi ? viText : enText);

  const accountOnboarded = hasCompletedMandatoryOnboarding(settings, email);
  const startTarget = email && accountOnboarded ? '/' : '/onboarding';

  return (
    <div className="lp" id="top">
      <a className="lp-skip" href="#landing-content">
        {bi('Chuyển tới nội dung chính', 'Skip to main content')}
      </a>

      <div className="lp-ambient-backdrop" aria-hidden="true">
        <span className="lp-cover-glow g1" />
        <span className="lp-cover-glow g2" />
        <span className="lp-cover-grid" />
        <svg className="lp-cover-arc" viewBox="0 0 1440 160" preserveAspectRatio="none">
          <path
            className="lp-arc-path"
            d="M0 116 C 320 28, 660 148, 1020 58 C 1220 12, 1340 44, 1440 24"
            fill="none"
            stroke="rgba(255, 255, 255, 0.24)"
            strokeWidth="2.5"
            strokeDasharray="8 10"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <header className="lp-nav">
        <div className="lp-wrap lp-nav-inner">
          <Link className="lp-brand" to="/welcome">
            <span className="lp-brand-mark" aria-hidden="true">
              e
            </span>
            <span>EnglishUp</span>
          </Link>

          <div className="lp-nav-actions">
            <button
              type="button"
              className="lp-glass-btn"
              aria-label={bi('Chuyển ngôn ngữ giao diện', 'Switch interface language')}
              onClick={() => void update({ language: settings.language === 'vi' ? 'en' : 'vi' })}
            >
              <SkillIcon skill="globe" size={15} />
              <span>{settings.language.toUpperCase()}</span>
            </button>
            <button
              type="button"
              className="lp-glass-btn lp-icon-only"
              aria-label={
                settings.theme === 'dark'
                  ? bi('Chuyển sang giao diện sáng', 'Switch to light theme')
                  : bi('Chuyển sang giao diện tối', 'Switch to dark theme')
              }
              onClick={() => void update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            >
              <SkillIcon skill={settings.theme === 'dark' ? 'sun' : 'moon'} size={17} />
            </button>
            {email ? (
              <button
                type="button"
                className="lp-glass-btn"
                onClick={() => {
                  logout();
                  void clearOwnedSettingsOnSignOut().then((guest) => {
                    if (guest) useApp.setState({ settings: guest });
                  });
                }}
              >
                {bi('Đăng xuất', 'Sign out')}
              </button>
            ) : (
              <Link className="lp-glass-btn" to="/login?next=/">
                {bi('Đăng nhập', 'Sign in')}
              </Link>
            )}
          </div>
        </div>
      </header>

      <section
        id="landing-content"
        className="lp-stage"
        aria-labelledby="landing-hero-title"
        tabIndex={-1}
      >
        <div className="lp-hero">
          <div className="lp-mascot-pill">
            <span className="lp-mascot-avatar" aria-hidden="true">
              <TutorAvatar size={32} interactive />
            </span>
            <span>{bi('Trợ giảng Tom sẵn sàng đồng hành', 'Tutor Tom is ready to help')}</span>
          </div>

          <h1 id="landing-hero-title">
            {bi('Học tiếng Anh theo lộ trình từ A1 đến C2', 'Learn English on an A1 to C2 route')}
          </h1>

          <p className="lp-hero-lead">
            {bi(
              'Làm 18 câu đầu vào để mở lộ trình phù hợp với bạn.',
              'Complete 18 placement items to unlock your personal learning path.',
            )}
          </p>

          <div className="lp-cta-wrap">
            <Link className="lp-cta-hero" to={startTarget}>
              <span>{bi('Bắt đầu học ngay', 'Start learning')}</span>
              <span className="lp-cta-arrow" aria-hidden="true">
                <SkillIcon skill="arrow" size={20} />
              </span>
            </Link>

            {email && (
              <div className="lp-status-badge" role="status">
                <SkillIcon skill="user" size={14} />
                <span>
                  {accountOnboarded
                    ? bi('Đã đăng nhập', 'Signed in')
                    : bi('Hoàn tất thiết lập', 'Finish setup')}
                </span>
              </div>
            )}
          </div>

          <ul className="lp-feature-pills" aria-label={bi('Điểm nổi bật', 'Key highlights')}>
            {featurePills.map((pill) => (
              <li key={pill.icon} className="lp-feature-pill">
                <SkillIcon skill={pill.icon} size={15} />
                <span>{bi(...pill.label)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
