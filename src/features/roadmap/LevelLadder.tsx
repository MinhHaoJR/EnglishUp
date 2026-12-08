import SkillIcon from '../../components/SkillIcon';
import { levelLabels, type Level } from '../../data/schema';
import { useBi } from '../../i18n';
import { LEVELS } from '../../services/placement';
import '../../styles/level-ladder.css';

type Props = {
  /** The level the level check found; null is below A1. */
  level: Level | null;
  /** First and last level of the path being followed. */
  from: Level;
  to: Level;
};

/**
 * The six levels from A1 to C2 on one line: the levels reached, where the learner stands and the
 * goal of their path. The line is solid up to their level and dashed along the path still ahead.
 */
export function LevelLadder({ level, from, to }: Props) {
  const bi = useBi();
  const here = level ? LEVELS.indexOf(level) : -1;
  const start = LEVELS.indexOf(from);
  const goal = LEVELS.indexOf(to);
  return (
    <ol
      className="level-ladder"
      aria-label={bi('Các trình độ từ A1 đến C2', 'Levels from A1 to C2')}
    >
      {LEVELS.map((name, i) => {
        const state = i === here ? 'here' : i < here ? 'reached' : i === goal ? 'goal' : 'ahead';
        const line = i <= here ? 'walked' : i > start && i <= goal ? 'path' : 'ahead';
        const mark =
          state === 'here'
            ? bi('Bạn ở đây', 'You are here')
            : state === 'goal'
              ? bi('Mục tiêu', 'Goal')
              : i === start && here < start
                ? bi('Xuất phát', 'Start')
                : null;
        return (
          <li
            key={name}
            data-level={name}
            data-state={state}
            data-line={line}
            aria-current={state === 'here' ? 'step' : undefined}
          >
            <span className="level-ladder-dot" aria-hidden="true">
              {state === 'reached' && <SkillIcon skill="check" size={14} />}
              {state === 'goal' && <SkillIcon skill="goal" size={14} />}
            </span>
            <strong>{name}</strong>
            <small>{bi(...levelLabels[name])}</small>
            {mark && <em>{mark}</em>}
            {state === 'reached' && <span className="sr-only">{bi('Đã đạt', 'Reached')}</span>}
          </li>
        );
      })}
    </ol>
  );
}
