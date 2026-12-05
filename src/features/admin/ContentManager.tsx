import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useBi, topicVi } from '../../i18n';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { AdminPageHead, AdminSection, AdminToast, useFocusNext } from './AdminUi';
import { LibraryGroup, LibraryRow, LibraryToolbar, type LibraryStatus } from './LibraryList';
import {
  levelSchema,
  quizCategories,
  structureGroups,
  type QuizCategory,
  type StructureGroup,
} from '../../data/schema';
import { groupLabels } from '../grammar/Grammar';
import ContentForm, { blankItem } from './ContentForm';
import BulkImport from './BulkImport';
import { topicSections } from '../../data/topicSections';
import { STUDY_GROUP_SIZE } from '../../services/vocabularyStudy';
import { ApiError, AuthError } from '../../services/auth';
import {
  deleteContent,
  fetchContentRows,
  hideContent,
  loadContent,
  parseRow,
  saveContent,
  type ContentKind,
  type ContentRow,
} from '../../services/content';

type Item = { id: string } & Record<string, unknown>;
type Entry = { id: string; item: Item | null; status: LibraryStatus; row: ContentRow };

/** Each kind with its icon; the order is the order of the category cards. */
const kinds: { id: ContentKind; icon: IconName; skill: string; vi: string; en: string }[] = [
  { id: 'word', icon: 'vocabulary', skill: 'vocabulary', vi: 'Từ vựng', en: 'Vocabulary' },
  {
    id: 'structure',
    icon: 'grammar',
    skill: 'grammar',
    vi: 'Cấu trúc câu',
    en: 'Sentence patterns',
  },
  { id: 'reading', icon: 'reading', skill: 'reading', vi: 'Bài đọc', en: 'Readings' },
  { id: 'listening', icon: 'listening', skill: 'listening', vi: 'Bài nghe', en: 'Listening' },
  { id: 'dictation', icon: 'keyboard', skill: 'listening', vi: 'Chép chính tả', en: 'Dictation' },
  { id: 'speaking', icon: 'speaking', skill: 'speaking', vi: 'Luyện nói', en: 'Speaking' },
  { id: 'writing', icon: 'writing', skill: 'writing', vi: 'Luyện viết', en: 'Writing' },
  { id: 'translation', icon: 'choice', skill: 'vocabulary', vi: 'Câu dịch', en: 'Translations' },
  {
    id: 'relation',
    icon: 'cards',
    skill: 'vocabulary',
    vi: 'Đồng nghĩa – trái nghĩa',
    en: 'Synonyms & antonyms',
  },
  { id: 'quiz', icon: 'choice', skill: 'grammar', vi: 'Câu hỏi ngữ pháp', en: 'Grammar questions' },
  { id: 'roadmap', icon: 'roadmap', skill: 'reading', vi: 'Lộ trình học', en: 'Learning paths' },
  { id: 'tense', icon: 'grammar', skill: 'grammar', vi: 'Các thì', en: 'Tenses' },
];

/** One line that names an item in the list, whatever its kind. */
function label(kind: ContentKind, item: Item) {
  if (kind === 'word' || kind === 'relation')
    return `${String(item.word)} — ${String(item.meaning)}`;
  if (kind === 'translation') return String((item.en as string[] | undefined)?.[0]);
  if (kind === 'structure') return String(item.formula);
  if (kind === 'quiz') return `${String(item.sentence)} → ${String(item.answer)}`;
  if (kind === 'roadmap') return String((item.title as { vi?: string } | undefined)?.vi);
  if (kind === 'tense') return String((item.name as { vi?: string } | undefined)?.vi);
  if (kind === 'dictation') return String(item.text);
  return String(item.title);
}

/** A fresh id: s### for sentence patterns (their schema requires it), a dated one for the rest. */
function newId(kind: ContentKind, taken: Set<string>) {
  // New tenses need an id the schema accepts: t- and letters only.
  if (kind === 'tense') return `t-new-${Date.now().toString(36).replace(/[0-9]/g, '')}`;
  if (kind === 'structure') {
    for (let n = 101; n < 1000; n++) if (!taken.has(`s${n}`)) return `s${n}`;
  }
  return `a-${kind}-${Date.now().toString(36)}`;
}

/** The library's items of one kind, in the app's order, with whether learners see each one. */
function entries(kind: ContentKind, rows: ContentRow[]): Entry[] {
  return rows
    .filter((row) => row.kind === kind)
    .map((row) => {
      const item = parseRow(row) as Item | null;
      return { id: row.id, item, row, status: row.hidden ? 'hidden' : item ? 'live' : 'invalid' };
    });
}

type Group = {
  key: string;
  /** Vietnamese and English names of the group. */
  name: [string, string];
  total: number;
  /**
   * The visible items. Words come in the same 20-word clusters learners study (numbered from 1);
   * other kinds are one unnumbered block, as their pages show them.
   */
  clusters: { number: number; words: Entry[] }[];
  /** Hidden or invalid items: learners do not see them, so they are in no cluster. */
  other: Entry[];
};
const catalogOrder: string[] = topicSections.flatMap((section) => [...section.topics]);
const levels: string[] = [...levelSchema.options];

/** How each kind is grouped in the list: by topic, by grammar group (patterns) or by level (synonyms). */
function grouping(kind: ContentKind) {
  if (kind === 'structure')
    return {
      key: (item: Item) => String(item.group),
      order: [...structureGroups] as string[],
      name: (key: string): [string, string] => groupLabels[key as StructureGroup] ?? [key, key],
    };
  if (kind === 'quiz')
    return {
      key: (item: Item) => String(item.category),
      order: Object.keys(quizCategories),
      name: (key: string): [string, string] =>
        [...(quizCategories[key as QuizCategory] ?? [key, key])] as [string, string],
    };
  if (kind === 'tense')
    return {
      key: (item: Item) => String(item.group),
      order: ['present', 'past', 'future'],
      name: (key: string): [string, string] =>
        (
          ({
            present: ['Hiện tại', 'Present'],
            past: ['Quá khứ', 'Past'],
            future: ['Tương lai', 'Future'],
          }) as Record<string, [string, string]>
        )[key] ?? [key, key],
    };
  if (kind === 'roadmap')
    return {
      key: (item: Item) => String(item.from),
      order: levels,
      name: (key: string): [string, string] => [`Bắt đầu từ ${key}`, `Starting at ${key}`],
    };
  if (kind === 'relation')
    return {
      key: (item: Item) => String(item.level),
      order: levels,
      name: (key: string): [string, string] => [`Trình độ ${key}`, `Level ${key}`],
    };
  return {
    key: (item: Item) => String(item.topic),
    order: catalogOrder,
    name: (key: string): [string, string] => [topicVi[key] ?? key, key],
  };
}

/** Items in their groups (in the learning pages' order); words are also cut into the learners' clusters. */
function groupsOf(kind: ContentKind, list: Entry[]): Group[] {
  const { key, order, name } = grouping(kind);
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const byKey = new Map<string, Entry[]>();
  for (const entry of list) {
    const source = entry.item ?? (entry.row.data as Item | null);
    const k = source ? key(source) : '—';
    byKey.set(k, [...(byKey.get(k) ?? []), entry]);
  }
  const clustered = kind === 'word';
  return [...byKey]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([k, items]) => {
      const live = items.filter((e) => e.status === 'live');
      // Words: one cluster per 20; other kinds: one block when anything is visible.
      const count = clustered
        ? Math.ceil(live.length / STUDY_GROUP_SIZE)
        : Math.min(live.length, 1);
      return {
        key: k,
        name: name(k),
        total: items.length,
        clusters: Array.from({ length: count }, (_, i) => ({
          number: clustered ? i + 1 : 0,
          words: clustered ? live.slice(i * STUDY_GROUP_SIZE, (i + 1) * STUDY_GROUP_SIZE) : live,
        })),
        other: items.filter((e) => e.status !== 'live'),
      };
    });
}

/** Admin area for the learning content: list, add, edit, hide and restore items of every kind. */
export default function ContentManager() {
  const bi = useBi();
  const [params, setParams] = useSearchParams();
  const requestedKind = params.get('kind');
  const validKind = kinds.some((k) => k.id === requestedKind)
    ? (requestedKind as ContentKind)
    : 'word';
  const [kind, setKind] = useState<ContentKind>(validKind);
  const [rows, setRows] = useState<ContentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [openTopics, setOpenTopics] = useState<Set<string>>(new Set());
  const focusNext = useFocusNext(listHeading);

  useEffect(() => {
    if (requestedKind && kinds.some((k) => k.id === requestedKind)) {
      setKind(requestedKind as ContentKind);
    }
  }, [requestedKind]);

  async function reload() {
    setLoading(true);
    try {
      setRows(await fetchContentRows());
      // The learning pages read the live lists; refresh them so the admin sees the change there too.
      await loadContent(true);
    } catch {
      setError(
        bi(
          'Không tải được học liệu từ máy chủ. Kiểm tra EnglishUp.Api rồi bấm Làm mới.',
          'Could not load the content from the server. Check EnglishUp.Api, then refresh.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (requestedKind === 'guide') return;
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = useMemo(() => entries(kind, rows), [kind, rows]);
  const term = search.trim().toLowerCase();
  const matches = term
    ? all.filter(
        (e) =>
          e.id.toLowerCase().includes(term) ||
          (e.item && label(kind, e.item).toLowerCase().includes(term)),
      )
    : all;
  const isMatch = (e: Entry) =>
    (!onlyIssues || e.status !== 'live') &&
    (!term ||
      e.id.toLowerCase().includes(term) ||
      (e.item !== null && label(kind, e.item).toLowerCase().includes(term)));
  const issueCount = useMemo(() => all.filter((e) => e.status !== 'live').length, [all]);
  // Clusters come from the whole group, so a search keeps each word's real cluster number.
  const groups = useMemo(() => groupsOf(kind, all), [kind, all]);
  const groupWord =
    kind === 'structure' || kind === 'quiz'
      ? bi('nhóm', 'groups')
      : kind === 'relation' || kind === 'roadmap' || kind === 'tense'
        ? bi('trình độ', 'levels')
        : bi('chủ đề', 'topics');
  const counts = Object.fromEntries(kinds.map((k) => [k.id, entries(k.id, rows).length]));
  const current = kinds.find((k) => k.id === kind)!;

  if (requestedKind === 'guide') {
    return <Navigate to="/admin?tab=rag" replace />;
  }

  async function run(action: () => Promise<void>, done: string, focus: string[] = []) {
    setError('');
    setMessage(null);
    setConfirming(null);
    try {
      await action();
      await reload();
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

  function choose(next: ContentKind) {
    setKind(next);
    setEditing(null);
    setImporting(false);
    setSearch('');
    setOnlyIssues(false);
    setConfirming(null);
    setError('');
    const query = new URLSearchParams(params);
    query.set('kind', next);
    setParams(query, { replace: true });
  }

  /** Arrow keys, Home and End move between the category cards and open the one they reach. */
  function onTabKey(event: React.KeyboardEvent) {
    const index = kinds.findIndex((k) => k.id === kind);
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
      Home: -index,
      End: kinds.length - 1 - index,
    };
    if (!(event.key in step)) return;
    event.preventDefault();
    const next = kinds[(index + step[event.key] + kinds.length) % kinds.length];
    choose(next.id);
    tabList.current?.querySelector<HTMLElement>(`#kind-tab-${next.id}`)?.focus();
  }

  function startNew() {
    const taken = new Set(all.map((e) => e.id));
    const template = blankItem(kind, newId(kind, taken));
    setEditing({ item: template, isNew: true });
    setMessage(null);
    setError('');
  }

  const row = (e: Entry) => (
    <LibraryRow
      key={e.id}
      id={e.id}
      title={e.item ? label(kind, e.item) : e.id}
      level={e.item && 'level' in e.item ? String(e.item.level) : undefined}
      status={e.status}
      confirming={confirming === e.id}
      onEdit={() => {
        setEditing({ item: e.item ?? ((e.row.data as Item) || { id: e.id }), isNew: false });
        setMessage(null);
        setError('');
      }}
      onHide={() =>
        void run(
          () => hideContent(kind, e.id, true),
          bi('Đã ẩn khỏi người học.', 'Hidden from learners.'),
          [`${e.id}:show`, `${e.id}:`],
        )
      }
      onShow={() =>
        void run(
          () => hideContent(kind, e.id, false),
          bi('Đã hiện lại cho người học.', 'Shown to learners again.'),
          [`${e.id}:hide`, `${e.id}:`],
        )
      }
      onAskDelete={() => {
        setConfirming(e.id);
        focusNext([`${e.id}:cancel`]);
      }}
      onCancelDelete={() => {
        setConfirming(null);
        focusNext([`${e.id}:delete`]);
      }}
      onDelete={() =>
        void run(() => deleteContent(kind, e.id), bi('Đã xoá vĩnh viễn.', 'Deleted.'))
      }
    />
  );

  const totalLibraryItems = kinds.reduce((sum, k) => sum + (counts[k.id] ?? 0), 0);
  const num = (n: number) => n.toLocaleString(bi('vi-VN', 'en-US'));
  const browsing = !editing && !importing;
  const visibleGroups = groups
    .map((group) => {
      const id = `${kind}:${group.key}`;
      const clusters = group.clusters
        .map((c) => ({ ...c, words: c.words.filter(isMatch) }))
        .filter((c) => c.words.length);
      const other = group.other.filter(isMatch);
      return { group, id, clusters, other };
    })
    .filter(({ clusters, other }) => !(term || onlyIssues) || clusters.length || other.length);
  const unit = (n: number) =>
    kind === 'word'
      ? bi(`${num(n)} từ`, `${num(n)} words`)
      : bi(`${num(n)} mục`, `${num(n)} items`);

  return (
    <>
      <AdminPageHead
        title={bi('Học liệu', 'Content')}
        meta={bi(
          `Tổng cộng ${num(totalLibraryItems)} mục trên ${kinds.length} danh mục kỹ năng`,
          `${num(totalLibraryItems)} items across ${kinds.length} skill categories`,
        )}
      >
        <button
          type="button"
          className="ac-refresh"
          aria-busy={loading}
          disabled={loading}
          onClick={() => void reload()}
        >
          <span className={loading ? 'ac-spin' : undefined} aria-hidden="true">
            <SkillIcon skill="sync" size={16} />
          </span>
          {bi('Làm mới', 'Refresh')}
        </button>
      </AdminPageHead>

      <AdminSection
        id="content-kinds-title"
        number="01"
        title={bi('Danh mục học liệu', 'Content categories')}
        description={bi(
          'Chọn một loại nội dung để xem, sửa, ẩn hoặc thêm mục; con số là tổng mục của loại đó.',
          'Pick a kind of content to browse, edit, hide or add items; the number is its item count.',
        )}
        tools={
          <p className="ac-band-note">
            {bi(`${kinds.length} danh mục`, `${kinds.length} categories`)}
          </p>
        }
      >
        <div
          ref={tabList}
          className="ac-kinds"
          role="tablist"
          aria-label={bi('Loại tài liệu', 'Content kind')}
          onKeyDown={onTabKey}
        >
          {kinds.map((k) => (
            <button
              key={k.id}
              id={`kind-tab-${k.id}`}
              type="button"
              role="tab"
              className="ac-kind"
              aria-selected={k.id === kind}
              aria-controls="content-panel"
              tabIndex={k.id === kind ? 0 : -1}
              onClick={() => choose(k.id)}
            >
              <span className="ac-kind-icon" aria-hidden="true">
                <SkillIcon skill={k.icon} size={18} />
              </span>
              <span className="ac-kind-name">{bi(k.vi, k.en)}</span>
              <span className="ac-kind-count">
                {loading && !rows.length ? '…' : num(counts[k.id] ?? 0)}
              </span>
            </button>
          ))}
        </div>
      </AdminSection>

      <div id="content-panel" role="tabpanel" aria-labelledby={`kind-tab-${kind}`}>
        <AdminSection
          id="content-list-title"
          number="02"
          className="ac-library"
          headingRef={listHeading}
          title={
            <>
              <span className="ac-title-icon" aria-hidden="true">
                <SkillIcon skill={current.icon} size={18} />
              </span>
              {bi(current.vi, current.en)}
            </>
          }
          badge={
            term
              ? bi(
                  `${num(matches.length)}/${num(all.length)} mục khớp · ${groups.length} ${groupWord}`,
                  `${num(matches.length)} of ${num(all.length)} match · ${groups.length} ${groupWord}`,
                )
              : bi(
                  `${num(all.length)} mục · ${groups.length} ${groupWord}`,
                  `${num(all.length)} items · ${groups.length} ${groupWord}`,
                )
          }
          description={
            kind === 'word'
              ? bi(
                  'Chia theo chủ đề rồi theo cụm 20 từ, đúng thứ tự người học gặp; mục ẩn hoặc lỗi nằm riêng.',
                  'Grouped by topic, then into the 20-word clusters learners study; hidden or broken items sit apart.',
                )
              : bi(
                  `Chia theo ${groupWord} như trang học; mục ẩn hoặc lỗi không đến được người học.`,
                  `Grouped by ${groupWord} as the learning pages show them; hidden or broken items never reach learners.`,
                )
          }
          tools={
            browsing &&
            !term &&
            !onlyIssues && (
              <>
                <button
                  type="button"
                  onClick={() => setOpenTopics(new Set(groups.map((g) => `${kind}:${g.key}`)))}
                >
                  {bi('Mở tất cả', 'Expand all')}
                </button>
                <button type="button" onClick={() => setOpenTopics(new Set())}>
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
                kind={kind}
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
                      await saveContent(kind, item);
                      setEditing(null);
                    },
                    bi(`Đã lưu ${item.id} vào cơ sở dữ liệu.`, `Saved ${item.id} to the database.`),
                    [`${item.id}:edit`],
                  )
                }
              />
            </div>
          ) : importing ? (
            <BulkImport
              key={kind}
              kind={kind}
              kindName={bi(current.vi, current.en)}
              rows={rows}
              onDone={reload}
              onClose={() => {
                setImporting(false);
                setTimeout(() => importButton.current?.focus(), 0);
              }}
            />
          ) : (
            <>
              <LibraryToolbar
                searchLabel={bi('Tìm tài liệu', 'Search content')}
                placeholder={bi('Tìm mã, tiêu đề hoặc từ', 'Search id, title or word')}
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
                addLabel={bi(`Thêm ${current.vi.toLowerCase()}`, `Add ${current.en.toLowerCase()}`)}
                onAdd={startNew}
              />

              <div className="ac-groups" aria-busy={loading || undefined}>
                {loading && !rows.length && (
                  <p className="ac-groups-wait">{bi('Đang tải học liệu…', 'Loading content…')}</p>
                )}
                {visibleGroups.map(({ group, id, clusters, other }) => {
                  // A search or issue filter opens every group with a match.
                  const open = Boolean(term) || onlyIssues || openTopics.has(id);
                  return (
                    <LibraryGroup
                      key={id}
                      name={bi(...group.name)}
                      meta={
                        unit(group.total) +
                        (kind === 'word'
                          ? bi(
                              ` · ${group.clusters.length} cụm`,
                              ` · ${group.clusters.length} clusters`,
                            )
                          : '')
                      }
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
                        setOpenTopics((currentOpen) => {
                          const next = new Set(currentOpen);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        })
                      }
                    >
                      {clusters.map((cluster) =>
                        cluster.number ? (
                          <section key={cluster.number} className="ac-cluster">
                            <h4>
                              {bi(`Cụm ${cluster.number}`, `Cluster ${cluster.number}`)}{' '}
                              <small>{unit(cluster.words.length)}</small>
                            </h4>
                            <ul className="ac-items">{cluster.words.map(row)}</ul>
                          </section>
                        ) : (
                          <ul key="all" className="ac-items">
                            {cluster.words.map(row)}
                          </ul>
                        ),
                      )}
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
                    <SkillIcon skill="search" size={20} />
                    <p>
                      {term
                        ? bi(
                            `Không có mục nào khớp “${search.trim()}”.`,
                            `Nothing matches “${search.trim()}”.`,
                          )
                        : onlyIssues
                          ? bi('Không có mục ẩn hay lỗi.', 'No hidden or invalid items.')
                          : bi('Loại này chưa có mục nào.', 'This kind has no items yet.')}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </AdminSection>
      </div>

      <AdminToast message={message} onClose={() => setMessage(null)} />
    </>
  );
}
