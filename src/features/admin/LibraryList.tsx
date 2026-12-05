import type { ReactNode, Ref } from 'react';
import { useBi } from '../../i18n';
import SkillIcon from '../../components/SkillIcon';

/** Whether learners see an item: live, hidden by an admin, or stored but failing the app's schema. */
export type LibraryStatus = 'live' | 'hidden' | 'invalid';

/**
 * The bar over a library list: search, the hidden-or-broken filter, bulk import and add. It sits on the
 * control surface and closes the top of the list under it.
 */
export function LibraryToolbar({
  searchLabel,
  placeholder,
  search,
  onSearch,
  issueCount,
  onlyIssues,
  onToggleIssues,
  importRef,
  onImport,
  addLabel,
  onAdd,
}: {
  searchLabel: string;
  placeholder: string;
  search: string;
  onSearch: (value: string) => void;
  issueCount: number;
  onlyIssues: boolean;
  onToggleIssues: () => void;
  importRef: Ref<HTMLButtonElement>;
  onImport: () => void;
  addLabel: string;
  onAdd: () => void;
}) {
  const bi = useBi();
  return (
    <div className="ac-toolbar">
      <label className="ac-search">
        <span className="ac-sr">{searchLabel}</span>
        <SkillIcon skill="search" size={16} />
        <input
          type="search"
          placeholder={placeholder}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="ac-toggle"
        aria-pressed={onlyIssues}
        data-alert={issueCount > 0 || undefined}
        onClick={onToggleIssues}
      >
        <SkillIcon skill="eyeOff" size={15} />
        {bi(`Ẩn / Lỗi (${issueCount})`, `Hidden / Invalid (${issueCount})`)}
      </button>
      <div className="ac-toolbar-end">
        <button ref={importRef} type="button" className="ac-outline" onClick={onImport}>
          <SkillIcon skill="upload" size={16} />
          {bi('Nhập nhiều mục', 'Import many')}
        </button>
        <button type="button" className="primary" onClick={onAdd}>
          + {addLabel}
        </button>
      </div>
    </div>
  );
}

/**
 * One collapsible group of a library list. While a search is open every matching group stays open, so
 * the head is then only a title (`locked`).
 */
export function LibraryGroup({
  name,
  meta,
  flag,
  open,
  locked,
  onToggle,
  children,
}: {
  name: string;
  /** Its size, such as "20 từ · 1 cụm". */
  meta: string;
  /** How many of its items learners cannot see, when any. */
  flag?: string;
  open: boolean;
  locked: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="ac-group" data-open={open || undefined}>
      <h3 className="ac-group-head">
        <button type="button" aria-expanded={open} disabled={locked} onClick={onToggle}>
          <SkillIcon skill="chevron" size={16} />
          <span className="ac-group-name">{name}</span>{' '}
          <span className="ac-group-meta">{meta}</span>{' '}
          {flag && <span className="ac-group-flag">{flag}</span>}
        </button>
      </h3>
      {open && <div className="ac-group-body">{children}</div>}
    </section>
  );
}

const statusTone: Record<LibraryStatus, string> = {
  live: 'emerald',
  hidden: 'amber',
  invalid: 'crimson',
};

/**
 * One item: what it is | whether learners see it | edit, hide or show, and a delete that asks first.
 * Every button carries `data-action="<id>:<action>"` so the page can put focus back after a change.
 */
export function LibraryRow({
  id,
  title,
  level,
  status,
  confirming,
  onEdit,
  onHide,
  onShow,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  id: string;
  title: string;
  level?: string;
  status: LibraryStatus;
  confirming: boolean;
  onEdit: () => void;
  onHide: () => void;
  onShow: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const bi = useBi();
  const statusText: Record<LibraryStatus, string> = {
    live: bi('Đang dùng', 'Live'),
    hidden: bi('Đã ẩn', 'Hidden'),
    invalid: bi('Lỗi dữ liệu', 'Invalid'),
  };
  return (
    <li className="ac-item" data-status={status}>
      <div className="ac-item-what">
        <p className="ac-item-title">{title}</p>
        <p className="ac-item-meta">
          <code className="ac-id">{id}</code>
          {level && <span className="ac-level">{level}</span>}
        </p>
      </div>
      <span className="ac-status" data-tone={statusTone[status]}>
        {statusText[status]}
      </span>
      <div className="ac-item-actions">
        {status !== 'hidden' && (
          <button type="button" data-action={`${id}:edit`} onClick={onEdit}>
            <SkillIcon skill="writing" size={15} />
            {bi('Sửa', 'Edit')}
          </button>
        )}
        {status === 'hidden' ? (
          <button type="button" data-action={`${id}:show`} onClick={onShow}>
            <SkillIcon skill="eye" size={15} />
            {bi('Hiện lại', 'Show')}
          </button>
        ) : (
          <button type="button" data-action={`${id}:hide`} onClick={onHide}>
            <SkillIcon skill="eyeOff" size={15} />
            {bi('Ẩn', 'Hide')}
          </button>
        )}
        <span className="ac-actions-rule" aria-hidden="true" />
        {confirming ? (
          <span className="ac-confirm" data-kind="delete">
            <button
              type="button"
              className="danger"
              data-action={`${id}:confirm`}
              onClick={onDelete}
            >
              <SkillIcon skill="trash" size={15} />
              {bi('Xác nhận xoá vĩnh viễn', 'Confirm permanent delete')}
            </button>
            <button type="button" data-action={`${id}:cancel`} onClick={onCancelDelete}>
              {bi('Huỷ', 'Cancel')}
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="danger-outline"
            data-action={`${id}:delete`}
            onClick={onAskDelete}
          >
            <SkillIcon skill="trash" size={15} />
            {bi('Xoá', 'Delete')}
          </button>
        )}
      </div>
    </li>
  );
}
