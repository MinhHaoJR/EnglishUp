import { Link } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import { roadmaps } from '../../data/content';
import { topicVi, useBi } from '../../i18n';
import { useAuth } from '../../services/auth';
import { roadmapFor } from '../../services/placement';
import { LevelLadder } from '../roadmap/LevelLadder';
import { useJourney } from '../roadmap/useJourney';
import { GateIcon, worldOf } from '../roadmap/worlds';

/**
 * The learner's own path, chosen by the level check: the levels from A1 to C2 with theirs marked,
 * a button into the path on the map, the days and gates cleared, and the next stop.
 */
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
  const placement = settings.placement;
  if (!placement || !path || !journey || !progress) {
    return (
      <section className="dash-card dash-path is-hero is-starter" aria-labelledby="dash-path-title">
        <div className="dash-path-head">
          <div className="dash-path-lead">
            <span className="dash-path-emblem" aria-hidden="true">
              <SkillIcon skill="roadmap" size={26} />
            </span>
            <div className="dash-path-text">
              <span className="dash-path-kicker">
                {bi('Trọng tâm học tập', 'Primary learning track')}
              </span>
              <h2 id="dash-path-title" className="dash-title">
                {bi('Lộ trình học của bạn: A1 → C2', 'Your learning path: A1 → C2')}
              </h2>
              <p className="dash-path-sub">
                {bi(
                  'Theo từng ngày học, vượt cửa ải tuần và chinh phục cấp độ mục tiêu của bạn.',
                  'Follow daily milestones, clear weekly gates, and advance toward your target level.',
                )}
              </p>
            </div>
          </div>
          <Link className="dash-button dash-path-start" to="/roadmap">
            {bi('Khám phá lộ trình', 'Explore the path')}
            <SkillIcon skill="arrow" size={16} />
          </Link>
        </div>

        <div className="dash-path-body">
          <LevelLadder level={null} from="A1" to="C2" />
          <div className="dash-path-foot">
            <div className="dash-path-progress-wrap">
              <div className="dash-path-bar">
                <progress
                  value={0}
                  max={100}
                  aria-label={bi('Tiến độ lộ trình', 'Path progress')}
                />
                <span>{bi('Chưa chọn chặng', 'No path selected yet')}</span>
              </div>
              <p className="dash-path-tip">
                {bi(
                  'Làm bài kiểm tra đầu vào hoặc chọn chặng A1–C2 phù hợp để hệ thống lên lịch từng ngày cho bạn.',
                  'Take a quick placement check or pick an A1–C2 stage to unlock daily guided stops.',
                )}
              </p>
            </div>
            <div className="dash-path-next">
              <small>{bi('Gợi ý bắt đầu', 'Suggested first step')}</small>
              <span>
                {bi(
                  'Kiểm tra nhanh trình độ hoặc mở bản đồ lộ trình',
                  'Take a quick level check or browse the roadmap',
                )}
              </span>
              <Link to="/roadmap">
                {bi('Mở bản đồ lộ trình', 'Open roadmap')}
                <SkillIcon skill="arrow" size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }
  const world = worldOf(path.id);
  const next = progress.current;
  const started = progress.daysDone > 0 || progress.gatesPassed > 0;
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
    <section className="dash-card dash-path is-hero" aria-labelledby="dash-path-title">
      <div className="dash-path-head">
        <div className="dash-path-lead">
          <span className="dash-path-emblem" aria-hidden="true">
            <GateIcon theme={world.theme} size={28} />
          </span>
          <div className="dash-path-text">
            <span className="dash-path-kicker">
              {bi('Lộ trình học trọng tâm', 'Primary learning roadmap')}
            </span>
            <h2 id="dash-path-title" className="dash-title">
              {bi('Lộ trình của bạn', 'Your path')}: {path.from} → {path.to}
            </h2>
            <p className="dash-path-sub">
              {bi(`Thế giới ${world.number}`, `World ${world.number}`)}: {bi(...world.name)} ·{' '}
              {bi(`${path.weeks} tuần`, `${path.weeks} weeks`)}
            </p>
          </div>
        </div>
        <Link className="dash-button dash-path-start" to={`/roadmap?path=${path.id}`}>
          {!next
            ? bi('Xem lại lộ trình', 'Review the path')
            : started
              ? bi('Tiếp tục lộ trình', 'Continue the path')
              : bi('Bắt đầu lộ trình', 'Start the path')}
          <SkillIcon skill="arrow" size={16} />
        </Link>
      </div>

      <div className="dash-path-body">
        <div className="dash-path-assess">
          <p>
            {bi('Kết quả đánh giá đầu vào', 'Level check result')}:{' '}
            <strong>{placement.level ?? bi('Dưới A1', 'Below A1')}</strong> ·{' '}
            {bi(`${placement.score}/100 điểm`, `${placement.score}/100 points`)}
          </p>
          {onboarding && (
            <div className="dash-path-tags">
              <span>{purposeLabels[onboarding.purpose]}</span>
              <span>{selfLevelLabels[onboarding.selfLevel]}</span>
              <span>
                {bi(`${onboarding.dailyMinutes} phút/ngày`, `${onboarding.dailyMinutes} min/day`)}
              </span>
            </div>
          )}
        </div>

        <LevelLadder level={placement.level} from={path.from} to={path.to} />

        <div className="dash-path-foot">
          <div className="dash-path-progress-wrap">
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
                  <Link to="/login?next=/roadmap">
                    <SkillIcon skill="lock" size={16} />
                    {bi('Đăng nhập để học tiếp', 'Sign in to continue')}
                  </Link>
                ) : (
                  <Link to={`/roadmap?path=${path.id}&node=${next.id}`}>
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
          </div>
        </div>
      </div>
    </section>
  );
}
