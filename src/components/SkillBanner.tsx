import { useApp } from '../app/store';
import type { Skill } from '../data/schema';
import { SakuraPetals } from '../features/dashboard/PathArt';
import { useBi } from '../i18n';
import SkillIcon, { type IconName } from './SkillIcon';

/**
 * Scenic studio banner shared by Reading, Listening, Speaking and Writing.
 * Matches the visual language of Overview, Roadmap and Vocabulary while
 * keeping live progress counters reactive.
 */
export function SkillBanner({
  skill,
  icon,
  eyebrow,
  title,
  description,
  totalLabel,
  total,
  done,
  extraLabel,
  extraValue,
}: {
  skill: Extract<Skill, 'reading' | 'listening' | 'speaking' | 'writing'>;
  icon: IconName;
  eyebrow: string;
  title: string;
  description: string;
  totalLabel: string;
  total: number;
  done: number;
  extraLabel?: string;
  extraValue?: string | number;
}) {
  const bi = useBi();
  const level = useApp((s) => s.level);
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <section className="skill-banner" data-skill-theme={skill} aria-label={eyebrow}>
      <img
        src="/art/overview-sky.jpg"
        alt=""
        className="skill-banner-backdrop"
        aria-hidden="true"
        draggable={false}
      />
      <SakuraPetals />
      <div className="skill-banner-main">
        <span className="skill-banner-emblem" aria-hidden="true">
          <SkillIcon skill={icon} size={30} />
        </span>
        <div className="skill-banner-text">
          <p className="skill-banner-eyebrow">
            <span className="skill-banner-dot" aria-hidden="true" />
            <span>{eyebrow}</span>
            <span className="skill-banner-level">{level === 'all' ? 'A1 → C2' : level}</span>
          </p>
          <p className="skill-banner-title">{title}</p>
          <p className="skill-banner-sub">{description}</p>
        </div>
      </div>
      <dl className="skill-banner-stats">
        <div>
          <dt>{totalLabel}</dt>
          <dd>{total}</dd>
        </div>
        <div>
          <dt>{bi('Đã xong', 'Completed')}</dt>
          <dd>{done}</dd>
        </div>
        <div>
          <dt>{extraLabel ?? bi('Hoàn thành', 'Progress')}</dt>
          <dd>{extraValue ?? `${pct}%`}</dd>
        </div>
      </dl>
    </section>
  );
}
