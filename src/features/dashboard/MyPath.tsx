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
import { SakuraPetals, StageArt, TrophyMedal } from './PathArt';
import '../../styles/worlds.css';

function MottoBanner({ bi }: { bi: (vi: string, en: string) => string }) {
  return (
    <div className="dash-path-motto" aria-hidden="true">
      <div className="dash-motto-kid">
        <span className="dash-motto-kid-ring">
          <img src="/art/dash-kid.webp" width={72} height={72} alt="" draggable={false} />
        </span>
      </div>
      <p className="dash-motto-copy">
        <span className="dash-motto-lead">{bi('Học hôm nay –', 'Learn today –')}</span>{' '}
        <span className="dash-motto-gold">{bi('Vững tương lai!', 'Shape tomorrow!')}</span>
      </p>
      <div className="dash-motto-cup">
        <TrophyMedal />
      </div>
    </div>
  );
}

/**
 * The learner's scenic learning path on Overview: a sunlit sakura & mountain hero header,
 * frosted emerald spectrum ladder (A1–C2), four illustrated stage cards, progress bar,
 * next stop card, and celebratory footer ribbon.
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
        <div className="dash-path-scene">
          <img
            src="/art/overview-sky.jpg"
            alt=""
            className="dash-path-backdrop"
            aria-hidden="true"
            draggable={false}
          />
          <div className="dash-path-scenery" aria-hidden="true">
            <Scenery theme="meadow" variant={0} />
            <Scenery theme="meadow" variant={1} />
          </div>
          <SakuraPetals />

          <div className="dash-path-head">
            <div className="dash-path-lead">
              <span className="dash-path-emblem" aria-hidden="true">
                <SkillIcon skill="roadmap" size={28} />
              </span>
              <div className="dash-path-text">
                <h2 id="dash-path-title" className="dash-title">
                  {bi('Lộ trình học của bạn: ', 'Your learning path: ')}
                  <span className="dash-path-range">A1 → C2</span>
                </h2>
                <p className="dash-path-sub">
                  <span className="dash-path-sub-dot" aria-hidden="true" />
                  {bi('5 thế giới từ A1 đến C2', '5 worlds from A1 to C2')}
                </p>
              </div>
            </div>
            <Link className="dash-button dash-path-start" to="/roadmap">
              <span>{bi('Khám phá lộ trình', 'Explore the path')}</span>
              <SkillIcon skill="arrow" size={16} />
            </Link>
          </div>

          <div className="dash-path-spectrum">
            <LevelLadder level={null} from="A1" to="C2" />
          </div>
        </div>

        <div className="dash-path-body">
          <ol
            className="dash-legs dash-legs-worlds"
            aria-label={bi('Các chặng hành trình', 'Journey stages')}
          >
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
                    <strong>{bi(...w.name)}</strong>
                    <span className="dash-leg-foot">
                      <span className="dash-leg-bar" aria-hidden="true" style={{ '--leg-pct': 0 } as CSSProperties} />
                      <span className="dash-leg-meta">
                        {bi(`${rm.weeks} tuần`, `${rm.weeks} weeks`)}
                      </span>
                    </span>
                    <span className="dash-leg-art" aria-hidden="true">
                      <StageArt variant={idx} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>

          <div className="dash-path-foot">
            <div className="dash-path-bar">
              <progress value={0} max={100} aria-label={bi('Tiến độ lộ trình', 'Path progress')} />
              <span>{bi('Chưa chọn lộ trình', 'No path selected')}</span>
            </div>
            <div className="dash-path-next" data-leg="0">
              <Link to="/roadmap">
                {bi('Mở bản đồ lộ trình', 'Open roadmap')}
                <SkillIcon skill="arrow" size={16} />
              </Link>
            </div>
          </div>

          <MottoBanner bi={bi} />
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
      firstWeek,
      lastWeek,
      state,
      pct,
      targetNodeId: targetNode?.id ?? 'd1',
    };
  });

  const activeStageIndex = next?.stage ?? (stages.length > 0 ? stages.length - 1 : 0);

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
          `${next.questions} câu hỏi · Tuần ${next.week}`,
          `${next.questions} questions · Week ${next.week}`,
        );

  return (
    <section
      className="dash-card dash-path is-hero"
      data-world={world.theme}
      aria-labelledby="dash-path-title"
    >
      <div className="dash-path-scene">
        <img
          src="/art/overview-sky.jpg"
          alt=""
          className="dash-path-backdrop"
          aria-hidden="true"
          draggable={false}
        />
        <div className="dash-path-scenery" aria-hidden="true">
          <Scenery theme={world.theme} variant={0} />
          <Scenery theme={world.theme} variant={1} />
        </div>
        <SakuraPetals />

        <div className="dash-path-head">
          <div className="dash-path-lead">
            <span className="dash-path-emblem" aria-hidden="true">
              <GateIcon theme={world.theme} size={30} />
            </span>
            <div className="dash-path-text">
              <h2 id="dash-path-title" className="dash-title">
                {bi('Lộ trình của bạn', 'Your path')}:{' '}
                <span className="dash-path-range">
                  {path.from} → {path.to}
                </span>
              </h2>
              <p className="dash-path-sub">
                <span className="dash-path-sub-dot" aria-hidden="true" />
                {bi(`Thế giới ${world.number}`, `World ${world.number}`)}: {bi(...world.name)} ·{' '}
                {bi(`${path.weeks} tuần`, `${path.weeks} weeks`)}
              </p>
            </div>
          </div>
          <Link className="dash-button dash-path-start" to={`/roadmap?path=${path.id}`}>
            <SkillIcon skill="bolt" size={16} />
            <span>
              {!next
                ? bi('Xem lại lộ trình', 'Review the path')
                : started
                  ? bi('Tiếp tục lộ trình', 'Continue the path')
                  : bi('Bắt đầu lộ trình', 'Start the path')}
            </span>
            <SkillIcon skill="arrow" size={16} />
          </Link>
        </div>

        <div className="dash-path-spectrum">
          <div className="dash-path-assess">
            <p className="dash-path-assess-badge">
              <SkillIcon skill="calendar" size={15} />
              <span>
                {bi('Đầu vào', 'Level')}:{' '}
                <strong>{placement.level ?? bi('Dưới A1', 'Below A1')}</strong> ·{' '}
                {bi(`${placement.score}/100 điểm`, `${placement.score}/100 pts`)}
              </span>
            </p>
            {onboarding && (
              <div className="dash-path-tags">
                <span>
                  <SkillIcon skill="chart" size={13} />
                  {purposeLabels[onboarding.purpose]}
                </span>
                <span>
                  <SkillIcon skill="globe" size={13} />
                  {selfLevelLabels[onboarding.selfLevel]}
                </span>
                <span>
                  <SkillIcon skill="clock" size={13} />
                  {bi(`${onboarding.dailyMinutes} phút/ngày`, `${onboarding.dailyMinutes} min/day`)}
                </span>
              </div>
            )}
          </div>

          <LevelLadder level={placement.level} from={path.from} to={path.to} />
        </div>
      </div>

      <div className="dash-path-body">
        {stages.length > 0 && (
          <ol className="dash-legs" aria-label={bi('Các chặng hành trình', 'Journey stages')}>
            {stages.map(
              ({
                stage,
                stageIndex,
                daysTotal,
                daysDone,
                firstWeek,
                lastWeek,
                state,
                pct,
                targetNodeId,
              }) => {
                const weeksText =
                  firstWeek === lastWeek
                    ? bi(`Tuần ${firstWeek}`, `Wk ${firstWeek}`)
                    : bi(`Tuần ${firstWeek}–${lastWeek}`, `Wks ${firstWeek}–${lastWeek}`);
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
                        <span className="dash-leg-week">
                          {bi(`Chặng ${stageIndex + 1}`, `Stage ${stageIndex + 1}`)} · {weeksText}
                        </span>
                        {state === 'current' && (
                          <span className="dash-leg-now">{bi('Hiện tại', 'Here')}</span>
                        )}
                        {state === 'done' && (
                          <span className="dash-leg-now is-done">{bi('Xong', 'Done')}</span>
                        )}
                      </span>

                      <strong>{bi(stage.title.vi, stage.title.en)}</strong>

                      <span className="dash-leg-foot">
                        <span
                          className="dash-leg-bar"
                          aria-hidden="true"
                          style={{ '--leg-pct': pct / 100 } as CSSProperties}
                        />
                        <span className="dash-leg-meta">
                          {bi(`${daysDone}/${daysTotal} ngày`, `${daysDone}/${daysTotal} days`)}
                        </span>
                      </span>

                      <span className="dash-leg-art" aria-hidden="true">
                        <StageArt variant={stageIndex} />
                      </span>
                    </Link>
                  </li>
                );
              },
            )}
          </ol>
        )}

        <div className="dash-path-foot">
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
          <div className="dash-path-next" data-leg={activeStageIndex % 5}>
            {next ? (
              <>
                <small>
                  <SkillIcon skill="goal" size={13} />
                  <span>
                    {bi(...world.name)} · {nextName}
                  </span>
                </small>
                <span>{nextText}</span>
                {lockedNext ? (
                  <Link className="dash-path-next-cta" to="/login?next=/roadmap">
                    <SkillIcon skill="lock" size={15} />
                    {bi('Đăng nhập để học tiếp', 'Sign in to continue')}
                  </Link>
                ) : (
                  <Link
                    className="dash-path-next-cta"
                    to={`/roadmap?path=${path.id}&node=${next.id}`}
                  >
                    <span>
                      {!email && next.type === 'day' && next.number === 1
                        ? bi('Học thử Ngày 1', 'Try Day 1')
                        : next.type === 'gate'
                          ? bi(`Vào ${nextName.toLowerCase()}`, `Enter the ${nextName.toLowerCase()}`)
                          : bi(`Học ${nextName}`, `Start ${nextName}`)}
                    </span>
                    <SkillIcon skill="arrow" size={15} />
                  </Link>
                )}
              </>
            ) : (
              <span>{bi('Đã xong lộ trình!', 'Path finished!')}</span>
            )}
          </div>
        </div>

        <MottoBanner bi={bi} />
      </div>
    </section>
  );
}
