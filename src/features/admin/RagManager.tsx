import { useCallback, useEffect, useRef, useState } from 'react';
import { useBi } from '../../i18n';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { AdminPageHead, AdminSection, useFocusNext } from './AdminUi';
import {
  cleanupRag,
  deleteRagChunk,
  fetchRagChunks,
  fetchRagStatus,
  ingestRag,
  testRagSearch,
  type IngestReport,
  type RagChunkPage,
  type RagSearchHit,
  type RagStatus,
} from '../../services/admin';
import TutorGuideManager from './TutorGuideManager';
import { requestError, sourceMeta, sourceName, useFormat } from './ragText';
import '../../styles/rag.css';

const PAGE_SIZE = 20;

type Note =
  | { kind: 'ingest'; report: IngestReport }
  | { kind: 'cleanup'; removed: number }
  | { kind: 'deleted' }
  | { kind: 'error'; error: unknown; failed: [string, string] };

/** The kind of source a passage came from, as a small chip with its icon. */
function SourceChip({ type }: { type: string }) {
  const bi = useBi();
  return (
    <span className="rag-source">
      <SkillIcon skill={sourceMeta[type]?.icon ?? 'reading'} size={14} />
      {sourceName(type, bi)}
    </span>
  );
}

/** Where a zone reports the outcome of its last action: a quiet line, or the reason it failed. */
function NoteSlot({ note, text }: { note: Note | null; text: string }) {
  return (
    <>
      <div className="rag-note-slot" role="status" aria-live="polite">
        {note && note.kind !== 'error' && (
          <p className="rag-note">
            <SkillIcon skill="check" size={16} />
            {text}
          </p>
        )}
      </div>
      {note?.kind === 'error' && (
        <div className="ac-alert" role="alert">
          <SkillIcon skill="alert" size={18} />
          <p>{text}</p>
        </div>
      )}
    </>
  );
}

/** Tom's knowledge base: its health, Tutor Tom's guides, a retrieval check and the stored passages. */
export default function RagManager() {
  const bi = useBi();
  const { num } = useFormat();
  const [status, setStatus] = useState<RagStatus | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);
  const [chunks, setChunks] = useState<RagChunkPage | null>(null);
  const [chunksError, setChunksError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [batchMax, setBatchMax] = useState(100);
  const [healthNote, setHealthNote] = useState<Note | null>(null);
  const [chunksNote, setChunksNote] = useState<Note | null>(null);
  const [confirmChunk, setConfirmChunk] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [testQuery, setTestQuery] = useState('');
  const [testK, setTestK] = useState(5);
  const [hits, setHits] = useState<RagSearchHit[] | null>(null);
  const [testError, setTestError] = useState<unknown>(null);
  const chunkRequest = useRef(0);
  const guidesHeading = useRef<HTMLHeadingElement>(null);
  const chunksHeading = useRef<HTMLHeadingElement>(null);
  const focusNext = useFocusNext(chunksHeading);

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await fetchRagStatus());
      setStatusError(null);
    } catch (e) {
      setStatusError(e);
    }
  }, []);

  // Typing in the search starts a request per pause; only the latest answer is shown.
  const loadChunks = useCallback(async () => {
    const ticket = ++chunkRequest.current;
    try {
      const next = await fetchRagChunks({
        sourceType: typeFilter || undefined,
        q: search,
        page,
        pageSize: PAGE_SIZE,
      });
      if (ticket !== chunkRequest.current) return;
      setChunks(next);
      setChunksError(null);
    } catch (e) {
      if (ticket === chunkRequest.current) setChunksError(e);
    }
  }, [typeFilter, search, page]);

  const refreshAll = () => Promise.all([loadStatus(), loadChunks()]);

  async function refresh() {
    setRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const pause = setTimeout(() => void loadChunks(), 250);
    return () => clearTimeout(pause);
  }, [loadChunks]);

  const noteText = (note: Note | null) =>
    !note
      ? ''
      : note.kind === 'ingest'
        ? bi(
            `Đã nhúng ${num(note.report.added)} đoạn mới, cập nhật ${num(note.report.updated)}, giữ nguyên ${num(note.report.unchanged)}; còn ${num(note.report.remaining)} chờ.`,
            `Embedded ${num(note.report.added)} new, updated ${num(note.report.updated)}, kept ${num(note.report.unchanged)}; ${num(note.report.remaining)} still pending.`,
          )
        : note.kind === 'cleanup'
          ? bi(
              `Đã dọn ${num(note.removed)} đoạn dư thừa.`,
              `Removed ${num(note.removed)} stale passages.`,
            )
          : note.kind === 'deleted'
            ? bi('Đã xoá đoạn khỏi kho.', 'The passage was deleted.')
            : requestError(note.error, bi, note.failed);

  async function act(
    key: string,
    action: () => Promise<Note | null>,
    setNote: (note: Note | null) => void,
    failed: [string, string],
  ) {
    setBusy(key);
    setNote(null);
    try {
      setNote(await action());
    } catch (e) {
      setNote({ kind: 'error', error: e, failed });
    } finally {
      setBusy(null);
    }
  }

  const runIngest = (sourceType?: string) =>
    act(
      sourceType ? `ingest:${sourceType}` : 'ingest',
      async () => {
        const report = await ingestRag({ max: batchMax, sourceType });
        await refreshAll();
        return { kind: 'ingest', report };
      },
      setHealthNote,
      ['Không nhúng được', 'Could not embed'],
    );

  const runCleanup = () =>
    act(
      'cleanup',
      async () => {
        const result = await cleanupRag();
        await refreshAll();
        return { kind: 'cleanup', removed: result.removed };
      },
      setHealthNote,
      ['Không dọn được đoạn dư thừa', 'Could not remove stale passages'],
    );

  const removeChunk = (id: number) =>
    act(
      `chunk:${id}`,
      async () => {
        try {
          await deleteRagChunk(id);
        } catch (e) {
          // The confirm stays open; focus returns to it once it is enabled again.
          focusNext([`chunk-${id}:confirm`]);
          throw e;
        }
        setConfirmChunk(null);
        await refreshAll();
        // The row is gone; the list heading takes focus.
        focusNext([]);
        return { kind: 'deleted' };
      },
      setChunksNote,
      ['Không xoá được đoạn', 'Could not delete the passage'],
    );

  function scrollToGuides() {
    const heading = guidesHeading.current;
    heading?.scrollIntoView?.({ block: 'start' });
    heading?.focus({ preventScroll: true });
  }

  function showChunks(sourceType: string, q = '') {
    setTypeFilter(sourceType);
    setSearch(q);
    setPage(0);
    const heading = chunksHeading.current;
    heading?.scrollIntoView?.({ block: 'start' });
    heading?.focus({ preventScroll: true });
  }

  async function runSearchTest(event: React.FormEvent) {
    event.preventDefault();
    const query = testQuery.trim();
    if (!query) return;
    setBusy('search');
    setTestError(null);
    try {
      setHits(await testRagSearch(query, testK));
    } catch (e) {
      setTestError(e);
    } finally {
      setBusy(null);
    }
  }

  const coverage =
    status && status.totalSources > 0
      ? Math.floor((status.embedded * 100) / status.totalSources)
      : 100;
  const totalPages = chunks ? Math.max(1, Math.ceil(chunks.total / chunks.pageSize)) : 1;

  const tiles: {
    key: string;
    tone: string;
    icon: IconName;
    label: string;
    value: number;
    note: string;
  }[] = status
    ? [
        {
          key: 'sources',
          tone: 'teal',
          icon: 'file',
          label: bi('Nguồn', 'Sources'),
          value: status.totalSources,
          note: bi(
            'Học liệu và hướng dẫn cần có trong kho',
            'Lessons and guides the index should hold',
          ),
        },
        {
          key: 'embedded',
          tone: 'emerald',
          icon: 'check',
          label: bi('Đã nhúng', 'Embedded'),
          value: status.embedded,
          note: bi(
            `${coverage}% tổng số nguồn; Tom tìm được`,
            `${coverage}% of all sources; Tom can find them`,
          ),
        },
        {
          key: 'pending',
          tone: status.pending > 0 ? 'amber' : 'neutral',
          icon: 'clock',
          label: bi('Chờ nhúng', 'Pending'),
          value: status.pending,
          note:
            status.pending > 0
              ? bi('Chưa có vector; Tom chưa tìm thấy', 'No vector yet; Tom cannot find them')
              : bi('Không còn nguồn nào chờ', 'Nothing is waiting'),
        },
        {
          key: 'stale',
          tone: status.stale > 0 ? 'crimson' : 'neutral',
          icon: 'trash',
          label: bi('Dư thừa', 'Stale'),
          value: status.stale,
          note:
            status.stale > 0
              ? bi('Nguồn đã đổi hoặc bị xoá; nên dọn', 'Their source changed or is gone')
              : bi('Kho không có đoạn cũ', 'No outdated passages'),
        },
      ]
    : [];

  return (
    <>
      <AdminPageHead
        title={bi('Quản lý RAG', 'RAG management')}
        meta={
          status
            ? `${status.embeddingModel} · ${bi(`${num(status.totalChunks)} đoạn trong kho`, `${num(status.totalChunks)} passages stored`)}`
            : undefined
        }
      >
        <button type="button" onClick={scrollToGuides}>
          <SkillIcon skill="assistant" size={16} />
          {bi('Hướng dẫn Tom', 'Tom guides')}
        </button>
        <button
          type="button"
          className="ac-refresh"
          aria-busy={refreshing}
          disabled={busy !== null || refreshing}
          onClick={() => void refresh()}
        >
          <span className={refreshing ? 'ac-spin' : undefined} aria-hidden="true">
            <SkillIcon skill="sync" size={16} />
          </span>
          {bi('Làm mới', 'Refresh')}
        </button>
      </AdminPageHead>

      <AdminSection
        id="rag-health-title"
        number="01"
        title={bi('Tình trạng kho tri thức', 'Knowledge index')}
        description={bi(
          'Bao nhiêu học liệu và hướng dẫn đã thành vector để Tom tìm được; nhúng phần còn chờ, dọn phần dư.',
          'How much of the content and guides Tom can already search; embed what waits, remove what is stale.',
        )}
        tools={
          <p className="ac-band-note">
            {bi(
              'Gemini miễn phí: 1.000 lượt nhúng mỗi ngày',
              'Gemini free tier: 1,000 embeddings a day',
            )}
          </p>
        }
      >
        {status ? (
          <>
            <ul className="ac-kpis rag-stats" aria-label={bi('Số liệu kho', 'Index figures')}>
              {tiles.map((t) => (
                <li key={t.key} className="ac-kpi" data-tone={t.tone}>
                  <div className="ac-kpi-head">
                    <span className="ac-kpi-icon" aria-hidden="true">
                      <SkillIcon skill={t.icon} size={17} />
                    </span>
                    <p className="ac-kpi-label">{t.label}</p>
                  </div>
                  <p className="ac-kpi-value">{num(t.value)}</p>
                  <p className="ac-kpi-note">{t.note}</p>
                </li>
              ))}
            </ul>

            <div className="rag-run">
              <div className="rag-coverage">
                <p className="rag-coverage-head">
                  <span id="rag-coverage-label">
                    {bi(`${coverage}% nguồn đã nhúng`, `${coverage}% of sources embedded`)}
                  </span>
                  <span className="rag-coverage-count">
                    {num(status.embedded)}/{num(status.totalSources)}
                  </span>
                </p>
                <progress
                  value={status.embedded}
                  max={Math.max(1, status.totalSources)}
                  aria-labelledby="rag-coverage-label"
                />
              </div>
              <div className="rag-run-actions">
                <label className="rag-batch">
                  <span>{bi('Mỗi lần', 'Per run')}</span>
                  <select
                    value={batchMax}
                    disabled={busy !== null}
                    onChange={(e) => setBatchMax(Number(e.target.value))}
                  >
                    {[50, 100, 250, 500].map((n) => (
                      <option key={n} value={n}>
                        {num(n)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={status.pending > 0 ? 'primary' : undefined}
                  disabled={busy !== null || status.pending === 0}
                  aria-busy={busy === 'ingest'}
                  onClick={() => void runIngest()}
                >
                  <SkillIcon skill="bolt" size={16} />
                  {bi('Nhúng mục chờ', 'Embed pending')}
                </button>
                <button
                  type="button"
                  className={status.stale > 0 ? 'danger-outline' : undefined}
                  disabled={busy !== null || status.stale === 0}
                  aria-busy={busy === 'cleanup'}
                  onClick={() => void runCleanup()}
                >
                  <SkillIcon skill="trash" size={16} />
                  {bi('Dọn dư thừa', 'Remove stale')}
                </button>
              </div>
            </div>

            <NoteSlot note={healthNote} text={noteText(healthNote)} />

            <details className="rag-types">
              <summary>
                <SkillIcon skill="chevron" size={16} />
                <span className="rag-types-title">
                  {bi('Theo loại nguồn', 'By source type')}
                </span>{' '}
                <span className="ac-count">{status.byType.length}</span>
              </summary>
              <table className="rag-table">
                <thead>
                  <tr>
                    <th scope="col">{bi('Loại nguồn', 'Source type')}</th>
                    <th scope="col" className="num">
                      {bi('Nguồn', 'Sources')}
                    </th>
                    <th scope="col" className="num">
                      {bi('Đã nhúng', 'Embedded')}
                    </th>
                    <th scope="col" className="num">
                      {bi('Chờ', 'Pending')}
                    </th>
                    <th scope="col" className="num">
                      {bi('Dư', 'Stale')}
                    </th>
                    <th scope="col">
                      <span className="ac-sr">{bi('Thao tác', 'Actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {status.byType.map((t) => (
                    <tr key={t.sourceType}>
                      <th scope="row">
                        <SourceChip type={t.sourceType} />
                      </th>
                      <td className="num" data-label={bi('Nguồn', 'Sources')}>
                        {num(t.totalSources)}
                      </td>
                      <td className="num" data-label={bi('Đã nhúng', 'Embedded')}>
                        {num(t.embedded)}
                      </td>
                      <td
                        className="num"
                        data-label={bi('Chờ', 'Pending')}
                        data-tone={t.pending > 0 ? 'amber' : undefined}
                      >
                        {num(t.pending)}
                      </td>
                      <td
                        className="num"
                        data-label={bi('Dư', 'Stale')}
                        data-tone={t.stale > 0 ? 'crimson' : undefined}
                      >
                        {num(t.stale)}
                      </td>
                      <td className="rag-row-actions">
                        <button type="button" onClick={() => showChunks(t.sourceType)}>
                          <SkillIcon skill="eye" size={15} />
                          {bi('Xem đoạn', 'Passages')}
                        </button>
                        {t.pending > 0 && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            aria-busy={busy === `ingest:${t.sourceType}`}
                            onClick={() => void runIngest(t.sourceType)}
                          >
                            <SkillIcon skill="bolt" size={15} />
                            {bi('Nhúng', 'Embed')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : statusError ? (
          <div className="ac-alert" role="alert">
            <SkillIcon skill="alert" size={18} />
            <p>
              {requestError(statusError, bi, [
                'Không tải được tình trạng kho',
                'Could not load the knowledge status',
              ])}
            </p>
          </div>
        ) : (
          <div className="rag-wait" role="status">
            <span className="ac-skeleton" />
            <span className="ac-sr">
              {bi('Đang tải tình trạng kho…', 'Loading the knowledge status…')}
            </span>
          </div>
        )}
      </AdminSection>

      <TutorGuideManager headingRef={guidesHeading} onChanged={() => void refreshAll()} />

      <AdminSection
        id="rag-test-title"
        number="03"
        title={bi('Thử truy xuất', 'Test retrieval')}
        description={bi(
          'Hỏi như một người học để xem Tom lấy ra những đoạn nào và khớp đến đâu.',
          'Ask as a learner would to see which passages Tom pulls out and how closely they match.',
        )}
      >
        <form className="rag-test" onSubmit={(e) => void runSearchTest(e)}>
          <label className="rag-field rag-test-query">
            <span>{bi('Câu hỏi', 'Question')}</span>
            <input
              type="search"
              value={testQuery}
              placeholder={bi(
                'Ví dụ: khi nào dùng despite?',
                'For example: when do I use despite?',
              )}
              onChange={(e) => setTestQuery(e.target.value)}
            />
          </label>
          <label className="rag-field rag-test-k">
            <span>{bi('Số đoạn', 'Passages')}</span>
            <select value={testK} onChange={(e) => setTestK(Number(e.target.value))}>
              {[3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="primary"
            disabled={busy !== null || !testQuery.trim()}
            aria-busy={busy === 'search'}
          >
            <SkillIcon skill="search" size={16} />
            {bi('Tìm thử', 'Search')}
          </button>
        </form>
        {testError !== null && (
          <div className="ac-alert" role="alert">
            <SkillIcon skill="alert" size={18} />
            <p>{requestError(testError, bi, ['Không tìm thử được', 'Could not run the search'])}</p>
          </div>
        )}
        {hits &&
          (hits.length === 0 ? (
            <div className="ac-empty rag-empty">
              <SkillIcon skill="search" size={20} />
              <p>{bi('Kho chưa có đoạn nào để tìm.', 'There are no passages to search yet.')}</p>
            </div>
          ) : (
            <ol className="rag-hits">
              {hits.map((hit, i) => (
                <li key={hit.chunkId} className="rag-hit">
                  <span className="rag-hit-rank" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="rag-hit-main">
                    <p className="rag-hit-head">
                      <strong>{hit.title}</strong>
                      <SourceChip type={hit.sourceType} />
                    </p>
                    <p className="rag-hit-text">{hit.text}</p>
                    <code className="ac-id">{hit.sourceId}</code>
                  </div>
                  <div className="rag-hit-score">
                    <span className="rag-score-label">
                      {bi('Độ khớp', 'Score')} {(hit.score * 100).toFixed(1)}%
                    </span>
                    <span className="rag-score-bar" aria-hidden="true">
                      <span style={{ width: `${Math.max(0, Math.min(1, hit.score)) * 100}%` }} />
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          ))}
      </AdminSection>

      <AdminSection
        id="rag-chunks-title"
        number="04"
        headingRef={chunksHeading}
        title={bi('Các đoạn trong kho', 'Stored passages')}
        badge={
          chunks ? bi(`${num(chunks.total)} đoạn`, `${num(chunks.total)} passages`) : undefined
        }
        description={bi(
          'Lọc theo loại nguồn hoặc từ khoá để đọc đúng đoạn Tom đang dùng; đoạn dư thừa được tô đỏ và có thể xoá.',
          'Filter by source type or keyword to read the exact passages Tom uses; stale ones are marked red and can be deleted.',
        )}
      >
        <NoteSlot note={chunksNote} text={noteText(chunksNote)} />
        {chunksError !== null && (
          <div className="ac-alert" role="alert">
            <SkillIcon skill="alert" size={18} />
            <p>
              {requestError(chunksError, bi, [
                'Không tải được các đoạn',
                'Could not load passages',
              ])}
            </p>
          </div>
        )}
        <div className="ac-toolbar rag-filters">
          <label className="rag-field rag-filter-type">
            <span>{bi('Loại nguồn', 'Source type')}</span>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">{bi('Tất cả', 'All')}</option>
              {Object.keys(sourceMeta).map((key) => (
                <option key={key} value={key}>
                  {sourceName(key, bi)}
                </option>
              ))}
            </select>
          </label>
          <label className="rag-field rag-filter-search">
            <span>{bi('Tìm trong kho', 'Search passages')}</span>
            <input
              type="search"
              value={search}
              placeholder={bi('Tiêu đề, mã nguồn hoặc nội dung', 'Title, source ID or text')}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
        </div>
        <div className="rag-chunks-frame">
          {chunks && chunks.items.length > 0 ? (
            <>
              <ul className="rag-chunks">
                {chunks.items.map((chunk) => (
                  <li key={chunk.id} className="rag-chunk" data-stale={chunk.stale || undefined}>
                    <div className="rag-chunk-head">
                      <SourceChip type={chunk.sourceType} />
                      <strong className="rag-chunk-title">{chunk.title}</strong>
                      <code className="ac-id">{chunk.sourceId}</code>
                      {chunk.stale && (
                        <span className="ac-status" data-tone="crimson">
                          {bi('Dư thừa', 'Stale')}
                        </span>
                      )}
                      {status && chunk.embeddingModel !== status.embeddingModel && (
                        <span className="ac-status" data-tone="amber">
                          {chunk.embeddingModel}
                        </span>
                      )}
                      <span className="rag-chunk-actions">
                        {confirmChunk === chunk.id ? (
                          <span className="ac-confirm" data-kind="delete">
                            <button
                              type="button"
                              className="danger"
                              data-action={`chunk-${chunk.id}:confirm`}
                              disabled={busy !== null}
                              aria-busy={busy === `chunk:${chunk.id}`}
                              onClick={() => void removeChunk(chunk.id)}
                            >
                              <SkillIcon skill="trash" size={15} />
                              {bi('Xác nhận xoá', 'Confirm delete')}
                            </button>
                            <button
                              type="button"
                              data-action={`chunk-${chunk.id}:cancel`}
                              disabled={busy !== null}
                              onClick={() => {
                                setConfirmChunk(null);
                                focusNext([`chunk-${chunk.id}:delete`]);
                              }}
                            >
                              {bi('Huỷ', 'Cancel')}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="danger-outline"
                            data-action={`chunk-${chunk.id}:delete`}
                            disabled={busy !== null}
                            onClick={() => {
                              setConfirmChunk(chunk.id);
                              focusNext([`chunk-${chunk.id}:cancel`]);
                            }}
                          >
                            <SkillIcon skill="trash" size={15} />
                            {bi('Xoá', 'Delete')}
                          </button>
                        )}
                      </span>
                    </div>
                    <p className="rag-chunk-text">{chunk.text}</p>
                  </li>
                ))}
              </ul>
              <nav className="rag-pager" aria-label={bi('Trang', 'Pages')}>
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  {bi('Trang trước', 'Previous')}
                </button>
                <span className="rag-page-no">
                  {bi(`Trang ${page + 1}/${totalPages}`, `Page ${page + 1} of ${totalPages}`)}
                </span>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {bi('Trang sau', 'Next')}
                </button>
              </nav>
            </>
          ) : chunks ? (
            <div className="ac-empty">
              <SkillIcon skill="search" size={20} />
              <p>{bi('Không có đoạn nào khớp.', 'No passages match.')}</p>
            </div>
          ) : (
            !chunksError && (
              <p className="ac-groups-wait" role="status">
                {bi('Đang tải các đoạn…', 'Loading passages…')}
              </p>
            )
          )}
        </div>
      </AdminSection>
    </>
  );
}
