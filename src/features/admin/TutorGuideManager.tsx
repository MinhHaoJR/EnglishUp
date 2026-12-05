import { useEffect, useMemo, useRef, useState } from 'react';
import { useBi } from '../../i18n';
import { Notice } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { guideCategories } from '../../data/schema';
import ContentForm, { blankItem } from './ContentForm';
import BulkImport from './BulkImport';
import { ApiError } from '../../services/auth';
import {
  deleteContent,
  fetchContentRows,
  hideContent,
  loadContent,
  parseRow,
  saveContent,
  type ContentRow,
} from '../../services/content';

type Item = { id: string } & Record<string, unknown>;
type Status = 'live' | 'hidden' | 'invalid';
type Entry = { id: string; item: Item | null; status: Status; row: ContentRow };

function newGuideId(taken: Set<string>) {
  const base = `g-new-${Date.now().toString(36)}`;
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

function guideLabel(item: Item) {
  return String((item.question as { vi?: string } | undefined)?.vi ?? item.id);
}

/**
 * Integrated Tutor Tom Q&A guide manager inside the RAG Management tab.
 * Lets admins view, search, add, edit, bulk-import, hide/show and delete `guide` entries,
 * then notifies RagManager so pending/stale chunk counts refresh immediately.
 */
export default function TutorGuideManager({
  headingRef,
  onChanged,
}: {
  headingRef?: React.RefObject<HTMLHeadingElement>;
  onChanged?: () => void;
}) {
  const bi = useBi();
  const [rows, setRows] = useState<ContentRow[]>([]);
  const [search, setSearch] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  async function reload(notifyParent = false) {
    try {
      setRows(await fetchContentRows());
      if (notifyParent) {
        await loadContent(true);
        onChanged?.();
      }
    } catch {
      setError(
        bi(
          'Không tải được hướng dẫn trợ giảng từ máy chủ.',
          'Could not load tutor guides from the server.',
        ),
      );
    }
  }

  useEffect(() => {
    void reload(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = useMemo<Entry[]>(
    () =>
      rows
        .filter((r) => r.kind === 'guide')
        .map((r) => {
          const item = parseRow(r) as Item | null;
          return {
            id: r.id,
            item,
            row: r,
            status: r.hidden ? 'hidden' : item ? 'live' : 'invalid',
          };
        }),
    [rows],
  );

  const term = search.trim().toLowerCase();
  const isMatch = (e: Entry) =>
    (!onlyIssues || e.status !== 'live') &&
    (!term ||
      e.id.toLowerCase().includes(term) ||
      (e.item !== null && guideLabel(e.item).toLowerCase().includes(term)));
  const matches = term
    ? all.filter(
        (e) =>
          e.id.toLowerCase().includes(term) ||
          (e.item && guideLabel(e.item).toLowerCase().includes(term)),
      )
    : all;
  const issueCount = useMemo(() => all.filter((e) => e.status !== 'live').length, [all]);

  const groups = useMemo(() => {
    const order = Object.keys(guideCategories);
    const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
    const byKey = new Map<string, Entry[]>();
    for (const entry of all) {
      const source = entry.item ?? (entry.row.data as Item | null);
      const k = source ? String(source.category ?? '—') : '—';
      byKey.set(k, [...(byKey.get(k) ?? []), entry]);
    }
    return [...byKey]
      .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
      .map(([k, items]) => ({
        key: k,
        name: [...(guideCategories[k as keyof typeof guideCategories] ?? [k, k])] as [
          string,
          string,
        ],
        total: items.length,
        live: items.filter((e) => e.status === 'live'),
        other: items.filter((e) => e.status !== 'live'),
      }));
  }, [all]);

  async function run(action: () => Promise<void>, done: string) {
    setError('');
    setMessage('');
    setConfirming(null);
    try {
      await action();
      await reload(true);
      setMessage(done);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 400
          ? bi(
              'Máy chủ từ chối dữ liệu: thiếu trường bắt buộc hoặc mã không hợp lệ.',
              'The server rejected the item: a required field is missing or the id is invalid.',
            )
          : e instanceof ApiError && e.status === 403
            ? bi('Tài khoản này không còn quyền quản trị.', 'This account is no longer an admin.')
            : bi(
                'Không lưu được. Hãy kiểm tra kết nối rồi thử lại.',
                'Could not save. Check the connection and try again.',
              ),
      );
    }
  }

  function startNew() {
    const taken = new Set(all.map((e) => e.id));
    setEditing({ item: blankItem('guide', newGuideId(taken)), isNew: true });
    setMessage('');
  }

  const statusText: Record<Status, string> = {
    live: bi('Đang dùng', 'Live'),
    hidden: bi('Đã ẩn', 'Hidden'),
    invalid: bi('Lỗi dữ liệu', 'Invalid'),
  };

  const renderRow = (e: Entry) => (
    <li key={e.id} className={e.status}>
      <div className="content-what">
        <strong>{e.item ? guideLabel(e.item) : e.id}</strong>
        <small>
          <code className="content-id">{e.id}</code>
        </small>
      </div>
      <span className={`content-status ${e.status}`}>{statusText[e.status]}</span>
      <div className="content-actions">
        {e.status !== 'hidden' && (
          <button
            type="button"
            className="content-edit"
            onClick={() => {
              setEditing({ item: e.item ?? ((e.row.data as Item) || { id: e.id }), isNew: false });
              setMessage('');
            }}
          >
            <SkillIcon skill="writing" size={16} />
            {bi('Sửa', 'Edit')}
          </button>
        )}
        {e.status === 'hidden' ? (
          <button
            type="button"
            onClick={() =>
              void run(() => hideContent('guide', e.id, false), bi('Đã hiện lại.', 'Shown again.'))
            }
          >
            <SkillIcon skill="eye" size={16} />
            {bi('Hiện lại', 'Show')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              void run(
                () => hideContent('guide', e.id, true),
                bi('Đã ẩn khỏi người học.', 'Hidden from learners.'),
              )
            }
          >
            <SkillIcon skill="eyeOff" size={16} />
            {bi('Ẩn', 'Hide')}
          </button>
        )}
        {confirming === e.id ? (
          <>
            <button
              type="button"
              className="danger"
              onClick={() =>
                void run(() => deleteContent('guide', e.id), bi('Đã xoá.', 'Deleted.'))
              }
            >
              {bi('Xác nhận xoá vĩnh viễn', 'Confirm permanent delete')}
            </button>
            <button type="button" onClick={() => setConfirming(null)}>
              {bi('Huỷ', 'Cancel')}
            </button>
          </>
        ) : (
          <button type="button" className="danger-outline" onClick={() => setConfirming(e.id)}>
            {bi('Xoá', 'Delete')}
          </button>
        )}
      </div>
    </li>
  );

  return (
    <section
      className="content-admin rag-guides-section"
      data-skill="service"
      aria-labelledby="rag-guides-title"
    >
      <header className="rag-guides-head">
        <div>
          <div className="admin-zone-label">
            <span className="admin-zone-pill">02</span>
            <span>{bi('Tri thức hướng dẫn hệ thống', 'Platform Q&A knowledge')}</span>
          </div>
          <h2 id="rag-guides-title" ref={headingRef} tabIndex={-1}>
            <SkillIcon skill="assistant" size={18} />
            <span>{bi('Hướng dẫn trợ giảng Tom', 'Tutor Tom guides')}</span>
            <span className="rag-count">{all.length}</span>
          </h2>
          <p className="muted">
            {bi(
              'Quản lý các câu hỏi – đáp hướng dẫn hệ thống để gia sư Tom tra cứu và trích dẫn cho học viên.',
              'Manage platform Q&A guides that Tutor Tom retrieves and cites when answering learners.',
            )}
          </p>
        </div>
        {!editing && !importing && !term && !onlyIssues && groups.length > 0 && (
          <div className="content-topic-tools">
            <button type="button" onClick={() => setOpenGroups(new Set(groups.map((g) => g.key)))}>
              {bi('Mở tất cả', 'Expand all')}
            </button>
            <button type="button" onClick={() => setOpenGroups(new Set())}>
              {bi('Thu gọn tất cả', 'Collapse all')}
            </button>
          </div>
        )}
      </header>

      {message && (
        <p role="status" className="content-message">
          {message}
        </p>
      )}
      {error && <Notice error>{error}</Notice>}

      {editing ? (
        <ContentForm
          kind="guide"
          initial={editing.item}
          isNew={editing.isNew}
          taken={new Set(all.map((e) => e.id))}
          onCancel={() => setEditing(null)}
          onSave={(item) =>
            void run(
              async () => {
                await saveContent('guide', item);
                setEditing(null);
              },
              bi('Đã lưu hướng dẫn trợ giảng.', 'Saved tutor guide.'),
            )
          }
        />
      ) : importing ? (
        <BulkImport
          kind="guide"
          kindName={bi('Hướng dẫn trợ giảng', 'Tutor guide')}
          rows={rows}
          onDone={() => reload(true)}
          onClose={() => {
            setImporting(false);
            setTimeout(() => importButton.current?.focus(), 0);
          }}
        />
      ) : (
        <>
          <div className="content-toolbar">
            <label className="content-search-field">
              <span className="sr-only">
                {bi('Tìm hướng dẫn trợ giảng', 'Search tutor guides')}
              </span>
              <SkillIcon skill="search" size={16} />
              <input
                type="search"
                placeholder={bi('Tìm mã hoặc câu hỏi hướng dẫn', 'Search id or guide question')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="content-filter-pill"
              aria-pressed={onlyIssues}
              onClick={() => setOnlyIssues((v) => !v)}
            >
              {bi(`Ẩn / Lỗi (${issueCount})`, `Hidden / Invalid (${issueCount})`)}
            </button>
            <div className="content-toolbar-actions">
              <button
                ref={importButton}
                type="button"
                className="bulk-open"
                onClick={() => {
                  setImporting(true);
                  setMessage('');
                }}
              >
                <SkillIcon skill="upload" size={16} />
                {bi('Nhập nhiều mục', 'Import many')}
              </button>
              <button type="button" className="primary" onClick={startNew}>
                + {bi('Thêm hướng dẫn trợ giảng', 'Add tutor guide')}
              </button>
            </div>
          </div>

          <p className="muted content-count">
            {term
              ? bi(
                  `${matches.length}/${all.length} mục khớp`,
                  `${matches.length} of ${all.length} match`,
                )
              : bi(`${all.length} mục`, `${all.length} items`)}
            {` · ${groups.length} ${bi('nhóm', 'groups')}`}
          </p>

          <div className="content-topics">
            {groups.map((group) => {
              const live = group.live.filter(isMatch);
              const other = group.other.filter(isMatch);
              if ((term || onlyIssues) && !live.length && !other.length) return null;
              const open = Boolean(term) || onlyIssues || openGroups.has(group.key);
              const unit = (n: number) => bi(`${n} mục`, `${n} items`);
              return (
                <section key={group.key} className="content-topic">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      disabled={Boolean(term)}
                      onClick={() =>
                        setOpenGroups((prev) => {
                          const next = new Set(prev);
                          if (next.has(group.key)) next.delete(group.key);
                          else next.add(group.key);
                          return next;
                        })
                      }
                    >
                      <SkillIcon skill="chevron" size={16} />
                      <span className="content-topic-name">{bi(...group.name)}</span>
                      <small>{unit(group.total)}</small>
                    </button>
                  </h3>
                  {open && (
                    <div className="content-clusters">
                      {live.length > 0 && <ul className="content-list">{live.map(renderRow)}</ul>}
                      {other.length > 0 && (
                        <section className="content-cluster">
                          <h4>
                            {bi('Ẩn / Lỗi', 'Hidden / Invalid')} <small>{unit(other.length)}</small>
                          </h4>
                          <ul className="content-list">{other.map(renderRow)}</ul>
                        </section>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
