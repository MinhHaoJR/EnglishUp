import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import SkillIcon from '../../components/SkillIcon';
import { useBi } from '../../i18n';
import type { Journey, JourneyNode, JourneyProgress } from '../../services/journey';
import { StageArt } from '../dashboard/PathArt';
import { GateIcon, Scenery, type World } from './worlds';

/** Vertical rhythm of the map, in pixels: a stage's sign, a day, a gate. */
const SIGN = 252;
const DAY = 98;
const GATE = 140;
const TOP = 28;
/** The trail swings left and right in this pattern (per cent of the map's width); gates sit in the middle. */
const SWING = [50, 68, 78, 68, 50, 32, 22, 32];

type Placed = { node: JourneyNode; x: number; y: number };
type Sign = { stage: number; y: number; top: number; bottom: number };

function layout(journey: Journey) {
  const placed: Placed[] = [];
  const signs: Sign[] = [];
  let y = TOP;
  let swing = 0;
  let stage = -1;
  for (const node of journey.nodes) {
    if (node.stage !== stage) {
      if (signs.length > 0) signs[signs.length - 1].bottom = y;
      stage = node.stage;
      signs.push({ stage, y: y + 104, top: Math.max(0, y - TOP), bottom: y });
      y += SIGN;
    }
    const step = node.type === 'gate' ? GATE : DAY;
    const x = node.type === 'gate' ? 50 : SWING[swing++ % SWING.length];
    placed.push({ node, x, y: y + step / 2 });
    y += step;
  }
  const height = y + TOP;
  if (signs.length > 0) signs[signs.length - 1].bottom = height;
  return { placed, signs, height };
}

/** A smooth trail through the given points: each bend leaves and arrives vertically. */
function trail(points: { x: number; y: number }[]) {
  return points
    .map((p, i) => {
      if (i === 0) return `M${p.x} ${p.y}`;
      const prev = points[i - 1];
      const mid = (prev.y + p.y) / 2;
      return `C${prev.x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
    })
    .join(' ');
}

export function JourneyMap({
  journey,
  progress,
  world,
  selectedId,
  signedIn,
  ready,
  onSelect,
}: {
  journey: Journey;
  progress: JourneyProgress;
  world: World;
  selectedId: string | null;
  signedIn: boolean;
  /** The attempt log has loaded, so the current node is the real one. */
  ready: boolean;
  onSelect: (node: JourneyNode) => void;
}) {
  const bi = useBi();
  const { placed, signs, height } = useMemo(() => layout(journey), [journey]);
  const currentId = progress.current?.id ?? null;
  const reached = currentId ? placed.findIndex((p) => p.node.id === currentId) : placed.length - 1;
  const walked = trail(placed.slice(0, reached + 1));
  const ahead = trail(placed.slice(Math.max(0, reached)));
  const currentRef = useRef<HTMLButtonElement>(null);

  // Open the map at the learner's place once, not on every saved attempt.
  const scrolled = useRef('');
  useEffect(() => {
    if (!ready || !currentRef.current || scrolled.current === journey.path.id) return;
    scrolled.current = journey.path.id;
    currentRef.current.scrollIntoView?.({ block: 'center' });
  }, [ready, journey.path.id, currentId]);

  const label = (node: JourneyNode) => {
    const state = progress.state(node);
    const name =
      node.type === 'day'
        ? bi(`Ngày ${node.number}`, `Day ${node.number}`)
        : node.final
          ? bi('Cửa ải cuối', 'Final gate')
          : bi(`Cửa ải ${node.week}`, `Gate ${node.week}`);
    const status =
      !signedIn && placed[0]?.node.id !== node.id
        ? bi('cần đăng nhập', 'sign in required')
        : state === 'done'
          ? bi('đã xong', 'done')
          : state === 'current'
            ? node.type === 'gate'
              ? bi('đang chờ bạn', 'waiting for you')
              : bi('đang học', 'up next')
            : bi('chưa mở', 'locked');
    return `${name}, ${status}`;
  };

  return (
    <div className="rm-map" style={{ height }}>
      <div className="rm-map-zones" aria-hidden="true">
        {signs.map((sign) => (
          <div
            key={`zone-${sign.stage}`}
            className="rm-stage-zone"
            data-leg={sign.stage % 5}
            style={{ top: sign.top, height: sign.bottom - sign.top }}
          />
        ))}
      </div>

      <svg
        className="rm-trail"
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path d={ahead} className="rm-trail-shadow" vectorEffect="non-scaling-stroke" />
        <path d={ahead} className="rm-trail-casing" vectorEffect="non-scaling-stroke" />
        <path d={ahead} className="rm-trail-ahead" vectorEffect="non-scaling-stroke" />
        <path d={ahead} className="rm-trail-center" vectorEffect="non-scaling-stroke" />
        <path d={walked} className="rm-trail-walked" vectorEffect="non-scaling-stroke" />
      </svg>

      {signs.map((sign, i) => (
        <div key={`scenery-${sign.stage}`} aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <span
              key={k}
              className={`rm-scenery ${(k + i) % 2 ? 'is-right' : 'is-left'}`}
              data-leg={sign.stage % 5}
              style={{ top: sign.y + 150 + k * 255 }}
            >
              <Scenery theme={world.theme} variant={i + k} />
            </span>
          ))}
        </div>
      ))}

      <ol className="rm-nodes">
        {signs.map((sign) => {
          const stage = journey.path.stages[sign.stage];
          const nodes = placed.filter((p) => p.node.stage === sign.stage);
          const days = nodes.filter((p) => p.node.type === 'day');
          const gates = nodes.filter((p) => p.node.type === 'gate');
          const done = days.filter((p) => progress.state(p.node) === 'done').length;
          const gatesDone = gates.filter((p) => progress.state(p.node) === 'done').length;
          const isDone = nodes.length > 0 && done === days.length && gatesDone === gates.length;
          const isCurrent = Boolean(
            currentId && nodes.some((p) => p.node.id === currentId),
          );
          const stageState = isDone ? 'done' : isCurrent ? 'current' : 'ahead';
          const pct = nodes.length ? Math.round(((done + gatesDone) / nodes.length) * 100) : 0;
          const firstWeek = nodes[0]?.node.week ?? 1;
          const lastWeek = nodes[nodes.length - 1]?.node.week ?? firstWeek;
          return (
            <li
              key={`stage-${sign.stage}`}
              className="rm-stage-group"
              data-leg={sign.stage % 5}
            >
              <section
                className="rm-sign"
                data-leg={sign.stage % 5}
                data-state={stageState}
                style={{ top: sign.y }}
                aria-labelledby={`rm-stage-${sign.stage}`}
              >
                <div className="rm-sign-top">
                  <span className="rm-sign-pill">
                    {isDone ? (
                      <SkillIcon skill="check" size={12} />
                    ) : (
                      <span>{sign.stage + 1}</span>
                    )}
                    {bi(`Chặng ${sign.stage + 1}`, `Stage ${sign.stage + 1}`)}
                  </span>
                  <span className="rm-sign-weeks">
                    {firstWeek === lastWeek
                      ? bi(`Tuần ${firstWeek}`, `Week ${firstWeek}`)
                      : bi(`Tuần ${firstWeek}–${lastWeek}`, `Weeks ${firstWeek}–${lastWeek}`)}
                  </span>
                  {isCurrent && (
                    <span className="rm-sign-status">{bi('Đang học', 'Current')}</span>
                  )}
                  {isDone && (
                    <span className="rm-sign-status is-done">{bi('Hoàn thành', 'Done')}</span>
                  )}
                </div>
                <h3 id={`rm-stage-${sign.stage}`}>{bi(stage.title.vi, stage.title.en)}</h3>
                <p>{bi(stage.goal.vi, stage.goal.en)}</p>
                <div className="rm-sign-foot">
                  <span
                    className="rm-sign-bar"
                    aria-hidden="true"
                    style={{ '--leg-pct': pct / 100 } as CSSProperties}
                  />
                  <small>
                    {bi(`${done}/${days.length} ngày`, `${done} of ${days.length} days`)}
                  </small>
                </div>
                <span className="rm-sign-art" aria-hidden="true">
                  <StageArt variant={sign.stage} />
                </span>
              </section>
              <ol className="rm-stage-nodes">
                {nodes.map(({ node, x, y }) => {
                  const state = progress.state(node);
                  const current = node.id === currentId;
                  const locked = !signedIn && placed[0]?.node.id !== node.id;
                  const nodeLocked = locked && state !== 'done' ? true : state === 'locked';
                  return (
                    <li
                      key={node.id}
                      className="rm-node-slot"
                      style={{ left: `${x}%`, top: y } as CSSProperties}
                    >
                      {current && (
                        <span className="rm-here" aria-hidden="true">
                          <img
                            src="/tutor/tom-avatar.webp"
                            width={36}
                            height={36}
                            alt=""
                            draggable={false}
                          />
                          {bi('Bạn ở đây', 'You are here')}
                        </span>
                      )}
                      <button
                        ref={current ? currentRef : undefined}
                        type="button"
                        className="rm-node"
                        data-node={node.id}
                        data-type={node.type}
                        data-state={locked && state !== 'done' ? 'locked' : state}
                        data-final={node.type === 'gate' && node.final ? '' : undefined}
                        aria-current={current ? 'step' : undefined}
                        aria-pressed={selectedId === node.id}
                        aria-label={label(node)}
                        onClick={() => onSelect(node)}
                      >
                        <span className="rm-node-shape" aria-hidden="true" />
                        <span className="rm-node-face" aria-hidden="true">
                          {node.type === 'gate' ? (
                            <GateIcon theme={world.theme} />
                          ) : state === 'done' ? (
                            <SkillIcon skill="check" size={22} />
                          ) : (
                            node.number
                          )}
                        </span>
                        {node.type === 'day' && nodeLocked && (
                          <span className="rm-node-lock" aria-hidden="true">
                            <SkillIcon skill="lock" size={11} />
                          </span>
                        )}
                        {node.type === 'gate' ? (
                          <span className="rm-node-tag" aria-hidden="true">
                            {node.final
                              ? bi('Cửa ải cuối', 'Final gate')
                              : bi(`Cửa ải ${node.week}`, `Gate ${node.week}`)}
                          </span>
                        ) : (
                          state === 'done' && (
                            <span className="rm-node-tag is-day" aria-hidden="true">
                              {node.number}
                            </span>
                          )
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
