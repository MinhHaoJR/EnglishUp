import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import { roadmaps } from '../../data/content';
import { topicVi, useBi } from '../../i18n';
import { useAuth } from '../../services/auth';
import { roadmapFor } from '../../services/placement';
import { LevelLadder } from '../roadmap/LevelLadder';
import { useJourney } from '../roadmap/useJourney';
import { GateIcon, Scenery, worldOf } from '../roadmap/worlds';
import '../../styles/worlds.css';

/**
 * The learner's scenic learning path on Overview: a world-themed expedition banner,
 * the harmonious A1–C2 milestone spectrum, multi-stage journey legs, progress bar,
 * and the next stop waiting ahead.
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
      <section
        className="dash-card dash-path is-hero is-starter"
        data-world="meadow"
        aria-labelledby="dash-path-title"
      >
        <div className="dash-path-head">
          <div className="dash-path-scenery" aria-hidden="true">
            <Scenery theme="meadow" variant={0} />
            <Scenery theme="meadow" variant={1} />
          </div>
          <div className="dash-path-lead">
            <span className="dash-path-emblem" aria-hidden="true">
              <SkillIcon skill="roadmap" size={26} />
            </span>
            <div className="dash-path-text">
              <span className="dash-path-kicker">
                {bi('Hành trình 5 thế giới', '5-World learning expedition')}
              </span>
              <h2 id="dash-path-title" className="dash-title">
                {bi('Lộ trình học của bạn: A1 → C2', 'Your learning path: A1 → C2')}
              </h2>
              <p className="dash-path-sub">
                {bi(
                  'Đi qua từng vùng đất theo ngày học, chinh phục cửa ải tuần và vươn tới đỉnh thành thạo.',
                  'Travel through themed worlds day by day, clear weekly gates, and reach mastery.',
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

          <div className="dash-stages">
            <div className="dash-stages-head">
              <h3>{bi('Bản đồ 5 chặng thế giới', 'Five-world expedition map')}</h3>
              <span>
                {bi(
                  'Chọn điểm xuất phát hoặc làm đánh giá đầu vào',
                  'Pick a starting world or take a check',
                )}
              </span>
            </div>
            <ol className="dash-legs dash-legs-worlds">
              {roadmaps.map((rm, idx) => {
                const w = worldOf(rm.id);
                return (
                  <li key={rm.id} className="dash-leg" data-world={w.theme} data-leg={idx % 5}>
                    <Link
                      to={`/roadmap?path=${rm.id}`}
                      aria-label={bi(
                        `Chặng ${idx + 1}: ${w.name[0]} (${rm.from} đến ${rm.to})`,
                        `World ${idx + 1}: ${w.name[1]} (${rm.from} to ${rm.to})`,
                      )}
                    >
                      <span className="dash-leg-top">
                        <span className="dash-leg-pin" aria-hidden="true">
                          <GateIcon theme={w.theme} size={18} />
                        </span>
                        <span className="dash-leg-week">
                          {rm.from} → {rm.to}
                        </span>
                      </span>
                      <span className="dash-leg-eyebrow">
                        {bi(`Thế giới ${w.number}`, `World ${w.number}`)}
                      </span>
                      <strong>{bi(...w.name)}</strong>
                      <p>{bi(...w.scene)}</p>
                      <span className="dash-leg-meta">
                        {bi(
                          `${rm.weeks} tuần · ${rm.stages.length} chặng`,
                          `${rm.weeks} wks · ${rm.stages.length} legs`,
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>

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
            <div className="dash-path-next" data-leg="0">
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

  const stages = path.stages.map((stage, stageIndex) => {
    const nodes = journey.nodes.filter((n) => n.stage === stageIndex);
    const days = nodes.filter((n) => n.type === 'day');
    const gates = nodes.filter((n) => n.type === 'gate');
    const daysDone = days.filter((n) => progress.state(n) === 'done').length;
    const gatesDone = gates.filter((n) => progress.state(n) === 'done').length;
    const firstWeek = days[0]?.week ?? 1;
    const lastWeek = days[days.length - 1]?.week ?? firstWeek;
    const done = nodes.length > 0 && daysDone === days.length && gatesDone === gates.length;
    const active = Boolean(next && next.stage === stageIndex);
    const state = done ? 'done' : active ? 'current' : 'ahead';
    const pct = nodes.length ? Math.round(((daysDone + gatesDone) / nodes.length) * 100) : 0;
    const targetNode = active && next ? next : nodes[0];
    return {
      stage,
      stageIndex,
      daysTotal: days.length,
      daysDone,
      gatesTotal: gates.length,
      gatesDone,
      firstWeek,
      lastWeek,
      state,
      pct,
      targetNodeId: targetNode?.id ?? 'd1',
    };
  });

  const activeStageIndex = next?.stage ?? (stages.length > 0 ? stages.length - 1 : 0);
  const overallShare = journey.days > 0 ? Math.round((progress.daysDone / journey.days) * 100) : 0;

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
    <section
      className="dash-card dash-path is-hero"
      data-world={world.theme}
      aria-labelledby="dash-path-title"
    >
      <div className="dash-path-head">
        <div className="dash-path-scenery" aria-hidden="true">
          <Scenery theme={world.theme} variant={0} />
          <Scenery theme={world.theme} variant={1} />
        </div>
        <div className="dash-path-lead">
          <span className="dash-path-emblem" aria-hidden="true">
            <GateIcon theme={world.theme} size={30} />
          </span>
          <div className="dash-path-text">
            <span className="dash-path-kicker">
              {bi(`Hành trình Thế giới ${world.number}`, `World ${world.number} Expedition`)}
            </span>
            <h2 id="dash-path-title" className="dash-title">
              {bi('Lộ trình của bạn', 'Your path')}: {path.from} → {path.to}
            </h2>
            <p className="dash-path-sub">
              {bi(...world.name)} · {bi(...world.scene)} ·{' '}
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

        <div className="dash-path-ladder-wrap">
          <LevelLadder level={placement.level} from={path.from} to={path.to} />
        </div>

        {stages.length > 0 && (
          <div className="dash-stages">
            <div className="dash-stages-head">
              <h3>{bi('Hành trình qua từng chặng', 'Your journey stage by stage')}</h3>
              <span>
                {next
                  ? bi(
                      `Đang ở Chặng ${activeStageIndex + 1}/${stages.length}`,
                      `Stage ${activeStageIndex + 1} of ${stages.length}`,
                    )
                  : bi(
                      `Đã hoàn thành ${stages.length}/${stages.length} chặng`,
                      `All ${stages.length} stages done`,
                    )}
              </span>
            </div>
            <ol className="dash-legs" aria-label={bi('Các chặng hành trình', 'Journey stages')}>
              {stages.map(
                ({
                  stage,
                  stageIndex,
                  daysTotal,
                  daysDone,
                  gatesTotal,
                  gatesDone,
                  firstWeek,
                  lastWeek,
                  state,
                  pct,
                  targetNodeId,
                }) => {
                  const weeksText =
                    firstWeek === lastWeek
                      ? bi(`Tuần ${firstWeek}`, `Week ${firstWeek}`)
                      : bi(`Tuần ${firstWeek}–${lastWeek}`, `Weeks ${firstWeek}–${lastWeek}`);
                  return (
                    <li
                      key={stage.id}
                      className="dash-leg"
                      data-leg={stageIndex % 5}
                      data-stage-state={state}
                    >
                      <Link
                        to={`/roadmap?path=${path.id}&node=${targetNodeId}`}
                        aria-label={bi(
                          `Chặng ${stageIndex + 1}: ${stage.title.vi} (${weeksText})`,
                          `Stage ${stageIndex + 1}: ${stage.title.en} (${weeksText})`,
                        )}
                      >
                        <span className="dash-leg-top">
                          <span className="dash-leg-pin" aria-hidden="true">
                            {state === 'done' ? (
                              <SkillIcon skill="check" size={14} />
                            ) : state === 'current' ? (
                              <img
                                src="/tutor/tom-avatar.webp"
                                width={22}
                                height={22}
                                alt=""
                                draggable={false}
                              />
                            ) : (
                              stageIndex + 1
                            )}
                          </span>
                          <span className="dash-leg-week">{weeksText}</span>
                          {state === 'current' && (
                            <span className="dash-leg-now">{bi('Hiện tại', 'Here')}</span>
                          )}
                          {state === 'done' && (
                            <span className="dash-leg-now is-done">{bi('Xong', 'Done')}</span>
                          )}
                        </span>

                        <span className="dash-leg-eyebrow">
                          {bi(`Chặng ${stageIndex + 1}`, `Stage ${stageIndex + 1}`)}
                        </span>
                        <strong>{bi(stage.title.vi, stage.title.en)}</strong>
                        <p>{bi(stage.goal.vi, stage.goal.en)}</p>

                        <span className="dash-leg-foot">
                          <span
                            className="dash-leg-bar"
                            aria-hidden="true"
                            style={{ '--leg-pct': pct / 100 } as CSSProperties}
                          />
                          <span className="dash-leg-meta">
                            {bi(
                              `${daysDone}/${daysTotal} ngày · ${gatesDone}/${gatesTotal} cửa`,
                              `${daysDone}/${daysTotal}d · ${gatesDone}/${gatesTotal}g`,
                            )}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                },
              )}
            </ol>
          </div>
        )}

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
            <p className="dash-path-tip">
              {next
                ? bi(
                    `Tiến độ tổng chặng đường: ${overallShare}% · Vượt qua ${journey.gates} cửa ải tuần để mở khóa toàn bộ thế giới ${world.name[0]}.`,
                    `Overall expedition: ${overallShare}% · Clear ${journey.gates} weekly gates to complete ${world.name[1]}.`,
                  )
                : bi(
                    `Tuyệt vời! Bạn đã hoàn tất 100% hành trình ${world.name[0]}.`,
                    `Awesome! You completed 100% of ${world.name[1]}.`,
                  )}
            </p>
          </div>
          <div className="dash-path-next" data-leg={activeStageIndex % 5}>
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
