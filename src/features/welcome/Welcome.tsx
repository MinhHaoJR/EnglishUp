import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { hasCompletedMandatoryOnboarding } from '../../app/gate';
import { useApp } from '../../app/store';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { logout, useAuth } from '../../services/auth';
import { clearOwnedSettingsOnSignOut } from '../../services/storage';
import { TutorAvatar } from '../assistant/Chat';
import './landing.css';

const featurePills: { icon: IconName; label: [string, string] }[] = [
  { icon: 'placement', label: ['7 câu đầu vào', '7 placement items'] },
  { icon: 'vocabulary', label: ['3.828 mục từ vựng', '3,828 vocabulary items'] },
  { icon: 'sync', label: ['Đồng bộ đa thiết bị', 'Multi-device sync'] },
];

type WorldPreview = {
  code: string;
  level: string;
  vi: string;
  en: string;
  weeks: number;
  tone: string;
};

const worldPreviews: WorldPreview[] = [
  {
    code: 'meadow',
    level: 'A1 → A2',
    vi: 'Đồng cỏ bình minh',
    en: 'Dawn Meadow',
    weeks: 8,
    tone: '#16a34a',
  },
  {
    code: 'bamboo',
    level: 'A2 → B1',
    vi: 'Rừng tre',
    en: 'Bamboo Grove',
    weeks: 10,
    tone: '#0d9488',
  },
  {
    code: 'harbor',
    level: 'B1 → B2',
    vi: 'Phố cảng',
    en: 'Harbour Town',
    weeks: 12,
    tone: '#1d6fd6',
  },
  {
    code: 'peaks',
    level: 'B2 → C1',
    vi: 'Núi tuyết',
    en: 'Snow Peaks',
    weeks: 14,
    tone: '#0284c7',
  },
  {
    code: 'stars',
    level: 'C1 → C2',
    vi: 'Đài thiên văn',
    en: 'Observatory',
    weeks: 16,
    tone: '#d97706',
  },
];

const skillModules: {
  icon: IconName;
  vi: string;
  en: string;
  detailVi: string;
  detailEn: string;
  tone: string;
}[] = [
  {
    icon: 'vocabulary',
    vi: 'Từ vựng SRS',
    en: 'SRS Vocabulary',
    detailVi: '1.920 từ cốt lõi + cụm từ chuyên đề',
    detailEn: '1,920 core words + topic clusters',
    tone: '#16a34a',
  },
  {
    icon: 'listening',
    vi: 'Luyện nghe',
    en: 'Listening',
    detailVi: '300 bài nghe & 12 bài chép chính tả',
    detailEn: '300 audio lessons & 12 dictations',
    tone: '#0284c7',
  },
  {
    icon: 'speaking',
    vi: 'Luyện nói',
    en: 'Speaking',
    detailVi: '300 đề nói đối chiếu phát âm & VSTEP',
    detailEn: '300 speaking prompts & VSTEP mode',
    tone: '#ea580c',
  },
  {
    icon: 'reading',
    vi: 'Luyện đọc',
    en: 'Reading',
    detailVi: '300 bài đọc hiểu kèm dẫn chứng',
    detailEn: '300 graded passages with evidence',
    tone: '#0d9488',
  },
  {
    icon: 'writing',
    vi: 'Luyện viết',
    en: 'Writing',
    detailVi: '300 đề viết chấm chi tiết & lưu nháp',
    detailEn: '300 writing prompts with feedback',
    tone: '#dc2626',
  },
  {
    icon: 'grammar',
    vi: 'Ngữ pháp',
    en: 'Grammar',
    detailVi: '100 mẫu câu, 13 thì & 133 bài tập',
    detailEn: '100 patterns, 13 tenses & 133 quizzes',
    tone: '#d97706',
  },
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

      {/* Screen 1: Preserved Full-Viewport Hero */}
      <div className="lp-cover">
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
                'Làm 7 câu đầu vào để mở lộ trình phù hợp với bạn.',
                'Complete 7 placement items to unlock your personal learning path.',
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

      {/* Below the fold: Detailed Project Introduction */}
      <div className="lp-details" aria-label={bi('Giới thiệu chi tiết dự án', 'Project details')}>
        {/* Section 1: 5-World Expedition & 6 Core Skills */}
        <section
          id="project-curriculum"
          className="lp-band lp-band-surface"
          aria-labelledby="lp-sec-curriculum"
        >
          <div className="lp-wrap lp-split">
            <div className="lp-copy-col">
              <h2 id="lp-sec-curriculum">
                {bi(
                  'Năm chặng hành trình và sáu kỹ năng thực hành hằng ngày',
                  'Five expedition worlds and six daily practice skills',
                )}
              </h2>
              <p className="lp-lead-text">
                {bi(
                  'EnglishUp tổ chức toàn bộ kho học liệu nguyên bản thành 5 lộ trình tuần tự từ A1 đến C2. Sau bài kiểm tra 7 câu, hệ thống xếp ngày học, cửa ải cuối tuần và nhiệm vụ giữ streak phù hợp với thời lượng bạn chọn.',
                  'EnglishUp organizes its original curriculum into five sequential paths from A1 to C2. After a 7-question level check, it schedules daily stops, weekly review gates, and streak tasks around your daily commitment.',
                )}
              </p>

              <dl className="lp-fact-list">
                <div>
                  <dt>{bi('Kho từ vựng & cụm từ', 'Vocabulary & collocations')}</dt>
                  <dd>
                    {bi(
                      '1.920 từ cốt lõi kèm 1.615 collocations, 200 cụm động từ, 417 nhóm đồng nghĩa – trái nghĩa và gói IELTS, VSTEP, CNTT ôn theo thuật toán SM-2.',
                      '1,920 core entries paired with 1,615 collocations, 200 phrasal verbs, 417 word-relation sets, plus IELTS, VSTEP and IT decks using SM-2.',
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{bi('Thực hành chuyên sâu', 'Focused skill drills')}</dt>
                  <dd>
                    {bi(
                      '300 bài mỗi kỹ năng Nghe, Nói, Đọc, Viết; 12 bài chép chính tả; 100 mẫu câu giao tiếp; 13 chuyên đề thì và 133 câu trắc nghiệm.',
                      '300 lessons each for Listening, Speaking, Reading, Writing; 12 dictations; 100 grammar patterns; 13 tenses; and 133 grammar quizzes.',
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{bi('Ôn tập SM-2 & Theo dõi tiến độ', 'SM-2 reviews & progress log')}</dt>
                  <dd>
                    {bi(
                      'Thuật toán lặp lại ngắt quãng tự hẹn ngày ôn từ khó, lưu toàn bộ lịch sử 6 kỹ năng và bản nháp viết ngay trên thiết bị.',
                      'Spaced repetition schedules due cards automatically while logging all six skill attempts and writing drafts locally.',
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div
              className="lp-ui-frame"
              role="region"
              aria-label={bi('Xem trước lộ trình và kỹ năng', 'Preview of paths and skills')}
            >
              <div className="lp-frame-bar">
                <span className="lp-frame-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <strong>{bi('Lộ trình 5 thế giới · A1 → C2', '5-World Route · A1 → C2')}</strong>
              </div>

              <ol className="lp-world-track">
                {worldPreviews.map((w, i) => (
                  <li key={w.code} style={{ '--wt': w.tone } as CSSProperties}>
                    <span className="lp-world-step">{i + 1}</span>
                    <div className="lp-world-meta">
                      <b>{w.level}</b>
                      <span>{bi(w.vi, w.en)}</span>
                    </div>
                    <small>{bi(`${w.weeks} tuần`, `${w.weeks} wks`)}</small>
                  </li>
                ))}
              </ol>

              <ul className="lp-skill-preview">
                {skillModules.map((sk) => (
                  <li key={sk.icon} style={{ '--sk-tone': sk.tone } as CSSProperties}>
                    <span className="lp-skill-ico" aria-hidden="true">
                      <SkillIcon skill={sk.icon} size={18} />
                    </span>
                    <div>
                      <strong>{bi(sk.vi, sk.en)}</strong>
                      <p>{bi(sk.detailVi, sk.detailEn)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Section 2: Tutor Tom RAG, VSTEP Speaking, Game & Extra Languages */}
        <section
          id="project-ecosystem"
          className="lp-band lp-band-alt"
          aria-labelledby="lp-sec-ecosystem"
        >
          <div className="lp-wrap lp-split lp-split-top">
            <div className="lp-copy-col">
              <h2 id="lp-sec-ecosystem">
                {bi(
                  'Trợ giảng AI Tom, phòng thi nói và đấu trường từ vựng',
                  'Tutor Tom AI, speaking exam rooms and fast vocabulary races',
                )}
              </h2>
              <p className="lp-lead-text">
                {bi(
                  'Bên cạnh 6 kỹ năng tiếng Anh chính, ứng dụng tích hợp trợ giảng AI truy xuất kiến thức trực tiếp từ kho bài học, phòng luyện thi nói 3 phần kiểu VSTEP và không gian bổ trợ tiếng Nhật, tiếng Trung.',
                  'Alongside the six core English skills, EnglishUp includes a curriculum-grounded AI tutor, a three-part VSTEP speaking simulator, and supplemental Japanese and Chinese practice workspaces.',
                )}
              </p>

              <div className="lp-module-stack">
                <article
                  className="lp-module-card"
                  style={{ '--mod-tone': '#0284c7' } as CSSProperties}
                >
                  <span className="lp-module-ico" aria-hidden="true">
                    <SkillIcon skill="assistant" size={20} />
                  </span>
                  <div>
                    <h3>{bi('Trợ giảng Tom (RAG + Giọng đọc)', 'Tutor Tom (RAG + Voice)')}</h3>
                    <p>
                      {bi(
                        'Tìm ngữ cảnh bằng vector embedding từ bài học EnglishUp để giải thích từ vựng, cấu trúc câu và đọc mẫu theo giọng nam/nữ.',
                        'Retrieves lessons via vector search to explain vocabulary and patterns with selectable male or female speech.',
                      )}
                    </p>
                  </div>
                </article>

                <article
                  className="lp-module-card"
                  style={{ '--mod-tone': '#f97316' } as CSSProperties}
                >
                  <span className="lp-module-ico" aria-hidden="true">
                    <SkillIcon skill="speaking" size={20} />
                  </span>
                  <div>
                    <h3>{bi('Luyện nói & Phản xạ 60 giây', 'Speaking Room & 60s Race')}</h3>
                    <p>
                      {bi(
                        'Ghi âm và đối chiếu văn bản ngay trên trình duyệt mà không lưu file âm thanh, kết hợp trò chơi đua điểm 60 giây và bảng xếp hạng tuần.',
                        'Browser-side speech matching without storing audio files, paired with a 60-second race and weekly leaderboard.',
                      )}
                    </p>
                  </div>
                </article>

                <article
                  className="lp-module-card"
                  style={{ '--mod-tone': '#10b981' } as CSSProperties}
                >
                  <span className="lp-module-ico" aria-hidden="true">
                    <SkillIcon skill="globe" size={20} />
                  </span>
                  <div>
                    <h3>
                      {bi('Tiếng Nhật & Tiếng Trung bổ trợ', 'Japanese & Chinese workspaces')}
                    </h3>
                    <p>
                      {bi(
                        'Gồm 6 bài thực hành đa kỹ năng và kho 4.000 mục từ vựng tiếng Nhật, tiếng Trung tách lịch sử riêng theo từng ngôn ngữ.',
                        'Includes 6 multi-skill lessons and 4,000 Japanese and Chinese entries with isolated per-language attempt histories.',
                      )}
                    </p>
                  </div>
                </article>
              </div>
            </div>

            <div className="lp-showcase-col">
              <div
                className="lp-tutor-demo"
                role="region"
                aria-label={bi('Minh họa hội thoại Trợ giảng Tom', 'Tutor Tom preview')}
              >
                <div className="lp-tutor-head">
                  <span className="lp-tutor-avatar-wrap" aria-hidden="true">
                    <TutorAvatar size={36} interactive />
                    <i className="lp-online-dot" />
                  </span>
                  <div>
                    <strong>{bi('Trợ giảng Tom', 'Tutor Tom')}</strong>
                    <small>
                      {bi('Giải đáp trực tiếp từ bài học', 'Grounded in your curriculum')}
                    </small>
                  </div>
                  <span className="lp-voice-chip">
                    <span className="lp-eq" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    {bi('Giọng nam / nữ', 'Male / Female')}
                  </span>
                </div>

                <div className="lp-chat-thread">
                  <div className="lp-bubble lp-bubble-user">
                    {bi(
                      '“routine” và “habit” khác nhau thế nào?',
                      'How do "routine" and "habit" differ?',
                    )}
                  </div>
                  <div className="lp-bubble lp-bubble-tom">
                    <p>
                      {bi(
                        '“Routine” là chuỗi việc làm cố định theo khung giờ (như morning routine), còn “habit” là thói quen lặp lại thường mang tính tự động.',
                        '“Routine” refers to a planned sequence of daily actions, while “habit” is an automatic repeated behaviour.',
                      )}
                    </p>
                    <div className="lp-bubble-source">
                      <SkillIcon skill="vocabulary" size={13} />
                      <span>
                        {bi('Ngữ liệu nội bộ: A2 · Daily life', 'Library ref: A2 · Daily life')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lp-streak-preview">
                  <SkillIcon skill="streak" size={18} />
                  <span>
                    {bi(
                      'Hoàn thành hết nhiệm vụ ngày để giữ chuỗi streak và nhận huy hiệu cộng điểm.',
                      'Complete all daily tasks each day to keep your streak lit and earn milestone badges.',
                    )}
                  </span>
                </div>
              </div>

              <div className="lp-mini-cards">
                <article
                  className="lp-mini-card"
                  style={{ '--mc-tone': '#f97316' } as CSSProperties}
                >
                  <div className="lp-mini-head">
                    <span className="lp-mini-ico" aria-hidden="true">
                      <SkillIcon skill="speaking" size={16} />
                    </span>
                    <div>
                      <h3>{bi('Phòng thi nói VSTEP', 'VSTEP Speaking Room')}</h3>
                      <small>{bi('3 phần có đồng hồ bấm giờ', '3 timed exam parts')}</small>
                    </div>
                  </div>
                  <ul className="lp-mini-tags">
                    <li>{bi('Phần 1 · Tương tác', 'Part 1 · Interaction')}</li>
                    <li>{bi('Phần 2 · Giải pháp', 'Part 2 · Solution')}</li>
                    <li>{bi('Phần 3 · Mở rộng', 'Part 3 · Topic dev')}</li>
                  </ul>
                </article>

                <article
                  className="lp-mini-card"
                  style={{ '--mc-tone': '#10b981' } as CSSProperties}
                >
                  <div className="lp-mini-head">
                    <span className="lp-mini-ico" aria-hidden="true">
                      <SkillIcon skill="achievements" size={16} />
                    </span>
                    <div>
                      <h3>{bi('Đấu trường 60s & Nhật · Trung', '60s Race & JA · ZH')}</h3>
                      <small>
                        {bi('Thi tốc độ & 4.000 từ mở rộng', 'Speed quiz & 4,000 extra words')}
                      </small>
                    </div>
                  </div>
                  <ul className="lp-mini-tags">
                    <li>{bi('Đua điểm 60 giây', '60-second sprint')}</li>
                    <li>{bi('Huy hiệu & Xếp hạng', 'Badges & League')}</li>
                    <li>{bi('Tiếng Nhật · Tiếng Trung', 'Japanese · Chinese')}</li>
                  </ul>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Technical Architecture (Client Offline + Server Sync) */}
        <section
          id="project-architecture"
          className="lp-band lp-band-surface"
          aria-labelledby="lp-sec-arch"
        >
          <div className="lp-wrap">
            <div className="lp-arch-head">
              <h2 id="lp-sec-arch">
                {bi(
                  'Học mượt ngay trên máy, đồng bộ an toàn khi có tài khoản',
                  'Offline-first on your device, safely synced when signed in',
                )}
              </h2>
              <p className="lp-lead-text">
                {bi(
                  'Thiết kế ưu tiên dữ liệu cục bộ giúp bạn luyện từ vựng tức thì không cần đăng nhập; khi tạo tài khoản, mọi điểm số và lượt luyện được hợp nhất hai chiều lên máy chủ.',
                  'Built local-first so guests can study vocabulary offline immediately; signing in merges local progress two-way with PostgreSQL.',
                )}
              </p>
            </div>

            <div
              className="lp-arch-diagram"
              role="region"
              aria-label={bi('Kiến trúc đồng bộ và bảo mật dữ liệu', 'Architecture diagram')}
            >
              <article className="lp-arch-node lp-arch-client">
                <span className="lp-arch-tag">React 18 · TypeScript · Dexie</span>
                <h3>{bi('Trình duyệt & PWA Ngoại tuyến', 'Browser & Offline PWA')}</h3>
                <p>
                  {bi(
                    'IndexedDB lưu trữ thẻ SRS, lịch sử 6 kỹ năng, nháp viết và hỗ trợ xuất/nhập bản sao lưu JSON không chứa token.',
                    'IndexedDB keeps SRS reviews, attempt logs, drafts, and validates token-free JSON backups locally.',
                  )}
                </p>
              </article>

              <div className="lp-arch-link" aria-hidden="true">
                <span>POST /api/sync</span>
                <div className="lp-arch-track">
                  <i className="lp-arch-packet" />
                  <SkillIcon skill="arrow" size={18} />
                </div>
              </div>

              <article className="lp-arch-node lp-arch-core">
                <span className="lp-arch-tag">ASP.NET Core 9 · Identity</span>
                <h3>{bi('API Xác thực & Tính điểm', 'Auth & Scoring API')}</h3>
                <p>
                  {bi(
                    'Chấm điểm công bằng phía máy chủ (trần 300 điểm/ngày), cấp 6 huy hiệu thành tích, bảng xếp hạng tuần và proxy AI bảo vệ khóa bí mật.',
                    'Enforces server-side point calculation (300/day cap), badges, leaderboards, and keeps AI/DB keys off the client bundle.',
                  )}
                </p>
              </article>

              <div className="lp-arch-link" aria-hidden="true">
                <span>EF Core · Npgsql</span>
                <div className="lp-arch-track">
                  <i className="lp-arch-packet" />
                  <SkillIcon skill="arrow" size={18} />
                </div>
              </div>

              <article className="lp-arch-node lp-arch-data">
                <span className="lp-arch-tag">PostgreSQL · pgvector · Gemini</span>
                <h3>{bi('CSDL & Tri thức RAG', 'Database & Vector RAG')}</h3>
                <p>
                  {bi(
                    'Lưu dữ liệu học viên, câu hỏi trò chơi, vector ngữ nghĩa từ kho bài học để phục vụ Trợ giảng Tom chính xác và có trích dẫn.',
                    'Stores synced accounts, quiz pools, and lesson embeddings powering grounded answers in Tutor Tom.',
                  )}
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Closing Action Band */}
        <section className="lp-close" aria-labelledby="lp-close-title">
          <div className="lp-wrap">
            <div className="lp-close-box">
              <div>
                <h2 id="lp-close-title">
                  {bi(
                    'Sẵn sàng kiểm tra trình độ và mở lộ trình riêng',
                    'Ready to check your level and open your path',
                  )}
                </h2>
                <p>
                  {bi(
                    'Bắt đầu luyện từ vựng ngay ở chế độ khách hoặc đăng nhập để mở toàn bộ 6 kỹ năng, Trợ giảng Tom và bảng xếp hạng.',
                    'Practise vocabulary right away as a guest, or sign in to unlock all six skills, Tutor Tom, and the weekly league.',
                  )}
                </p>
              </div>
              <Link className="lp-close-btn" to={startTarget}>
                <span>
                  {email && accountOnboarded
                    ? bi('Vào góc học tập', 'Go to dashboard')
                    : bi('Làm 7 câu đầu vào', 'Take the 7-item check')}
                </span>
                <SkillIcon skill="arrow" size={18} />
              </Link>
            </div>
          </div>
        </section>

        {/* Distinct Contact & Footer Band */}
        <footer
          className="lp-contact-band"
          id="project-contact"
          aria-labelledby="lp-contact-heading"
        >
          <div className="lp-wrap lp-contact-inner">
            <div className="lp-footer-grid">
              <div className="lp-footer-brand">
                <div className="lp-footer-logo">
                  <span className="lp-brand-mark" aria-hidden="true">
                    e
                  </span>
                  <strong>EnglishUp</strong>
                </div>
                <p>
                  {bi(
                    'Ứng dụng học tiếng Anh song ngữ Việt / Anh theo lộ trình A1–C2, kết hợp ôn tập SRS và Trợ giảng Tom.',
                    'Bilingual Vietnamese / English learning app with an A1–C2 expedition, SRS decks and Tutor Tom.',
                  )}
                </p>
              </div>

              <div className="lp-footer-col">
                <h2 className="lp-footer-heading" id="lp-contact-heading">
                  {bi('Liên hệ & Hỗ trợ', 'Contact & Support')}
                </h2>
                <div className="lp-contact-list">
                  <div className="lp-contact-actions">
                    <a
                      className="lp-contact-btn lp-contact-email"
                      href="mailto:support@englishup.example"
                      data-assumed="contact"
                    >
                      <SkillIcon skill="mail" size={16} />
                      <span>{bi('Gửi email hỗ trợ', 'Email support')}</span>
                    </a>
                    <a
                      className="lp-contact-btn lp-contact-fb"
                      href="https://www.facebook.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      data-assumed="contact"
                    >
                      <svg
                        className="lp-fb-icon"
                        width={16}
                        height={16}
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47H15.2c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94Z" />
                      </svg>
                      <span>{bi('Liên hệ qua Facebook', 'Contact on Facebook')}</span>
                    </a>
                  </div>
                  <Link className="lp-contact-link" to="/assistant">
                    <SkillIcon skill="assistant" size={15} />
                    <span>{bi('Hỏi đáp cùng Trợ giảng Tom', 'Ask Tutor Tom in-app')}</span>
                  </Link>
                  <p className="lp-contact-loc" data-assumed="contact">
                    <SkillIcon skill="globe" size={14} />
                    <span>
                      {bi(
                        'Khu vực: Quận 1, TP. Hồ Chí Minh',
                        'Location: District 1, Ho Chi Minh City',
                      )}
                    </span>
                  </p>
                </div>
              </div>

              <div className="lp-footer-col">
                <h2 className="lp-footer-heading">{bi('Nội dung trang', 'On this page')}</h2>
                <ul className="lp-footer-links">
                  <li>
                    <a href="#project-curriculum">
                      {bi('Lộ trình 5 thế giới & 6 kỹ năng', '5 worlds & 6 skills')}
                    </a>
                  </li>
                  <li>
                    <a href="#project-ecosystem">
                      {bi('Trợ giảng Tom & Thi nói', 'Tutor Tom & Speaking')}
                    </a>
                  </li>
                  <li>
                    <a href="#project-architecture">
                      {bi('Ngoại tuyến & Đồng bộ dữ liệu', 'Offline & Sync architecture')}
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="lp-footer-meta">
              <span>
                © {new Date().getFullYear()} EnglishUp ·{' '}
                {bi(
                  'Học tiếng Anh song ngữ Việt / Anh',
                  'Bilingual Vietnamese / English learning app',
                )}
              </span>
              <a href="#top">{bi('Lên đầu trang', 'Back to top')}</a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
