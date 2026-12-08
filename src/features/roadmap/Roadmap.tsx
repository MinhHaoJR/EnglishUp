/*
 * Direction contract, learning paths (/roadmap)
 * THESIS: every level step is a world on a game map; the learner walks a winding trail of numbered days
 *   to a gate at the end of each week. It refuses the checklist of stages and ticked tasks.
 * OWN-WORLD: EnglishUp controls and type on five world fields (meadow, bamboo, harbour, snow peaks, star
 *   chart), each with its own palette, node shape, gate landmark and flat geometric scenery.
 * STORY: pick or keep a world, see where you are, open today's words and lesson, beat the week's gate.
 * FIRST VIEWPORT: world tabs, the world's banner with days and gates cleared and "Continue: Day N", then
 *   the map with Tom on the current node and the day's activities in a sticky rail (a sheet on phones).
 * FORM: brief-pinned (game map with gates, a distinct look per level); no roll.
 * FINISH: checked at desktop and phone widths in light and dark, in every world.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../../app/store';
import { Notice, PageTitle } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { roadmaps } from '../../data/content';
import { useBi } from '../../i18n';
import { useAuth } from '../../services/auth';
import type { JourneyNode } from '../../services/journey';
import { roadmapFor } from '../../services/placement';
import { JourneyMap } from './JourneyMap';
import { NodePanel } from './NodePanel';
import { useJourney } from './useJourney';
import { GateIcon, Scenery, worldOf } from './worlds';
import '../../styles/worlds.css';
import '../../styles/roadmap.css';

/** Learning paths from A1 to C2 as five worlds of a game map, day by day and gate by gate. */
export default function Roadmap() {
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.update);
  const refresh = useApp((s) => s.refresh);
  const email = useAuth((state) => state.email);
  const signedIn = Boolean(email);
  const [params, setParams] = useSearchParams();
  const followed = settings.roadmap?.id;
  // The address wins, then the path being followed, then the one the level test points to.
  const suggested = settings.placement ? roadmapFor(settings.placement.level) : undefined;
  const id = params.get('path') ?? followed ?? suggested ?? roadmaps[0]?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const path = useMemo(() => roadmaps.find((r) => r.id === id) ?? roadmaps[0], [id, refresh]);
  const { journey, progress, loading } = useJourney(path);
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get('node'));
  const [sheet, setSheet] = useState(() => Boolean(params.get('node')));

  const title = <PageTitle title={bi('Lộ trình học', 'Learning paths')} />;
  if (!path || !journey || !progress)
    return (
      <>
        {title}
        <Notice>{bi('Chưa có lộ trình nào.', 'There are no learning paths yet.')}</Notice>
      </>
    );

  const world = worldOf(path.id);
  const last = journey.nodes[journey.nodes.length - 1];
  const selected: JourneyNode =
    journey.nodes.find((n) => n.id === selectedId) ?? progress.current ?? last;
  const current = progress.current;
  const share = Math.round((progress.daysDone / journey.days) * 100);
  const nextPath = roadmaps[roadmaps.indexOf(path) + 1];
  const stages = path.stages.map((stage, stageIndex) => {
    const nodes = journey.nodes.filter((n) => n.stage === stageIndex);
    const days = nodes.filter((n) => n.type === 'day');
    const daysDone = days.filter((n) => progress.state(n) === 'done').length;
    const firstWeek = days[0]?.week ?? 1;
    const lastWeek = days[days.length - 1]?.week ?? firstWeek;
    const active = Boolean(current && current.stage === stageIndex);
    const done = nodes.length > 0 && daysDone === days.length;
    return {
      stage,
      stageIndex,
      daysTotal: days.length,
      daysDone,
      firstWeek,
      lastWeek,
      state: done ? 'done' : active ? 'current' : 'ahead',
      firstNode: (active && current ? current : nodes[0]) ?? last,
    };
  });

  function choose(node: JourneyNode) {
    setSelectedId(node.id);
    setSheet(true);
  }

  function goTo(node: JourneyNode) {
    choose(node);
    document
      .querySelector(`[data-node="${node.id}"]`)
      ?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }

  function switchWorld(pathId: string) {
    setParams({ path: pathId });
    setSelectedId(null);
    setSheet(false);
  }

  const status = (pathId: string, weeks: number) =>
    pathId === followed
      ? bi('Đang theo', 'Following')
      : pathId === suggested
        ? bi('Gợi ý cho bạn', 'Suggested')
        : bi(`${weeks} tuần`, `${weeks} weeks`);

  return (
    <div className="rm" data-world={world.theme}>
      {title}
      {!signedIn && (
        <Notice>
          {bi(
            'Chế độ chưa đăng nhập: bạn học thử được Ngày 1 của mỗi lộ trình; các ngày tiếp theo cần đăng nhập.',
            'Guest mode: you can try Day 1 of every path; sign in to unlock the days after it.',
          )}{' '}
          <Link to="/login?next=/roadmap">{bi('Đăng nhập ngay', 'Sign in now')}</Link>
        </Notice>
      )}

      <nav className="rm-worlds" aria-label={bi('Các lộ trình', 'Learning paths')}>
        {roadmaps.map((r) => {
          const w = worldOf(r.id);
          return (
            <button
              key={r.id}
              type="button"
              data-world={w.theme}
              aria-current={r.id === path.id ? 'step' : undefined}
              onClick={() => switchWorld(r.id)}
            >
              <span className="rm-world-emblem" aria-hidden="true">
                <GateIcon theme={w.theme} size={22} />
              </span>
              <span className="rm-world-text">
                <strong>{bi(...w.name)}</strong>
                <span>
                  {r.from} → {r.to} · {status(r.id, r.weeks)}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <section className="rm-hero" aria-labelledby="rm-title">
        <div className="rm-hero-scenery" aria-hidden="true">
          <Scenery theme={world.theme} variant={0} />
          <Scenery theme={world.theme} variant={1} />
        </div>
        <div className="rm-hero-main">
          <span className="rm-hero-badge" aria-hidden="true">
            <GateIcon theme={world.theme} size={34} />
          </span>
          <div>
            <h2 id="rm-title">{bi(path.title.vi, path.title.en)}</h2>
            <p className="rm-hero-world">
              {bi(`Thế giới ${world.number}`, `World ${world.number}`)}: {bi(...world.name)} ·{' '}
              {bi(...world.scene)}
            </p>
            <p className="rm-hero-summary">{bi(path.summary.vi, path.summary.en)}</p>
          </div>
        </div>
        <dl className="rm-hero-stats">
          <div>
            <dt>{bi('Ngày đã xong', 'Days done')}</dt>
            <dd>
              {progress.daysDone}
              <small>/{journey.days}</small>
            </dd>
          </div>
          <div>
            <dt>{bi('Cửa ải đã qua', 'Gates cleared')}</dt>
            <dd>
              {progress.gatesPassed}
              <small>/{journey.gates}</small>
            </dd>
          </div>
          <div>
            <dt>{bi('Hoàn thành', 'Complete')}</dt>
            <dd>
              {share}
              <small>%</small>
            </dd>
          </div>
        </dl>
        <progress
          className="rm-hero-bar"
          value={progress.daysDone}
          max={journey.days}
          aria-label={bi('Tiến độ lộ trình', 'Path progress')}
        />
        <div className="rm-hero-actions">
          {current ? (
            <button type="button" className="rm-play" onClick={() => goTo(current)}>
              <SkillIcon skill="play" size={18} />
              {current.type === 'day'
                ? bi(`Tiếp tục: Ngày ${current.number}`, `Continue: Day ${current.number}`)
                : bi(
                    `Vào ${current.final ? 'cửa ải cuối' : `cửa ải ${current.week}`}`,
                    `Enter ${current.final ? 'the final gate' : `gate ${current.week}`}`,
                  )}
            </button>
          ) : (
            <p className="rm-hero-done">
              <SkillIcon skill="achievements" size={18} />
              {bi('Bạn đã hoàn thành thế giới này!', 'You have finished this world!')}
              {nextPath && (
                <button type="button" className="rm-quiet" onClick={() => switchWorld(nextPath.id)}>
                  {bi(
                    `Sang ${worldOf(nextPath.id).name[0]}`,
                    `On to ${worldOf(nextPath.id).name[1]}`,
                  )}
                  <SkillIcon skill="arrow" size={16} />
                </button>
              )}
            </p>
          )}
          {followed !== path.id && (
            <button
              type="button"
              className="rm-quiet"
              onClick={() =>
                void update({ roadmap: { id: path.id, done: settings.roadmap?.done ?? {} } })
              }
            >
              {bi('Theo lộ trình này', 'Follow this path')}
            </button>
          )}
        </div>
      </section>

      {stages.length > 0 && (
        <nav className="rm-stages" aria-label={bi('Chuyển nhanh theo chặng', 'Jump to stage')}>
          {stages.map(
            ({ stage, stageIndex, daysTotal, daysDone, firstWeek, lastWeek, state, firstNode }) => (
              <button
                key={stage.id}
                type="button"
                className="rm-stage-pill"
                data-leg={stageIndex % 5}
                data-state={state}
                aria-current={state === 'current' ? 'step' : undefined}
                onClick={() => goTo(firstNode)}
              >
                <span className="rm-stage-dot" aria-hidden="true">
                  {state === 'done' ? <SkillIcon skill="check" size={13} /> : stageIndex + 1}
                </span>
                <span className="rm-stage-info">
                  <strong>
                    {bi(`Chặng ${stageIndex + 1}`, `Stage ${stageIndex + 1}`)}:{' '}
                    {bi(stage.title.vi, stage.title.en)}
                  </strong>
                  <small>
                    {firstWeek === lastWeek
                      ? bi(`Tuần ${firstWeek}`, `Wk ${firstWeek}`)
                      : bi(`Tuần ${firstWeek}–${lastWeek}`, `Wks ${firstWeek}–${lastWeek}`)}{' '}
                    · {daysDone}/{daysTotal} {bi('ngày', 'd')}
                  </small>
                </span>
              </button>
            ),
          )}
        </nav>
      )}

      <div className="rm-layout">
        <JourneyMap
          journey={journey}
          progress={progress}
          world={world}
          selectedId={selected.id}
          signedIn={signedIn}
          ready={!loading}
          onSelect={choose}
        />
        <aside
          className="rm-rail"
          data-open={sheet || undefined}
          aria-label={bi('Chi tiết chặng đã chọn', 'Selected stop')}
        >
          <NodePanel
            key={selected.id}
            journey={journey}
            progress={progress}
            node={selected}
            world={world}
            signedIn={signedIn}
            onClose={() => setSheet(false)}
            onContinue={() => {
              const index = journey.nodes.indexOf(selected);
              const after = journey.nodes[index + 1];
              if (after) goTo(after);
            }}
          />
        </aside>
      </div>
    </div>
  );
}
