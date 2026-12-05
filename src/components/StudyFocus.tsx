import { useLayoutEffect, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { useBi } from '../i18n';
import SkillIcon from './SkillIcon';
import '../styles/study-focus.css';

/** The colour of the footer band: before an answer, after a neutral step, or after a verdict. */
export type FocusTone = 'idle' | 'neutral' | 'right' | 'wrong';

/** Lets keyboard shortcuts ignore keys typed into a field. */
export const inField = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input, textarea, select');
/** Space and Enter already press a focused button or link, so a session shortcut leaves them alone. */
export const onControl = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('button, a[href], summary, [role="button"]');
/** Ctrl, Cmd and Alt shortcuts belong to the browser. */
export const withModifier = (event: KeyboardEvent) =>
  event.ctrlKey || event.metaKey || event.altKey;

/**
 * The full-screen study layer. It sits above the app shell, which goes inert and stops
 * scrolling until the learner leaves the session. `skill` brings the skill's own styles in.
 */
export function FocusLayer({
  label,
  skill,
  children,
}: {
  label: string;
  skill?: string;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    const shell = document.getElementById('root');
    shell?.setAttribute('inert', '');
    document.documentElement.classList.add('study-focus-open');
    return () => {
      shell?.removeAttribute('inert');
      document.documentElement.classList.remove('study-focus-open');
    };
  }, []);
  return createPortal(
    <div
      className="study-focus"
      data-skill={skill}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      {children}
    </div>,
    document.body,
  );
}

/** The only control at the top: the way back, beside the session's progress rail and count. */
export function FocusTop({
  onBack,
  backLabel,
  disabled = false,
  label,
  done,
  total,
  valueText,
  count,
  timer = false,
  low = false,
}: {
  onBack: () => void;
  backLabel?: string;
  disabled?: boolean;
  /** What the rail measures, read out with its value. */
  label: string;
  done: number;
  total: number;
  valueText: string;
  count: string;
  /** A countdown drains steadily instead of stepping. */
  timer?: boolean;
  /** The countdown is nearly over. */
  low?: boolean;
}) {
  const bi = useBi();
  const share = total ? Math.min(1, Math.max(0, done / total)) : 0;
  return (
    <div className="focus-top">
      <button
        type="button"
        className="focus-back"
        disabled={disabled}
        aria-label={backLabel ?? bi('Quay lại', 'Back')}
        onClick={onBack}
      >
        <SkillIcon skill="arrow" size={24} />
      </button>
      <div
        className={`focus-track${timer ? ' is-timer' : ''}${low ? ' is-low' : ''}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={valueText}
      >
        <span className="focus-fill" style={{ transform: `translateX(${share * 100 - 100}%)` }} />
      </div>
      <span className="focus-count" aria-hidden="true">
        {count}
      </span>
    </div>
  );
}

/** The footer band: skip on the left and the main action on the right, then the verdict. */
export function FocusFoot({ tone = 'idle', children }: { tone?: FocusTone; children: ReactNode }) {
  return (
    <div className={`focus-foot is-${tone}`}>
      <div className="focus-foot-inner">{children}</div>
    </div>
  );
}

/** The verdict at the left of the footer; right and wrong carry an icon as well as a colour. */
export function FocusVerdict({
  id,
  tone,
  title,
  detail,
}: {
  id?: string;
  tone: FocusTone;
  title: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <p className="focus-verdict" id={id}>
      {(tone === 'right' || tone === 'wrong') && (
        <span className="focus-verdict-icon" aria-hidden="true">
          <SkillIcon skill={tone === 'right' ? 'check' : 'close'} size={26} />
        </span>
      )}
      <span className="focus-verdict-copy">
        <strong>{title}</strong>
        {detail && <span>{detail}</span>}
      </span>
    </p>
  );
}

export type FocusOption = { id: string; label: ReactNode; lang?: string };

/**
 * Answer tiles picked with the mouse or keys 1–9. Once checked, the right one turns green,
 * a wrong pick red and the rest step back.
 */
export function FocusChoices({
  legend,
  options,
  picked,
  answer,
  checked,
  disabled = false,
  onPick,
}: {
  legend: string;
  options: FocusOption[];
  picked: string;
  /** The right option, marked once the answer is checked. */
  answer?: string;
  checked: boolean;
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const bi = useBi();
  return (
    <fieldset className="focus-choices" disabled={disabled || checked}>
      <legend className="sr-only">{legend}</legend>
      {options.map((option, slot) => {
        const state = !checked
          ? ''
          : option.id === answer
            ? 'is-right'
            : option.id === picked
              ? 'is-wrong'
              : 'is-dim';
        return (
          <button
            key={option.id}
            type="button"
            className={`focus-choice ${state}`}
            aria-pressed={picked === option.id}
            aria-keyshortcuts={String(slot + 1)}
            onClick={() => onPick(option.id)}
          >
            <kbd className="focus-key" aria-hidden="true">
              {slot + 1}
            </kbd>
            <span className="focus-choice-text" lang={option.lang}>
              {option.label}
            </span>
            {state === 'is-right' && (
              <>
                <SkillIcon skill="check" size={22} />
                <span className="sr-only">{bi('Đáp án đúng', 'Correct answer')}</span>
              </>
            )}
            {state === 'is-wrong' && (
              <>
                <SkillIcon skill="close" size={20} />
                <span className="sr-only">{bi('Bạn đã chọn', 'Your choice')}</span>
              </>
            )}
          </button>
        );
      })}
    </fieldset>
  );
}

/** The heading of a results board: an emblem, the title (focused when the board opens) and a line of facts. */
export function FocusResultHead({
  id,
  title,
  meta,
  headingRef,
  emblem = 'achievements',
}: {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  emblem?: 'achievements' | 'check' | 'close' | 'chart';
}) {
  return (
    <div className="study-result-head">
      <span className="study-result-emblem" aria-hidden="true">
        <SkillIcon skill={emblem} size={30} />
      </span>
      <div className="study-result-title">
        <h2 id={id} ref={headingRef} tabIndex={-1}>
          {title}
        </h2>
        {meta && <p className="focus-meta">{meta}</p>}
      </div>
    </div>
  );
}

/** A row of figures on a results board; a tone colours the figure, never alone. */
export function FocusStats({
  items,
}: {
  items: { label: string; value: ReactNode; tone?: string }[];
}) {
  return (
    <dl className="study-result-stats">
      {items.map(({ label, value, tone }) => (
        <div key={label} data-tone={tone}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
