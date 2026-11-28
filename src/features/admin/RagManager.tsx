import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBi } from '../../i18n';
import { Notice, PageTitle } from '../../components/shared';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { ApiError } from '../../services/auth';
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

const sourceMeta: Record<string, { icon: IconName; skill: string; vi: string; en: string }> = {
  reading: { icon: 'reading', skill: 'reading', vi: 'Bài đọc', en: 'Reading' },
  listening: { icon: 'listening', skill: 'listening', vi: 'Bài nghe', en: 'Listening' },
  writing: { icon: 'writing', skill: 'writing', vi: 'Luyện viết', en: 'Writing' },
  grammar: { icon: 'grammar', skill: 'grammar', vi: 'Ngữ pháp & Thì', en: 'Grammar & Tenses' },
  speaking: { icon: 'speaking', skill: 'speaking', vi: 'Luyện nói', en: 'Speaking' },
  word: { icon: 'vocabulary', skill: 'vocabulary', vi: 'Từ vựng', en: 'Vocabulary' },
  quiz: { icon: 'choice', skill: 'grammar', vi: 'Câu hỏi ngữ pháp', en: 'Grammar quiz' },
  relation: { icon: 'swap', skill: 'vocabulary', vi: 'Đồng/trái nghĩa', en: 'Word relations' },
  roadmap: { icon: 'roadmap', skill: 'reading', vi: 'Lộ trình học', en: 'Learning paths' },
  guide: { icon: 'assistant', skill: 'assistant', vi: 'Hướng dẫn Tom', en: 'Tutor guide' },
};

const PAGE_SIZE = 20;

/**
 * Admin console for Tutor Tom's RAG knowledge base: coverage across sources, Gemini embedding sync,
 * stale cleanup, retrieval playground, and chunk inspection/deletion.
 */
export default function RagManager() {
  const bi = useBi();
  const [status, setStatus] = useState<RagStatus | null>(null);
  const [chunks, setChunks] = useState<RagChunkPage | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [batchMax, setBatchMax] = useState(100);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [report, setReport] = useState<IngestReport | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [testQuery, setTestQuery] = useState('');
  const [testK, setTestK] = useState(5);
  const [hits, setHits] = useState<RagSearchHit[] | null>(null);

  const loadStatus = useCallback(async () => {
    const next = await fetchRagStatus();
    setStatus(next);
  }, []);

  const loadChunks = useCallback(
    async (nextType = typeFilter, nextSearch = search, nextPage = page) => {
      const next = await fetchRagChunks({
        sourceType: nextType || undefined,
        q: nextSearch,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      setChunks(next);
    },
    [typeFilter, search, page],
  );

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      await Promise.all([loadStatus(), loadChunks()]);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setError(bi('Tài khoản này không có quyền quản trị.', 'This account is not an admin.'));
      } else if (e instanceof ApiError && e.status === 401) {
        setError(
          bi(
            'Phiên đăng nhập đã hết hạn (401). Vui lòng đăng nhập lại.',
            'Session expired (401). Please sign in again.',
          ),
        );
      } else if (e instanceof ApiError && e.status === 404) {
        setError(
          bi(
            'Chưa tìm thấy API RAG trên máy chủ (404). Hãy khởi động lại server EnglishUp.Api với bản build mới nhất.',
            'RAG API endpoint not found (404). Restart EnglishUp.Api with the latest build.',
          ),
        );
      } else {
        const code = e instanceof ApiError && e.status ? ` (HTTP ${e.status})` : '';
        setError(bi(`Không tải được trạng thái RAG${code}.`, `Could not load RAG status${code}.`));
      }
    }
  }, [loadStatus, loadChunks, bi]);

  useEffect(() => {
    const timer = setTimeout(() => void refreshAll(), 150);
    return () => clearTimeout(timer);
  }, [refreshAll]);

  async function runIngest(sourceType?: string) {
    setBusy(sourceType ? `ingest:${sourceType}` : 'ingest');
    setError(null);
    setNotice(null);
    try {
      const res = await ingestRag({ max: batchMax, sourceType });
      setReport(res);
      await refreshAll();
    } catch (e) {
      if (e instanceof ApiError && e.status === 503) {
        setError(
          bi(
            'Đã chạm hạn mức Gemini embedding miễn phí hôm nay (1.000 lượt/ngày) hoặc Gemini tạm thời không phản hồi.',
            'Daily free Gemini embedding quota reached (1,000/day) or Gemini is temporarily unavailable.',
          ),
        );
      } else {
        setError(bi('Đồng bộ embedding thất bại.', 'Embedding sync failed.'));
      }
    } finally {
      setBusy(null);
    }
  }

  async function runCleanup() {
    setBusy('cleanup');
    setError(null);
    setNotice(null);
    try {
      const res = await cleanupRag();
      setNotice(bi(`Đã dọn ${res.removed} đoạn dư thừa.`, `Removed ${res.removed} stale chunks.`));
      await refreshAll();
    } catch {
      setError(bi('Không thể dọn dữ liệu dư thừa.', 'Could not remove stale chunks.'));
    } finally {
      setBusy(null);
    }
  }

  async function removeChunk(id: number) {
    setBusy(`delete:${id}`);
    setError(null);
    setConfirmDelete(null);
    try {
      await deleteRagChunk(id);
      await refreshAll();
    } catch {
      setError(bi('Không xoá được chunk.', 'Could not delete chunk.'));
    } finally {
      setBusy(null);
    }
  }

  async function runSearchTest(e: React.FormEvent) {
    e.preventDefault();
    const q = testQuery.trim();
    if (!q) return;
    setBusy('search');
    setError(null);
    try {
      setHits(await testRagSearch(q, testK));
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError(
          bi(
            'Không truy vấn được Gemini embedding (hết quota hoặc thiếu API key).',
            'Gemini embedding unavailable (quota used up or missing API key).',
          ),
        );
      } else {
        setError(bi('Không thể kiểm thử tìm kiếm RAG.', 'Could not test RAG search.'));
      }
    } finally {
      setBusy(null);
    }
  }

  const coverage =
    status && status.totalSources ? Math.round((status.embedded / status.totalSources) * 100) : 0;
  const totalPages = chunks ? Math.max(1, Math.ceil(chunks.total / chunks.pageSize)) : 1;

  return (
    <div className="rag-manager">
      <PageTitle title={bi('Quản lý RAG', 'RAG management')}>
        <div className="rag-head-actions">
          <Link className="button" to="/admin?tab=content&kind=guide">
            <SkillIcon skill="assistant" size={16} />
            {bi('Hướng dẫn Tom', 'Tom guides')}
          </Link>
          <button type="button" onClick={() => void refreshAll()} disabled={busy !== null}>
            <SkillIcon skill="sync" size={16} />
            {bi('Làm mới', 'Refresh')}
          </button>
        </div>
      </PageTitle>

      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      {report && (
        <Notice>
          {bi(
            `Đồng bộ: +${report.added} mới, ${report.updated} cập nhật, ${report.unchanged} giữ nguyên, -${report.removed} đã dọn, còn ${report.remaining} chờ.`,
            `Synced: +${report.added} added, ${report.updated} updated, ${report.unchanged} unchanged, -${report.removed} removed, ${report.remaining} remaining.`,
          )}
        </Notice>
      )}

      {status && (
        <>
          <section className="rag-kpis" aria-label={bi('Tổng quan kho RAG', 'RAG overview')}>
            <div className="rag-kpi primary-kpi">
              <span className="rag-kpi-label">{bi('Độ phủ', 'Coverage')}</span>
              <strong>{coverage}%</strong>
              <small>
                {status.embedded}/{status.totalSources} {bi('nguồn', 'sources')}
              </small>
              <progress value={status.embedded} max={Math.max(1, status.totalSources)} />
            </div>
            <div className="rag-kpi rag-kpi-chunks">
              <span className="rag-kpi-label">{bi('Đoạn RAG', 'RAG chunks')}</span>
              <strong>{status.totalChunks}</strong>
              <small>
                <code>{status.embeddingModel}</code>
              </small>
            </div>
            <div className={status.pending > 0 ? 'rag-kpi warn' : 'rag-kpi'}>
              <span className="rag-kpi-label">{bi('Chờ đồng bộ', 'Pending')}</span>
              <strong>{status.pending}</strong>
              <small>{bi('Chưa nhúng', 'Not embedded')}</small>
            </div>
            <div className={status.stale > 0 ? 'rag-kpi danger-kpi' : 'rag-kpi'}>
              <span className="rag-kpi-label">{bi('Dư thừa', 'Stale')}</span>
              <strong>{status.stale}</strong>
              <small>{bi('Đã ẩn / xoá', 'Hidden / deleted')}</small>
            </div>
          </section>

          <section className="panel rag-sync-bar" aria-labelledby="rag-sync-title">
            <div className="rag-sync-info">
              <h2 id="rag-sync-title">
                <SkillIcon skill="bolt" size={18} />
                {bi('Đồng bộ Embedding', 'Sync embeddings')}
              </h2>
              <p className="rag-sync-hint">
                {bi(
                  'Nhúng học liệu mới cập nhật vào kho vector hoặc dọn các đoạn đã ẩn/xoá.',
                  'Embed newly updated content into the vector store or clean hidden/deleted chunks.',
                )}
              </p>
            </div>
            <div className="rag-sync-controls">
              <label>
                {bi('Giới hạn lô', 'Batch limit')}
                <select
                  value={batchMax}
                  onChange={(e) => setBatchMax(Number(e.target.value))}
                  disabled={busy !== null}
                >
                  {[50, 100, 250, 500].map((n) => (
                    <option key={n} value={n}>
                      {n} {bi('mục', 'items')}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="primary"
                aria-busy={busy === 'ingest'}
                disabled={busy !== null}
                onClick={() => void runIngest()}
              >
                <SkillIcon skill="sync" size={16} />
                {bi('Đồng bộ mục chờ', 'Sync pending')}
              </button>
              <button
                type="button"
                aria-busy={busy === 'cleanup'}
                disabled={busy !== null || status.stale === 0}
                onClick={() => void runCleanup()}
              >
                <SkillIcon skill="trash" size={16} />
                {bi('Dọn dư thừa', 'Clean stale')} ({status.stale})
              </button>
            </div>
          </section>

          <section className="panel rag-sources" aria-labelledby="rag-sources-title">
            <div className="panel-head">
              <h2 id="rag-sources-title">{bi('Theo loại nguồn', 'By source type')}</h2>
            </div>
            <div className="rag-source-grid">
              {status.byType.map((entry) => {
                const meta = sourceMeta[entry.sourceType] ?? {
                  icon: 'reading' as IconName,
                  skill: 'service',
                  vi: entry.sourceType,
                  en: entry.sourceType,
                };
                const pct = entry.totalSources
                  ? Math.round((entry.embedded / entry.totalSources) * 100)
                  : 100;
                const active = typeFilter === entry.sourceType;
                return (
                  <article
                    key={entry.sourceType}
                    className={active ? 'rag-source-card active' : 'rag-source-card'}
                    data-skill={meta.skill}
                    data-complete={pct === 100 ? 'true' : 'false'}
                  >
                    <div className="rag-source-head">
                      <span className="rag-source-icon" aria-hidden="true">
                        <SkillIcon skill={meta.icon} size={15} />
                      </span>
                      <strong>{bi(meta.vi, meta.en)}</strong>
                      <span className="badge">{pct}%</span>
                    </div>
                    <progress value={entry.embedded} max={Math.max(1, entry.totalSources)} />
                    <div className="rag-source-nums">
                      <span>
                        {entry.embedded}/{entry.totalSources} {bi('đã nhúng', 'embedded')}
                      </span>
                      {entry.pending > 0 && (
                        <span className="rag-pill warn">
                          {entry.pending} {bi('chờ', 'pending')}
                        </span>
                      )}
                      {entry.stale > 0 && (
                        <span className="rag-pill danger">
                          {entry.stale} {bi('dư', 'stale')}
                        </span>
                      )}
                    </div>
                    <div className="rag-source-actions">
                      <button
                        type="button"
                        onClick={() => {
                          const next = active ? '' : entry.sourceType;
                          setTypeFilter(next);
                          setPage(0);
                        }}
                      >
                        {active ? bi('Bỏ lọc', 'Clear') : bi('Xem', 'View')}
                      </button>
                      {entry.pending > 0 && (
                        <button
                          type="button"
                          aria-busy={busy === `ingest:${entry.sourceType}`}
                          disabled={busy !== null}
                          onClick={() => void runIngest(entry.sourceType)}
                        >
                          {bi('Đồng bộ', 'Sync')}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      <section className="panel rag-tester" aria-labelledby="rag-test-title">
        <h2 id="rag-test-title">
          <SkillIcon skill="assistant" size={18} />
          {bi('Kiểm thử tìm kiếm', 'Test retrieval')}
        </h2>
        <form className="rag-test-form" onSubmit={(e) => void runSearchTest(e)}>
          <label className="rag-test-query">
            <span className="sr-only">{bi('Câu hỏi kiểm thử', 'Test query')}</span>
            <input
              type="search"
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              placeholder={bi('Nhập câu hỏi kiểm thử…', 'Enter a test query…')}
            />
          </label>
          <label className="rag-test-k">
            Top K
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
            aria-busy={busy === 'search'}
            disabled={busy !== null || !testQuery.trim()}
          >
            {bi('Tìm thử', 'Search')}
          </button>
        </form>
        {hits && (
          <ol className="rag-hits">
            {hits.length === 0 ? (
              <li className="muted">
                {bi('Không có đoạn nào trong kho.', 'No chunks stored yet.')}
              </li>
            ) : (
              hits.map((hit, idx) => (
                <li key={hit.chunkId} className="rag-hit">
                  <div className="rag-hit-head">
                    <span className="badge">#{idx + 1}</span>
                    <span
                      className="rag-type-tag"
                      data-skill={sourceMeta[hit.sourceType]?.skill ?? 'service'}
                    >
                      {hit.sourceType}
                    </span>
                    <strong>{hit.title}</strong>
                    <code>{hit.sourceId}</code>
                    <span className="rag-score">
                      {bi('Độ khớp', 'Score')}: {(hit.score * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p>{hit.text}</p>
                </li>
              ))
            )}
          </ol>
        )}
      </section>

      <section className="panel rag-chunks" aria-labelledby="rag-chunks-title">
        <div className="rag-chunks-head">
          <h2 id="rag-chunks-title">
            {bi('Đoạn đã nhúng', 'Embedded chunks')} ({chunks?.total ?? 0})
          </h2>
          <div className="rag-chunks-tools">
            <label>
              <span className="sr-only">{bi('Lọc loại nguồn', 'Filter source type')}</span>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">{bi('Tất cả nguồn', 'All sources')}</option>
                {Object.entries(sourceMeta).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {bi(meta.vi, meta.en)} ({key})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">{bi('Tìm chunk', 'Search chunks')}</span>
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder={bi('Tìm tiêu đề, ID, nội dung…', 'Search title, ID, text…')}
              />
            </label>
          </div>
        </div>

        {chunks && chunks.items.length > 0 ? (
          <>
            <ul className="rag-chunk-list">
              {chunks.items.map((chunk) => (
                <li key={chunk.id} className={chunk.stale ? 'rag-chunk stale' : 'rag-chunk'}>
                  <div className="rag-chunk-top">
                    <span
                      className="rag-type-tag"
                      data-skill={sourceMeta[chunk.sourceType]?.skill ?? 'service'}
                    >
                      {chunk.sourceType}
                    </span>
                    <strong>{chunk.title}</strong>
                    <code>{chunk.sourceId}</code>
                    {chunk.stale && (
                      <span className="rag-pill danger">{bi('Dư thừa', 'Stale')}</span>
                    )}
                    <span className="rag-model-tag">{chunk.embeddingModel}</span>
                    {confirmDelete === chunk.id ? (
                      <button
                        type="button"
                        className="danger"
                        disabled={busy !== null}
                        onClick={() => void removeChunk(chunk.id)}
                      >
                        {bi('Xác nhận xoá', 'Confirm delete')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="danger-outline"
                        disabled={busy !== null}
                        onClick={() => setConfirmDelete(chunk.id)}
                      >
                        <SkillIcon skill="trash" size={14} />
                        {bi('Xoá', 'Delete')}
                      </button>
                    )}
                  </div>
                  <p className="rag-chunk-text">{chunk.text}</p>
                </li>
              ))}
            </ul>
            <div className="rag-pager">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                {bi('Trang trước', 'Previous')}
              </button>
              <span className="muted">
                {bi(`Trang ${page + 1}/${totalPages}`, `Page ${page + 1}/${totalPages}`)}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {bi('Trang sau', 'Next')}
              </button>
            </div>
          </>
        ) : (
          <p className="muted">{bi('Không có đoạn nào khớp.', 'No matching chunks.')}</p>
        )}
      </section>
    </div>
  );
}
