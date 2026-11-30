import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/store';
import { useAuth } from '../../services/auth';
import { useT, useBi } from '../../i18n';
import { Notice, useLive } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { db } from '../../services/storage';
import { getProgress, skills } from '../../services/progress';
import { recommend, type Reason } from '../../services/recommend';
import type { Skill } from '../../data/schema';
import {
  vocabulary,
  listenings,
  readings,
  speakingPrompts,
  writingPrompts,
  structures,
  roadmaps,
} from '../../data/content';
import { nextTask, targets, type Task } from '../roadmap/targets';
import { roadmapFor } from '../../services/placement';
import '../../styles/dashboard.css';

/** Home as a route map: today's stops first, then every skill line, then the week. */
export default function Dashboard() {
  const t = useT();
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const refresh = useApp((s) => s.refresh);
  const email = useAuth((state) => state.email);
  const { value: attempts = [], error } = useLive(() =>
    db.attempts
      .orderBy('timestamp')
      .reverse()
      .filter((a) => (a.learningLanguage ?? 'en') === 'en')
      .toArray(),
  );
  const { value: reviews = [] } = useLive(() => db.reviews.toArray());
  const { value: custom = [] } = useLive(() => db.words.toArray());
  const progress = useMemo(() => getProgress(attempts), [attempts]);
  const dueCards = useMemo(() => {
    if (reviews.length === 0) return 0;
    const now = Date.now();
    const dueIds = new Set<string>();
    for (const review of reviews) {
      if (review.due <= now) dueIds.add(review.id);
    }
    if (dueIds.size === 0) return 0;
    let count = 0;
    for (const word of vocabulary) {
      if (dueIds.has(word.id)) count++;
    }
    for (const word of custom) {
      if (dueIds.has(word.id)) count++;
    }
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviews, custom, refresh]);
  const plan = useMemo(() => recommend(attempts, dueCards), [attempts, dueCards]);
  const next = useMemo(
    () => plan.find((step) => !progress.todaySkills.has(step.skill)),
    [plan, progress],
  );
  const minutes = Math.floor(progress.todaySeconds / 60);
  const percent = Math.min(
    100,
    Math.round((progress.todaySeconds / (settings.dailyGoal * 60)) * 100),
  );
  const weekMax = Math.max(60, ...progress.week.map((w) => w.seconds));
  const weekMinutes = Math.round(progress.week.reduce((sum, w) => sum + w.seconds, 0) / 60);
  const date = new Date().toLocaleDateString(settings.language === 'vi' ? 'vi-VN' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const why = (reason: Reason) => {
    switch (reason.kind) {
      case 'due':
        return bi(
          `${reason.cards} thẻ đã đến hạn ôn`,
          `${reason.cards} ${reason.cards === 1 ? 'card' : 'cards'} due for review`,
        );
      case 'new':
        return bi('Bạn chưa thử kỹ năng này', 'You have not tried this skill yet');
      case 'weak':
        return bi(
          `Điểm gần đây ${reason.average}% — luyện thêm sẽ tiến bộ`,
          `Recent score ${reason.average}% — more practice will help`,
        );
      case 'stale':
        return bi(`${reason.days} ngày chưa luyện`, `Not practised for ${reason.days} days`);
      case 'keep':
        return bi(`Giữ phong độ ${reason.average}%`, `Keep up your ${reason.average}%`);
    }
  };

  const lineFacts: Record<Skill, string> = {
    vocabulary: bi(`${vocabulary.length} từ`, `${vocabulary.length} words`),
    listening: bi(`${listenings.length} bài`, `${listenings.length} lessons`),
    speaking: bi(`${speakingPrompts.length} đề`, `${speakingPrompts.length} prompts`),
    reading: bi(`${readings.length} bài`, `${readings.length} passages`),
    writing: bi(`${writingPrompts.length} đề`, `${writingPrompts.length} prompts`),
    grammar: bi(`${structures.length} mẫu`, `${structures.length} patterns`),
  };

  return (
    <div className="home">
      <div className="home-banner">
        <BannerArt />
        <header className="home-head">
          <div className="home-head-main">
            {/* Tutor Tom keeps the learner company from the first glance. */}
            <span className="home-tom" aria-hidden="true">
              <img src="/tutor/tom-avatar.webp" width={56} height={56} alt="" draggable={false} />
            </span>
            <div>
              <h1>{bi('Hôm nay', 'Today')}</h1>
              <p className="home-date">{date}</p>
            </div>
          </div>
          <div className="home-signs">
            <p className="sign-plate streak">
              <SkillIcon skill="streak" size={18} />
              <span>
                <strong>{progress.streak}</strong> {bi('ngày liên tiếp', 'day streak')}
              </span>
            </p>
            <p className="sign-plate goal">
              <SkillIcon skill="goal" size={18} />
              <span>
                <strong>{minutes}</strong>/{settings.dailyGoal} {t('minutes')}
              </span>
              <progress value={percent} max={100} aria-label={t('daily')} />
            </p>
          </div>
        </header>

        <MyPath />
      </div>

      <section className="panel route" aria-labelledby="route-title">
        <div className="route-head">
          <h2 id="route-title">
            <SkillIcon skill="chart" size={22} />
            {t('dailyPlan')}
          </h2>
          <span className="route-summary">
            {bi(
              `${progress.todaySkills.size}/${plan.length} bước hôm nay`,
              `${progress.todaySkills.size}/${plan.length} steps today`,
            )}
          </span>
        </div>
        <ol className="route-stops">
          {plan.map((step) => {
            const done = progress.todaySkills.has(step.skill);
            const current = step === next;
            const locked = !email && step.skill !== 'vocabulary';
            return (
              <li
                key={step.skill}
                data-skill={step.skill}
                className={done ? 'route-stop done' : current ? 'route-stop next' : 'route-stop'}
              >
                <span className="route-dot" aria-hidden="true">
                  {done && <SkillIcon skill="check" size={14} />}
                </span>
                <Link to={`/${step.skill}`} aria-current={current ? 'step' : undefined}>
                  <span className="line-tile" aria-hidden="true">
                    <SkillIcon skill={step.skill} />
                  </span>
                  <span className="route-text">
                    <strong>{t(step.skill)}</strong>
                    <small>
                      {done ? bi('Đã xong hôm nay', 'Done today') : why(step.reason)} ·{' '}
                      {step.minutes} {t('minutes')}
                      {locked ? ` · ${bi('Cần đăng nhập', 'Sign in required')}` : ''}
                    </small>
                  </span>
                  {(done || current || locked) && (
                    <span className="route-mark" aria-hidden="true">
                      <SkillIcon skill={locked ? 'lock' : done ? 'check' : 'arrow'} size={16} />
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        <div className="route-foot">
          {next ? (
            <Link className="button primary" to={`/${next.skill}`}>
              <SkillIcon skill="play" size={18} />
              {bi('Bắt đầu', 'Start')}: {t(next.skill)}
              <SkillIcon skill="arrow" size={18} />
            </Link>
          ) : (
            <p className="route-done">
              <SkillIcon skill="check" size={18} />
              {bi('Xong kế hoạch hôm nay', 'Today’s plan is done')}
            </p>
          )}
        </div>
      </section>

      <div className="home-grid">
        <section className="panel home-skills" aria-labelledby="lines-title">
          <div className="panel-head">
            <h2 id="lines-title">
              <SkillIcon skill="achievements" size={22} />
              {bi('Kỹ năng', 'Skills')}
            </h2>
          </div>
          <ul className="line-list">
            {skills.map((skill) => {
              const stats = progress.perSkill.find((p) => p.skill === skill)!;
              const unlocked = Boolean(email) || skill === 'vocabulary';
              return (
                <li key={skill} data-skill={skill}>
                  <Link to={`/${skill}`}>
                    <span className="line-tile" aria-hidden="true">
                      <SkillIcon skill={skill} />
                    </span>
                    <span className="line-name">
                      <strong>{t(skill)}</strong>
                      <small>{lineFacts[skill]}</small>
                      {unlocked && (
                        <span className="line-meter" aria-hidden="true">
                          <i style={{ width: `${stats.average}%` }} />
                        </span>
                      )}
                    </span>
                    <span className="line-score">
                      {!unlocked ? (
                        <small className="lock-chip">
                          <SkillIcon skill="lock" size={12} />
                          {bi('Đăng nhập', 'Sign in')}
                        </small>
                      ) : (
                        <strong>{stats.average}%</strong>
                      )}
                    </span>
                    <SkillIcon skill="chevron" size={18} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="home-side">
          <section className="panel" aria-labelledby="week-title">
            <div className="panel-head">
              <h2 id="week-title">
                <SkillIcon skill="calendar" size={22} />
                {bi('Tuần này', 'This week')}
              </h2>
              <span className="muted">
                {weekMinutes} {t('minutes')}
              </span>
            </div>
            <div
              className="week-bars"
              role="img"
              aria-label={progress.week
                .map(
                  (w) =>
                    `${new Date(w.time).toLocaleDateString(settings.language)}: ${Math.round(w.seconds / 60)} ${t('minutes')}`,
                )
                .join(', ')}
            >
              {progress.week.map((w, i) => (
                <div key={w.key} className={i === 6 ? 'today' : undefined}>
                  <span>
                    <i style={{ height: `${Math.max(6, (w.seconds / weekMax) * 100)}%` }} />
                  </span>
                  <small>
                    {new Date(w.time).toLocaleDateString(settings.language, { weekday: 'narrow' })}
                  </small>
                </div>
              ))}
            </div>
          </section>

          <section className="panel" aria-labelledby="recent-title">
            <h2 id="recent-title">
              <SkillIcon skill="star" size={22} />
              {t('recent')}
            </h2>
            {attempts.length ? (
              <ul className="recent-list">
                {attempts.slice(0, 5).map((a) => (
                  <li key={a.id} data-skill={a.skill}>
                    <span className="line-tile small" aria-hidden="true">
                      <SkillIcon skill={a.skill} size={16} />
                    </span>
                    <span className="recent-text">
                      <strong>{a.label}</strong>
                      <small>
                        {new Date(a.timestamp).toLocaleString(settings.language, {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </small>
                    </span>
                    <span className="badge">{Math.round(a.score)}%</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">{t('noActivity')}</p>
            )}
            {error && <Notice error>{error}</Notice>}
          </section>

          <section className="panel home-shortcuts" aria-labelledby="shortcuts-title">
            <h2 id="shortcuts-title">
              <SkillIcon skill="bolt" size={20} />
              {bi('Truy cập nhanh', 'Quick actions')}
            </h2>
            <div className="shortcut-links">
              <Link to="/game" className="shortcut-item" data-skill="game">
                <span className="line-tile small" aria-hidden="true">
                  <SkillIcon skill="game" size={16} />
                </span>
                <span>
                  <strong>{t('game')}</strong>
                </span>
                <SkillIcon skill={!email ? 'lock' : 'chevron'} size={16} />
              </Link>
              <Link to="/assistant" className="shortcut-item" data-skill="assistant">
                <span className="line-tile small" aria-hidden="true">
                  <SkillIcon skill="assistant" size={16} />
                </span>
                <span>
                  <strong>{t('assistant')}</strong>
                </span>
                <SkillIcon skill={!email ? 'lock' : 'chevron'} size={16} />
              </Link>
              <Link to="/roadmap" className="shortcut-item" data-skill="roadmap">
                <span className="line-tile small" aria-hidden="true">
                  <SkillIcon skill="roadmap" size={16} />
                </span>
                <span>
                  <strong>{t('roadmap')}</strong>
                </span>
                <SkillIcon skill="chevron" size={16} />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/** Behind the banner: soft waves, a dashed glowing curve and two aurora glows, as on the sign-in page. */
function BannerArt() {
  return (
    <svg
      className="home-banner-art"
      aria-hidden="true"
      viewBox="0 0 1200 360"
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
    >
      <defs>
        <radialGradient id="home-glow-amber" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="home-glow-teal" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="1030" cy="40" rx="260" ry="170" fill="url(#home-glow-amber)" />
      <ellipse cx="160" cy="340" rx="300" ry="180" fill="url(#home-glow-teal)" />
      <path
        d="M0 250 C 180 200, 320 300, 520 250 S 860 170, 1200 230 L 1200 360 L 0 360 Z"
        fill="rgba(255,255,255,0.06)"
      />
      <path
        d="M0 300 C 220 260, 420 340, 640 300 S 980 240, 1200 290 L 1200 360 L 0 360 Z"
        fill="rgba(255,255,255,0.05)"
      />
      <path
        d="M-20 120 C 220 40, 420 200, 660 120 S 1000 30, 1220 110"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="2"
        strokeDasharray="6 10"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The learner's own path, set by the level test: their level, progress and the next task. */
function MyPath() {
  const bi = useBi();
  const navigate = useNavigate();
  const { settings, filter } = useApp();
  const email = useAuth((state) => state.email);
  if (!settings.placement) return null;
  // Results from before the test picked a path fall back to the path the level suggests.
  const id = settings.roadmap?.id ?? roadmapFor(settings.placement.level);
  const path = roadmaps.find((r) => r.id === id);
  if (!path) return null;
  const done = settings.roadmap?.done[path.id] ?? [];
  const total = path.stages.reduce((sum, stage) => sum + stage.tasks.length, 0);
  const finished = path.stages.flatMap((s) => s.tasks).filter((t) => done.includes(t.id)).length;
  const next = nextTask(path, done);
  const firstTask = path.stages[0]?.tasks[0];
  const lockedNext = Boolean(next && !email && firstTask && next.id !== firstTask.id);
  const onboarding = settings.onboarding;
  const purposeLabels = {
    communication: bi('Giao tiếp & du lịch', 'Speaking & travel'),
    work: bi('Công việc & sự nghiệp', 'Work & career'),
    exam: bi('Học tập & chứng chỉ', 'Study & exams'),
    personal: bi('Phát triển bản thân', 'Personal growth'),
  } as const;
  const selfLevelLabels = {
    beginner: bi('Mới bắt đầu', 'Beginner'),
    basic: bi('Nền tảng cơ bản', 'Basic'),
    intermediate: bi('Trung cấp', 'Intermediate'),
    advanced: bi('Khá tốt', 'Upper'),
  } as const;
  const open = (task: Task) => {
    // Practice pages share the level filter, so the lesson list opens at the task's level.
    filter(task.level, 'all');
    navigate(targets[task.skill].path(task));
  };
  return (
    <section className="panel my-path" aria-labelledby="my-path-title">
      <div className="my-path-level">
        <span>{bi('Trình độ', 'Level')}</span>
        <strong>{settings.placement.level ?? bi('Dưới A1', 'Below A1')}</strong>
      </div>
      <div className="my-path-text">
        <h2 id="my-path-title">
          {bi('Lộ trình của bạn', 'Your path')}: {path.from} → {path.to}
        </h2>
        {onboarding && (
          <div className="my-path-profile">
            <span className="pill">{purposeLabels[onboarding.purpose]}</span>
            <span className="pill">{selfLevelLabels[onboarding.selfLevel]}</span>
            <span className="pill">
              {bi(`${onboarding.dailyMinutes} phút/ngày`, `${onboarding.dailyMinutes} min/day`)}
            </span>
          </div>
        )}
        <div className="my-path-bar">
          <progress
            value={finished}
            max={total}
            aria-label={bi('Tiến độ lộ trình', 'Path progress')}
          />
          <span>{bi(`${finished}/${total} nhiệm vụ`, `${finished} of ${total} tasks`)}</span>
        </div>
      </div>
      <div className="my-path-next">
        {next ? (
          <>
            <small>{bi('Nhiệm vụ tiếp theo', 'Next task')}</small>
            <span>{bi(next.vi, next.en)}</span>
            {lockedNext ? (
              <Link className="button primary" to="/login?next=/roadmap">
                <SkillIcon skill="lock" size={16} />
                {bi('Đăng nhập để học tiếp', 'Sign in to continue')}
              </Link>
            ) : (
              <button type="button" className="primary" onClick={() => open(next)}>
                {!email
                  ? bi('Học thử bài đầu tiên', 'Try first lesson')
                  : bi('Làm ngay', 'Start now')}
                <SkillIcon skill="arrow" size={16} />
              </button>
            )}
          </>
        ) : (
          <span>{bi('Bạn đã xong lộ trình này!', 'You have finished this path!')}</span>
        )}
        <Link to={`/roadmap?path=${path.id}`}>{bi('Xem cả lộ trình', 'See the whole path')}</Link>
      </div>
    </section>
  );
}
