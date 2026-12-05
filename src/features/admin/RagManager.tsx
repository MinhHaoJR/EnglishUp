/*
 * THESIS: Tom's knowledge base lives in one calm operational workspace: read the health ledger, manage
 * Tutor Tom's Q&A guides directly alongside embedding controls, test retrieval, and inspect stored passages.
 * OWN-WORLD: The admin shell's tokens (blue #1860c2, teal, white or slate panels, 16px panels, 8px
 * buttons); ledger rows with tabular figures; amber marks what is pending, red what is stale.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBi } from '../../i18n';
import { Notice, PageTitle } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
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
  | { kind: 'error'; error: unknown; failed: [string, string] };

/** Tom's knowledge base: its health, Tutor Tom Q&A guides, retrieval test and stored passages. */
export default function RagManager() {
  const bi = useBi();
  const { num } = useFormat();
  const [status, setStatus] = useState<RagStatus | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);
  const [chunks, setChunks] = useState<RagChunkPage | null>(null);
  const [chunksError, setChunksError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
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

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const pause = setTimeout(() => void loadChunks(), 250);
    return () => clearTimeout(pause);
  }, [loadChunks]);

  const noteText = (note: Note) =>
    note.kind === 'ingest'
      ? bi(
          `Đã nhúng ${num(note.report.added)} đoạn mới, cập nhật ${num(note.report.updated)}, giữ nguyên ${num(note.report.unchanged)}; còn ${num(note.report.remaining)} chờ.`,
          `Embedded ${num(note.report.added)} new, updated ${num(note.report.updated)}, kept ${num(note.report.unchanged)}; ${num(note.report.remaining)} still pending.`,
        )
      : note.kind === 'cleanup'
        ? bi(
            `Đã dọn ${num(note.removed)} đoạn dư thừa.`,
            `Removed ${num(note.removed)} stale passages.`,
          )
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
        await deleteRagChunk(id);
        setConfirmChunk(null);
        await refreshAll();
        return null;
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

  return (
    <div className="rag-page">
      <PageTitle
        title={bi('Quản lý RAG', 'RAG management')}
        meta={
          status
            ? `${status.embeddingModel} · ${bi(`${num(status.totalChunks)} đoạn trong kho`, `${num(status.totalChunks)} passages stored`)}`
            : undefined
        }
      >
        <div className="rag-head-actions">
          <button type="button" onClick={scrollToGuides}>
            <SkillIcon skill="assistant" size={16} />
            {bi('Hướng dẫn Tom', 'Tom guides')}
          </button>
          <button type="button" onClick={() => void refreshAll()} disabled={busy !== null}>
            <SkillIcon skill="sync" size={16} />
            {bi('Làm mới', 'Refresh')}
          </button>
        </div>
      </PageTitle>

      <section className="rag-health" aria-labelledby="rag-health-title">
        <header className="rag-section-head">
          <div className="admin-zone-label">
            <span className="admin-zone-pill">01</span>
            <span>{bi('Đồng bộ dữ liệu vector', 'Vector index health')}</span>
          </div>
          <h2 id="rag-health-title">{bi('Tình trạng kho tri thức', 'Knowledge status')}</h2>
          <p>
            {bi(
              'Theo dõi tỷ lệ học liệu và hướng dẫn đã được nhúng vector để gia sư Tom tìm kiếm chính xác.',
              'Track how many lessons and tutor guides are embedded in the vector index for Tom.',
            )}
          </p>
        </header>
        {status ? (
          <>
            <div className="rag-health-row">
              <dl className="rag-ledger">
                <div data-tone="neutral">
                  <dt>{bi('Nguồn', 'Sources')}</dt>
                  <dd>{num(status.totalSources)}</dd>
                </div>
                <div data-tone="ok">
                  <dt>{bi('Đã nhúng', 'Embedded')}</dt>
                  <dd>{num(status.embedded)}</dd>
                </div>
                <div data-tone={status.pending > 0 ? 'warning' : 'neutral'}>
                  <dt>{bi('Chờ nhúng', 'Pending')}</dt>
                  <dd>{num(status.pending)}</dd>
                </div>
                <div data-tone={status.stale > 0 ? 'danger' : 'neutral'}>
                  <dt>{bi('Dư thừa', 'Stale')}</dt>
                  <dd>{num(status.stale)}</dd>
                </div>
              </dl>
              <div className="rag-health-actions">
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
            <div className="rag-coverage">
              <progress
                value={status.embedded}
                max={Math.max(1, status.totalSources)}
                aria-labelledby="rag-coverage-label"
              />
              <span id="rag-coverage-label">
                {bi(`${coverage}% nguồn đã nhúng`, `${coverage}% of sources embedded`)}
              </span>
            </div>
            <details className="rag-types">
              <summary>
                {bi('Theo loại nguồn', 'By source type')}
                <span className="rag-count">{status.byType.length}</span>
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
                      <span className="sr-only">{bi('Thao tác', 'Actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {status.byType.map((t) => (
                    <tr key={t.sourceType}>
                      <th scope="row">
                        <span className="rag-type">
                          <SkillIcon
                            skill={sourceMeta[t.sourceType]?.icon ?? 'reading'}
                            size={16}
                          />
                          {sourceName(t.sourceType, bi)}
                        </span>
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
                        data-tone={t.pending > 0 ? 'warning' : undefined}
                      >
                        {num(t.pending)}
                      </td>
                      <td
                        className="num"
                        data-label={bi('Dư', 'Stale')}
                        data-tone={t.stale > 0 ? 'danger' : undefined}
                      >
                        {num(t.stale)}
                      </td>
                      <td className="rag-row-actions">
                        <button type="button" onClick={() => showChunks(t.sourceType)}>
                          {bi('Xem đoạn', 'Passages')}
                        </button>
                        {t.pending > 0 && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            aria-busy={busy === `ingest:${t.sourceType}`}
                            onClick={() => void runIngest(t.sourceType)}
                          >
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
          <Notice error>
            {requestError(statusError, bi, [
              'Không tải được tình trạng kho',
              'Could not load the knowledge status',
            ])}
          </Notice>
        ) : (
          <p className="rag-loading" role="status">
            {bi('Đang tải tình trạng kho…', 'Loading the knowledge status…')}
          </p>
        )}
        {healthNote && <Notice error={healthNote.kind === 'error'}>{noteText(healthNote)}</Notice>}
      </section>

      <TutorGuideManager headingRef={guidesHeading} onChanged={() => void refreshAll()} />

      <section className="rag-section" aria-labelledby="rag-test-title">
        <header className="rag-section-head">
          <div className="admin-zone-label">
            <span className="admin-zone-pill">03</span>
            <span>{bi('Kiểm thử truy xuất', 'Retrieval check')}</span>
          </div>
          <h2 id="rag-test-title">{bi('Thử tìm kiếm', 'Test retrieval')}</h2>
          <p>
            {bi(
              'Hỏi như một người học để xem Tom tìm thấy những đoạn nào.',
              'Ask as a learner would to see which passages Tom finds.',
            )}
          </p>
        </header>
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
          <Notice error>
            {requestError(testError, bi, ['Không tìm thử được', 'Could not run the search'])}
          </Notice>
        )}
        {hits &&
          (hits.length === 0 ? (
            <p className="rag-empty">
              {bi('Kho chưa có đoạn nào để tìm.', 'There are no passages to search yet.')}
            </p>
          ) : (
            <ol className="rag-hits">
              {hits.map((hit, i) => (
                <li key={hit.chunkId}>
                  <p className="rag-hit-head">
                    <span className="rag-hit-rank">{i + 1}</span>
                    <strong>{hit.title}</strong>
                    <span className="rag-type">
                      <SkillIcon skill={sourceMeta[hit.sourceType]?.icon ?? 'reading'} size={14} />
                      {sourceName(hit.sourceType, bi)}
                    </span>
                    <span className="rag-hit-score">
                      <span className="rag-score-bar" aria-hidden="true">
                        <span style={{ width: `${Math.max(0, Math.min(1, hit.score)) * 100}%` }} />
                      </span>
                      {bi('Độ khớp', 'Score')} {(hit.score * 100).toFixed(1)}%
                    </span>
                  </p>
                  <p className="rag-hit-text">{hit.text}</p>
                  <code>{hit.sourceId}</code>
                </li>
              ))}
            </ol>
          ))}
      </section>

      <section className="rag-section" aria-labelledby="rag-chunks-title">
        <header className="rag-section-head">
          <div className="admin-zone-label">
            <span className="admin-zone-pill">04</span>
            <span>{bi('Kho đoạn văn bản đã nhúng', 'Embedded passage explorer')}</span>
          </div>
          <h2 id="rag-chunks-title" ref={chunksHeading} tabIndex={-1}>
            {bi('Các đoạn trong kho', 'Stored passages')}
            {chunks && <span className="rag-count">{num(chunks.total)}</span>}
          </h2>
          <p>
            {bi(
              'Lọc theo loại nguồn hoặc từ khoá để kiểm tra nội dung thực tế Tom đang đọc và xoá các đoạn lỗi thời.',
              'Filter by source type or keyword to inspect exact passages Tom reads and remove stale chunks.',
            )}
          </p>
        </header>
        <div className="rag-filters">
          <label className="rag-field">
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
        {chunksNote && <Notice error={chunksNote.kind === 'error'}>{noteText(chunksNote)}</Notice>}
        {chunksError !== null && (
          <Notice error>
            {requestError(chunksError, bi, ['Không tải được các đoạn', 'Could not load passages'])}
          </Notice>
        )}
        {chunks && chunks.items.length > 0 ? (
          <>
            <ul className="rag-chunks">
              {chunks.items.map((chunk) => (
                <li key={chunk.id} className="rag-chunk" data-stale={chunk.stale || undefined}>
                  <div className="rag-chunk-head">
                    <span className="rag-type">
                      <SkillIcon
                        skill={sourceMeta[chunk.sourceType]?.icon ?? 'reading'}
                        size={14}
                      />
                      {sourceName(chunk.sourceType, bi)}
                    </span>
                    <strong>{chunk.title}</strong>
                    <code>{chunk.sourceId}</code>
                    {chunk.stale && (
                      <span className="rag-state" data-state="blocked">
                        {bi('Dư thừa', 'Stale')}
                      </span>
                    )}
                    {status && chunk.embeddingModel !== status.embeddingModel && (
                      <small>{chunk.embeddingModel}</small>
                    )}
                    <span className="rag-chunk-actions">
                      {confirmChunk === chunk.id ? (
                        <>
                          <button
                            type="button"
                            className="danger"
                            disabled={busy !== null}
                            aria-busy={busy === `chunk:${chunk.id}`}
                            onClick={() => void removeChunk(chunk.id)}
                          >
                            {bi('Xác nhận xoá', 'Confirm delete')}
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => setConfirmChunk(null)}
                          >
                            {bi('Huỷ', 'Cancel')}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="danger-outline"
                          disabled={busy !== null}
                          onClick={() => setConfirmChunk(chunk.id)}
                        >
                          <SkillIcon skill="trash" size={14} />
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
              <span className="rag-figures">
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
        ) : (
          chunks && (
            <p className="rag-empty">{bi('Không có đoạn nào khớp.', 'No passages match.')}</p>
          )
        )}
      </section>
    </div>
  );
}
