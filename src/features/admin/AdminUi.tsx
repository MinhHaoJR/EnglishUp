import { useEffect, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { useBi } from '../../i18n';
import SkillIcon from '../../components/SkillIcon';

/** The page's own heading row: its title, one line of live facts, and page-wide actions on the right. */
export function AdminPageHead({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="ac-page-head">
      <div className="ac-page-heading">
        <h1 className="ac-page-title">{title}</h1>
        {meta && <p className="ac-page-meta">{meta}</p>}
      </div>
      {children && <div className="ac-page-tools">{children}</div>}
    </header>
  );
}

/**
 * One numbered zone of an admin page. The band names the zone and says in one sentence what it is for;
 * its tools or a short summary sit on the right. The number follows the order a page is worked through.
 */
export function AdminSection({
  id,
  number,
  title,
  badge,
  description,
  tools,
  headingRef,
  className,
  children,
}: {
  id: string;
  number: string;
  title: ReactNode;
  /** A short count beside the title, outside the heading itself. */
  badge?: ReactNode;
  description?: ReactNode;
  tools?: ReactNode;
  /** Lets the page move focus to the heading, for instance after the row that had focus is deleted. */
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={className ? `ac-section ${className}` : 'ac-section'} aria-labelledby={id}>
      <div className="ac-band">
        <span className="ac-band-no" aria-hidden="true">
          {number}
        </span>
        <div className="ac-band-text">
          <div className="ac-band-title">
            <h2 id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
              {title}
            </h2>
            {badge && <span className="ac-band-badge">{badge}</span>}
          </div>
          {description && <p>{description}</p>}
        </div>
        {tools && <div className="ac-band-tools">{tools}</div>}
      </div>
      {children}
    </section>
  );
}

/** A polite success message that floats over the page until it is closed or replaced. */
export function AdminToast({ message, onClose }: { message: string | null; onClose: () => void }) {
  const bi = useBi();
  return (
    <div className="ac-toast-region" role="status" aria-live="polite">
      {message && (
        <div className="ac-toast">
          <span className="ac-toast-icon" aria-hidden="true">
            <SkillIcon skill="check" size={16} />
          </span>
          <span className="ac-toast-text">{message}</span>
          <button
            type="button"
            className="ac-icon-btn ac-toast-close"
            aria-label={bi('Đóng thông báo', 'Dismiss message')}
            onClick={onClose}
          >
            <SkillIcon skill="close" size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Row buttons come and go as a row changes (a confirm pair replaces its button, a lock becomes an unlock).
 * Call the returned function with `data-action` keys in order of preference; after the next render focus
 * moves to the first that exists. A key ending in ":" matches any action of that row. With none found,
 * focus goes to the fallback, such as the list heading.
 */
export function useFocusNext(fallback?: RefObject<HTMLElement | null>) {
  const [keys, setKeys] = useState<string[] | null>(null);
  useEffect(() => {
    if (!keys) return;
    const buttons = [...document.querySelectorAll<HTMLElement>('[data-action]')];
    const pick = (key: string) =>
      buttons.find((b) =>
        key.endsWith(':') ? b.dataset.action?.startsWith(key) : b.dataset.action === key,
      );
    const target = keys.map(pick).find((b) => b !== undefined) ?? fallback?.current;
    target?.focus();
    setKeys(null);
  }, [keys, fallback]);
  return setKeys;
}
