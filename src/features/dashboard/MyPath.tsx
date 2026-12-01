import { Link } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import { roadmaps } from '../../data/content';
import { topicVi, useBi } from '../../i18n';
import { useAuth } from '../../services/auth';
import { roadmapFor } from '../../services/placement';
import { useJourney } from '../roadmap/useJourney';
import { worldOf } from '../roadmap/worlds';

/** The learner's own path, set by the level test: their level, days and gates cleared, and the next stop. */
export function MyPath() {
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const email = useAuth((state) => state.email);
  // Results from before the test picked a path fall back to the path the level suggests.
  const id = settings.placement
    ? (settings.roadmap?.id ?? roadmapFor(settings.placement.level))
    : undefined;
  const path = roadmaps.find((r) => r.id === id);
  const { journey, progress } = useJourney(path);
  if (!settings.placement || !path || !journey || !progress) return null;
  const world = worldOf(path.id);
  const next = progress.current;
  // Guests try Day 1; anything after it asks them to sign in, as on the map.
  const lockedNext = Boolean(next && !email && journey.nodes.indexOf(next) > 0);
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
  const nextName = !next
    ? ''
    : next.type === 'day'
      ? bi(`Ngày ${next.number}`, `Day ${next.number}`)
      : next.final
        ? bi('Cửa ải cuối', 'Final gate')
        : bi(`Cửa ải ${next.week}`, `Gate ${next.week}`);
  const nextText = !next
    ? ''
    : next.type === 'day'
      ? next.activities
          .map((a) =>
            a.kind === 'words'
              ? bi(
                  `${a.words.length} từ: ${topicVi[a.topic] ?? a.topic}`,
                  `${a.words.length} words: ${a.topic}`,
                )
              : a.title,
          )
          .join(' · ')
      : bi(
          `${next.questions} câu hỏi về từ của tuần ${next.week}`,
          `${next.questions} questions on week ${next.week}'s words`,
        );
  return (
    <section className="dash-card dash-path" aria-labelledby="dash-path-title">
      <div className="dash-path-level">
        <strong>{settings.placement.level ?? bi('Dưới A1', 'Below A1')}</strong>
        <span>{bi('Trình độ', 'Level')}</span>
      </div>
      <div className="dash-path-text">
        <h2 id="dash-path-title" className="dash-title">
          {bi('Lộ trình của bạn', 'Your path')}: {path.from} → {path.to}
        </h2>
        {onboarding && (
          <div className="dash-path-tags">
            <span>{purposeLabels[onboarding.purpose]}</span>
            <span>{selfLevelLabels[onboarding.selfLevel]}</span>
            <span>
              {bi(`${onboarding.dailyMinutes} phút/ngày`, `${onboarding.dailyMinutes} min/day`)}
            </span>
          </div>
        )}
        <div className="dash-path-bar">
          <progress
            value={progress.daysDone}
            max={journey.days}
            aria-label={bi('Tiến độ lộ trình', 'Path progress')}
          />
          <span>
            {bi(
              `${progress.daysDone}/${journey.days} ngày · ${progress.gatesPassed}/${journey.gates} cửa ải`,
              `${progress.daysDone} of ${journey.days} days · ${progress.gatesPassed} of ${journey.gates} gates`,
            )}
          </span>
        </div>
      </div>
      <div className="dash-path-next">
        {next ? (
          <>
            <small>
              {bi(...world.name)} · {nextName}
            </small>
            <span>{nextText}</span>
            {lockedNext ? (
              <Link className="dash-button" to="/login?next=/roadmap">
                <SkillIcon skill="lock" size={16} />
                {bi('Đăng nhập để học tiếp', 'Sign in to continue')}
              </Link>
            ) : (
              <Link className="dash-button" to={`/roadmap?path=${path.id}&node=${next.id}`}>
                {!email && next.type === 'day' && next.number === 1
                  ? bi('Học thử Ngày 1', 'Try Day 1')
                  : next.type === 'gate'
                    ? bi(`Vào ${nextName.toLowerCase()}`, `Enter the ${nextName.toLowerCase()}`)
                    : bi(`Học ${nextName}`, `Start ${nextName}`)}
                <SkillIcon skill="arrow" size={16} />
              </Link>
            )}
          </>
        ) : (
          <span>{bi('Bạn đã xong lộ trình này!', 'You have finished this path!')}</span>
        )}
        <Link className="dash-path-all" to={`/roadmap?path=${path.id}`}>
          {bi('Xem cả lộ trình', 'See the whole path')}
        </Link>
      </div>
    </section>
  );
}
