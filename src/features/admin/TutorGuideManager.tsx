import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useBi } from '../../i18n';
import SkillIcon from '../../components/SkillIcon';
import { guideCategories } from '../../data/schema';
import ContentForm, { blankItem } from './ContentForm';
import BulkImport from './BulkImport';
import { AdminSection, AdminToast, useFocusNext } from './AdminUi';
import { LibraryGroup, LibraryRow, LibraryToolbar, type LibraryStatus } from './LibraryList';
import { ApiError, AuthError } from '../../services/auth';
import {
  deleteContent,
  fetchContentRows,
  hideContent,
  loadContent,
  parseRow,
  saveContent,
  type ContentRow,
} from '../../services/content';
import { useFormat } from './ragText';

type Item = { id: string } & Record<string, unknown>;
type Entry = { id: string; item: Item | null; status: LibraryStatus; row: ContentRow };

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
 * Zone 02 of the RAG page: Tutor Tom's Q&A guides, kept like any other library list (search, hidden or
 * broken filter, add, edit, bulk import, hide or show, two-step delete). After a change it tells the page,
 * so the pending and stale passage counts refresh at once.
 */
export default function TutorGuideManager({
  headingRef,
  onChanged,
}: {
  headingRef?: RefObject<HTMLHeadingElement>;
  onChanged?: () => void;
}) {
  const bi = useBi();
  const { num } = useFormat();
  const [rows, setRows] = useState<ContentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const ownHeading = useRef<HTMLHeadingElement>(null);
  const heading = headingRef ?? ownHeading;
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const focusNext = useFocusNext(heading);

  async function reload(notifyParent = false) {
    setLoading(true);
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
    } finally {
      setLoading(false);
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

  async function run(action: () => Promise<void>, done: string, focus: string[] = []) {
    setError('');
    setMessage(null);
    setConfirming(null);
    try {
      await action();
      await reload(true);
      setMessage(done);
      if (focus.length) focusNext(focus);
    } catch (e) {
      setError(
        e instanceof AuthError && e.kind === 'network'
          ? bi(
              'Mất kết nối tới máy chủ, thay đổi chưa được lưu. Kiểm tra mạng hoặc API rồi thử lại.',
              'Lost the connection to the server; nothing was saved. Check the network or the API, then try again.',
            )
          : e instanceof ApiError && e.status === 400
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
      if (focus.length) focusNext(focus);
    }
  }

  function startNew() {
    const taken = new Set(all.map((e) => e.id));
    setEditing({ item: blankItem('guide', newGuideId(taken)), isNew: true });
    setMessage(null);
    setError('');
  }

  const unit = (n: number) => bi(`${num(n)} mục`, `${num(n)} items`);

  const row = (e: Entry) => (
    <LibraryRow
      key={e.id}
      id={e.id}
      title={e.item ? guideLabel(e.item) : e.id}
      status={e.status}
      confirming={confirming === e.id}
      onEdit={() => {
        setEditing({ item: e.item ?? ((e.row.data as Item) || { id: e.id }), isNew: false });
        setMessage(null);
        setError('');
      }}
      onHide={() =>
        void run(
          () => hideContent('guide', e.id, true),
          bi('Đã ẩn khỏi người học.', 'Hidden from learners.'),
          [`${e.id}:show`, `${e.id}:`],
        )
      }
      onShow={() =>
        void run(() => hideContent('guide', e.id, false), bi('Đã hiện lại.', 'Shown again.'), [
          `${e.id}:hide`,
          `${e.id}:`,
        ])
      }
      onAskDelete={() => {
        setConfirming(e.id);
        focusNext([`${e.id}:cancel`]);
      }}
      onCancelDelete={() => {
        setConfirming(null);
        focusNext([`${e.id}:delete`]);
      }}
      onDelete={() => void run(() => deleteContent('guide', e.id), bi('Đã xoá.', 'Deleted.'))}
    />
  );

  const browsing = !editing && !importing;
  const visibleGroups = groups
    .map((group) => ({
      group,
      live: group.live.filter(isMatch),
      other: group.other.filter(isMatch),
    }))
    .filter(({ live, other }) => !(term || onlyIssues) || live.length || other.length);

  return (
    <AdminSection
      id="rag-guides-title"
      number="02"
      className="ac-library"
      headingRef={heading}
      title={
        <>
          <span className="ac-title-icon" aria-hidden="true">
            <SkillIcon skill="assistant" size={18} />
          </span>
          {bi('Hướng dẫn trợ giảng Tom', 'Tutor Tom guides')}
        </>
      }
      badge={
        term
          ? bi(
              `${num(matches.length)}/${num(all.length)} mục khớp · ${groups.length} nhóm`,
              `${num(matches.length)} of ${num(all.length)} match · ${groups.length} groups`,
            )
          : bi(
              `${num(all.length)} mục · ${groups.length} nhóm`,
              `${num(all.length)} items · ${groups.length} groups`,
            )
      }
      description={bi(
        'Câu hỏi – đáp về cách dùng EnglishUp mà Tom tra cứu và trích dẫn; lưu xong, số đoạn chờ nhúng ở trên cập nhật ngay.',
        'Q&A on using EnglishUp that Tom looks up and cites; after a save, the pending count above updates at once.',
      )}
      tools={
        browsing &&
        !term &&
        !onlyIssues &&
        groups.length > 0 && (
          <>
            <button type="button" onClick={() => setOpenGroups(new Set(groups.map((g) => g.key)))}>
              {bi('Mở tất cả', 'Expand all')}
            </button>
            <button type="button" onClick={() => setOpenGroups(new Set())}>
              {bi('Thu gọn tất cả', 'Collapse all')}
            </button>
          </>
        )
      }
    >
      {error && (
        <div className="ac-alert" role="alert">
          <SkillIcon skill="alert" size={18} />
          <p>{error}</p>
        </div>
      )}

      {editing ? (
        <div className="ac-editor">
          <ContentForm
            kind="guide"
            initial={editing.item}
            isNew={editing.isNew}
            taken={new Set(all.map((e) => e.id))}
            onCancel={() => {
              setEditing(null);
              if (!editing.isNew) focusNext([`${String(editing.item.id)}:edit`]);
            }}
            onSave={(item) =>
              void run(
                async () => {
                  await saveContent('guide', item);
                  setEditing(null);
                },
                bi('Đã lưu hướng dẫn trợ giảng.', 'Saved tutor guide.'),
                [`${item.id}:edit`],
              )
            }
          />
        </div>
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
          <LibraryToolbar
            searchLabel={bi('Tìm hướng dẫn trợ giảng', 'Search tutor guides')}
            placeholder={bi('Tìm mã hoặc câu hỏi hướng dẫn', 'Search id or guide question')}
            search={search}
            onSearch={setSearch}
            issueCount={issueCount}
            onlyIssues={onlyIssues}
            onToggleIssues={() => setOnlyIssues((v) => !v)}
            importRef={importButton}
            onImport={() => {
              setImporting(true);
              setMessage(null);
              setError('');
            }}
            addLabel={bi('Thêm hướng dẫn trợ giảng', 'Add tutor guide')}
            onAdd={startNew}
          />

          <div className="ac-groups" aria-busy={loading || undefined}>
            {loading && !rows.length && (
              <p className="ac-groups-wait">{bi('Đang tải hướng dẫn…', 'Loading guides…')}</p>
            )}
            {visibleGroups.map(({ group, live, other }) => {
              const open = Boolean(term) || onlyIssues || openGroups.has(group.key);
              return (
                <LibraryGroup
                  key={group.key}
                  name={bi(...group.name)}
                  meta={unit(group.total)}
                  flag={
                    group.other.length > 0
                      ? bi(
                          `${group.other.length} ẩn / lỗi`,
                          `${group.other.length} hidden / invalid`,
                        )
                      : undefined
                  }
                  open={open}
                  locked={Boolean(term)}
                  onToggle={() =>
                    setOpenGroups((prev) => {
                      const next = new Set(prev);
                      if (next.has(group.key)) next.delete(group.key);
                      else next.add(group.key);
                      return next;
                    })
                  }
                >
                  {live.length > 0 && <ul className="ac-items">{live.map(row)}</ul>}
                  {other.length > 0 && (
                    <section className="ac-cluster" data-tone="amber">
                      <h4>
                        {bi('Ẩn / Lỗi', 'Hidden / Invalid')} <small>{unit(other.length)}</small>
                      </h4>
                      <ul className="ac-items">{other.map(row)}</ul>
                    </section>
                  )}
                </LibraryGroup>
              );
            })}
            {!loading && !visibleGroups.length && (
              <div className="ac-empty">
                <SkillIcon skill="assistant" size={20} />
                <p>
                  {term
                    ? bi(
                        `Không có hướng dẫn nào khớp “${search.trim()}”.`,
                        `No guide matches “${search.trim()}”.`,
                      )
                    : onlyIssues
                      ? bi('Không có hướng dẫn ẩn hay lỗi.', 'No hidden or invalid guides.')
                      : bi('Chưa có hướng dẫn nào.', 'No guides yet.')}
                </p>
              </div>
            )}
          </div>
        </>
      )}

      <AdminToast message={message} onClose={() => setMessage(null)} />
    </AdminSection>
  );
}
