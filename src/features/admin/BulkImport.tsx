import { useEffect, useMemo, useRef, useState } from 'react';
import { useBi, topicVi } from '../../i18n';
import SkillIcon from '../../components/SkillIcon';
import { levelSchema } from '../../data/schema';
import { topicSections } from '../../data/topicSections';
import {
  bulkAddContent,
  FILL_BATCH,
  fillWords,
  type BulkResult,
  type ContentKind,
  type ContentRow,
} from '../../services/content';
import {
  analyze,
  applyFill,
  csvSupported,
  ImportError,
  readImportFile,
  sampleCsv,
  sampleJson,
  summarize,
  type Draft,
  type RowStatus,
} from '../../services/contentImport';
import '../../styles/bulk-import.css';

const topics: string[] = topicSections.flatMap((section) => [...section.topics]);
const PAGE = 200;

type Filter = 'all' | RowStatus;
type StepState = 'done' | 'current' | 'upcoming';

/** Saves text as a file through a temporary link; no server involved. */
function download(name: string, content: string, type: string) {
  try {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // A browser without object URLs simply cannot save the sample.
  }
}

/**
 * Adds many learning items at once from a CSV, Word or JSON file read in the browser. Each row is checked
 * against the app's schema and the library before anything is sent; only new, valid rows go to the server.
 */
export default function BulkImport({
  kind,
  kindName,
  rows,
  onClose,
  onDone,
}: {
  kind: ContentKind;
  /** The kind's name in the current language ("Từ vựng"). */
  kindName: string;
  /** The library as it is now; rows already in it are shown as "Đã có". */
  rows: ContentRow[];
  onClose: () => void;
  /** Called after items were added, so the list reloads. */
  onDone: () => void | Promise<void>;
}) {
  const bi = useBi();
  const heading = useRef<HTMLHeadingElement>(null);
  const [fileName, setFileName] = useState('');
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [aiFilled, setAiFilled] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const [defaults, setDefaults] = useState({ level: 'A1', topic: topics[0] });
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [fillNote, setFillNote] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);
  const busy = sending || progress !== null;
  const isWord = kind === 'word';

  useEffect(() => heading.current?.focus(), []);

  const preview = useMemo(
    () => (drafts ? analyze(kind, drafts, rows, isWord ? defaults : {}) : []),
    [kind, drafts, rows, defaults, isWord],
  );
  const counts = useMemo(() => summarize(preview), [preview]);
  const visible = preview.filter((r) => filter === 'all' || r.status === filter);

  const statusName: Record<RowStatus, string> = {
    new: bi('Mới', 'New'),
    duplicate: bi('Trùng trong file', 'Repeated in file'),
    exists: bi('Đã có', 'Already there'),
    invalid: bi('Lỗi', 'Error'),
  };

  async function load(file: File | undefined) {
    if (!file) return;
    setError('');
    setResult(null);
    setFillNote('');
    setFilter('all');
    setShown(PAGE);
    setAiFilled(new Set());
    try {
      const read = await readImportFile(kind, file);
      if (!read.length)
        throw new ImportError(['File không có dòng dữ liệu nào.', 'The file has no data rows.']);
      setFileName(file.name);
      setDrafts(read);
    } catch (e) {
      setDrafts(null);
      setFileName('');
      setError(
        e instanceof ImportError
          ? bi(...e.label)
          : bi('Không đọc được file này.', 'Could not read this file.'),
      );
    }
  }

  async function fill() {
    if (!drafts) return;
    const targets = preview.filter((r) => r.status === 'new' && r.needsFill);
    if (!targets.length) return;
    setFillNote('');
    setProgress({ done: 0, total: targets.length });
    const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
    const { results, failedStatus } = await fillWords(
      targets.map((r) => ({
        word: text(r.draft.word),
        meaning: text(r.draft.meaning) || undefined,
        pos: text(r.draft.pos) || undefined,
        level: text(r.draft.level) || defaults.level,
        topic: text(r.draft.topic) || defaults.topic,
      })),
      (done) => setProgress({ done, total: targets.length }),
    );
    const next = [...drafts];
    const touched = new Set(aiFilled);
    results.forEach((filled, i) => {
      if (!filled) return;
      next[targets[i].index] = applyFill(next[targets[i].index], filled);
      touched.add(targets[i].index);
    });
    const done = results.filter(Boolean).length;
    setDrafts(next);
    setAiFilled(touched);
    setProgress(null);
    setFillNote(
      failedStatus === undefined
        ? bi(
            `AI đã điền ${done} mục. Hãy xem lại trước khi thêm.`,
            `The AI filled ${done} items. Review them before adding.`,
          )
        : failedStatus === 503
          ? bi(
              `AI đang bận hoặc hết lượt dùng. Đã điền ${done}/${targets.length} mục; hãy thử lại sau.`,
              `The AI is busy or out of quota. Filled ${done} of ${targets.length}; try again later.`,
            )
          : failedStatus === 502
            ? bi(
                `AI trả lỗi. Đã điền ${done}/${targets.length} mục; hãy thử lại.`,
                `The AI returned an error. Filled ${done} of ${targets.length}; try again.`,
              )
            : failedStatus === 403
              ? bi('Tài khoản này không còn quyền quản trị.', 'This account is no longer an admin.')
              : bi(
                  `Không gọi được AI. Đã điền ${done}/${targets.length} mục; kiểm tra kết nối rồi thử lại.`,
                  `Could not reach the AI. Filled ${done} of ${targets.length}; check the connection and try again.`,
                ),
    );
  }

  async function send() {
    const items = preview.filter((r) => r.status === 'new' && r.item).map((r) => r.item!);
    if (!items.length) return;
    setSending(true);
    setError('');
    const outcome = await bulkAddContent(kind, items);
    setSending(false);
    setResult(outcome);
    if (outcome.added.length) await onDone();
  }

  function reset() {
    setDrafts(null);
    setFileName('');
    setResult(null);
    setError('');
    setFillNote('');
    setFilter('all');
    setShown(PAGE);
    setAiFilled(new Set());
  }

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: bi('Tất cả', 'All'), count: counts.total },
    { id: 'new', label: statusName.new, count: counts.new },
    { id: 'duplicate', label: statusName.duplicate, count: counts.duplicate },
    { id: 'exists', label: statusName.exists, count: counts.exists },
    { id: 'invalid', label: statusName.invalid, count: counts.invalid },
  ];
  const skippedBy = (reason: 'invalid' | 'exists' | 'duplicate') =>
    result?.skipped.filter((s) => s.reason === reason).length ?? 0;
  const jsonOnly = !csvSupported(kind);
  const formats = jsonOnly ? ['.JSON'] : ['.CSV', '.DOCX', '.JSON'];

  const stepItems: { num: number; label: string; state: StepState }[] = isWord
    ? [
        {
          num: 1,
          label: bi('Chọn file & mẫu', 'File & template'),
          state: result || drafts ? 'done' : 'current',
        },
        {
          num: 2,
          label: bi('Mặc định', 'Defaults'),
          state: result || drafts ? 'done' : 'upcoming',
        },
        {
          num: 3,
          label: bi('Xem trước & AI', 'Preview & AI'),
          state: result ? 'done' : drafts ? 'current' : 'upcoming',
        },
        {
          num: 4,
          label: bi('Xác nhận nhập', 'Confirm import'),
          state: result ? 'done' : drafts && counts.ready > 0 ? 'current' : 'upcoming',
        },
      ]
    : [
        {
          num: 1,
          label: bi('Chọn file & mẫu', 'File & template'),
          state: result || drafts ? 'done' : 'current',
        },
        {
          num: 2,
          label: bi('Xem trước', 'Preview'),
          state: result ? 'done' : drafts ? 'current' : 'upcoming',
        },
        {
          num: 3,
          label: bi('Xác nhận nhập', 'Confirm import'),
          state: result ? 'done' : drafts && counts.ready > 0 ? 'current' : 'upcoming',
        },
      ];

  return (
    <section
      className="bulk-import"
      role="dialog"
      aria-labelledby="bulk-import-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="bulk-head">
        <div className="bulk-head-lead">
          <span className="bulk-head-icon" aria-hidden="true">
            <SkillIcon skill="upload" size={19} />
          </span>
          <div className="bulk-head-text">
            <h3 id="bulk-import-title" ref={heading} tabIndex={-1}>
              {bi(`Nhập nhiều mục: ${kindName}`, `Bulk import: ${kindName}`)}
            </h3>
            <div className="bulk-formats" aria-hidden="true">
              {formats.map((ext) => (
                <span key={ext} className="bulk-format-chip">
                  {ext}
                </span>
              ))}
            </div>
          </div>
        </div>
        <button type="button" className="bulk-close" onClick={onClose} disabled={busy}>
          <SkillIcon skill="close" size={16} />
          {bi('Đóng', 'Close')}
        </button>
      </header>

      <div className="bulk-body">
        {/* Step bar uses non-list elements so listitem queries only match preview rows. */}
        <div className="bulk-steps" aria-label={bi('Các bước nhập học liệu', 'Import steps')}>
          {stepItems.map((step) => (
            <div key={step.num} className="bulk-step" data-state={step.state}>
              <span className="bulk-step-badge" aria-hidden="true">
                {step.state === 'done' ? <SkillIcon skill="check" size={13} /> : step.num}
              </span>
              <span className="bulk-step-name">{step.label}</span>
            </div>
          ))}
        </div>

        {!result && (
          <>
            <div className="bulk-section">
              <div className="bulk-step-head">
                <span className="bulk-step-num" aria-hidden="true">
                  1
                </span>
                <span>{bi('Chọn file và file mẫu', 'Choose file and template')}</span>
              </div>
              <p className="bulk-hint">
                {jsonOnly
                  ? bi(
                      'Loại này có nhiều hàng lồng nhau (câu hỏi, chặng…), nên chỉ nhận file .json: một mảng các mục.',
                      'This kind has nested rows (questions, stages…), so it takes a .json file only: an array of items.',
                    )
                  : isWord
                    ? bi(
                        'Nhận .csv (hàng đầu là tiêu đề cột), .docx (bảng hoặc dòng "từ: nghĩa") và .json. Dòng chỉ có từ và nghĩa có thể nhờ AI điền phần còn lại. File được đọc ngay trong trình duyệt.',
                        'Accepts .csv (first row names the columns), .docx (tables or "word: meaning" lines) and .json. Rows with just a word and meaning can be completed by the AI. The file is read in your browser.',
                      )
                    : bi(
                        'Nhận .csv (hàng đầu là tiêu đề cột, danh sách cách nhau bằng " | "), .docx (bảng có hàng tiêu đề) và .json. File được đọc ngay trong trình duyệt.',
                        'Accepts .csv (first row names the columns, lists separated by " | "), .docx (tables with a header row) and .json. The file is read in your browser.',
                      )}
              </p>

              <div className="bulk-pick">
                <label
                  className={dragging ? 'bulk-drop dragging' : 'bulk-drop'}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    void load(event.dataTransfer.files[0]);
                  }}
                >
                  <span className="bulk-drop-icon" aria-hidden="true">
                    <SkillIcon skill="upload" size={20} />
                  </span>
                  <span className="bulk-drop-text">
                    <strong>{bi('Chọn file để nhập', 'Choose a file to import')}</strong>
                    {fileName ? (
                      <span className="bulk-file-chip">{fileName}</span>
                    ) : (
                      <small>
                        {jsonOnly
                          ? bi('hoặc kéo thả file .json vào đây', 'or drop a .json file here')
                          : bi(
                              'hoặc kéo thả file .csv, .docx, .json vào đây',
                              'or drop a .csv, .docx or .json file here',
                            )}
                      </small>
                    )}
                  </span>
                  <input
                    type="file"
                    accept={jsonOnly ? '.json' : '.csv,.docx,.json'}
                    disabled={busy}
                    aria-label={bi('Chọn file học liệu', 'Choose a content file')}
                    onChange={(event) => {
                      void load(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="bulk-template"
                  onClick={() =>
                    jsonOnly
                      ? download(`mau-${kind}.json`, sampleJson(kind), 'application/json')
                      : download(`mau-${kind}.csv`, sampleCsv(kind), 'text/csv;charset=utf-8')
                  }
                >
                  <SkillIcon skill="download" size={16} />
                  {jsonOnly
                    ? bi('Tải file mẫu JSON', 'Download a JSON sample')
                    : bi('Tải file mẫu CSV', 'Download a CSV sample')}
                </button>
              </div>
            </div>

            {isWord && (
              <div className="bulk-section">
                <div className="bulk-step-head">
                  <span className="bulk-step-num" aria-hidden="true">
                    2
                  </span>
                  <span>{bi('Thiết lập mặc định', 'Default values')}</span>
                </div>
                <div className="bulk-defaults">
                  <label>
                    {bi('Trình độ mặc định', 'Default level')}
                    <select
                      value={defaults.level}
                      onChange={(e) => setDefaults({ ...defaults, level: e.target.value })}
                    >
                      {levelSchema.options.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {bi('Chủ đề mặc định', 'Default topic')}
                    <select
                      value={defaults.topic}
                      onChange={(e) => setDefaults({ ...defaults, topic: e.target.value })}
                    >
                      {topics.map((topic) => (
                        <option key={topic} value={topic}>
                          {bi(topicVi[topic] ?? topic, topic)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>
                    {bi(
                      'Dùng cho các dòng không ghi trình độ hay chủ đề.',
                      'Used for rows that give no level or topic.',
                    )}
                  </small>
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}

        {drafts && !result && (
          <>
            <div className="bulk-section">
              <div className="bulk-step-head">
                <span className="bulk-step-num" aria-hidden="true">
                  {isWord ? 3 : 2}
                </span>
                <span>
                  {isWord
                    ? bi('Xem trước và điền bằng AI', 'Preview and AI fill')
                    : bi('Xem trước dữ liệu', 'Preview rows')}
                </span>
              </div>

              <p className="bulk-summary" role="status">
                {bi(
                  `${counts.total} dòng: ${counts.new} mới, ${counts.duplicate} trùng trong file, ${counts.exists} đã có, ${counts.invalid} lỗi.`,
                  `${counts.total} rows: ${counts.new} new, ${counts.duplicate} repeated in the file, ${counts.exists} already there, ${counts.invalid} with errors.`,
                )}
              </p>

              {isWord && counts.fill > 0 && (
                <div className="bulk-fill">
                  <button type="button" onClick={() => void fill()} disabled={busy}>
                    <SkillIcon skill="bolt" size={16} />
                    {bi(
                      `AI điền ${counts.fill} mục còn thiếu`,
                      `Let the AI fill ${counts.fill} incomplete items`,
                    )}
                  </button>
                  <small>
                    {bi(
                      `Gửi theo lô ${FILL_BATCH} từ. AI viết phiên âm, từ loại, nghĩa, định nghĩa và ví dụ; chỗ file đã có thì giữ nguyên.`,
                      `Sent in batches of ${FILL_BATCH}. The AI writes IPA, part of speech, meaning, definition and example; what the file gives is kept.`,
                    )}
                  </small>
                  {progress && (
                    <p className="bulk-progress" role="status">
                      <progress value={progress.done} max={progress.total} />
                      <span>
                        {bi(
                          `Đang điền ${progress.done}/${progress.total}…`,
                          `Filling ${progress.done}/${progress.total}…`,
                        )}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {fillNote && (
                <p role="status" className="bulk-note">
                  {fillNote}
                </p>
              )}

              <div
                className="bulk-filters"
                role="group"
                aria-label={bi('Lọc theo trạng thái', 'Filter by status')}
              >
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    data-status={f.id}
                    onClick={() => {
                      setFilter(f.id);
                      setShown(PAGE);
                    }}
                  >
                    {f.id !== 'all' && <span className="bulk-filter-dot" aria-hidden="true" />}
                    {f.label} <small>{f.count}</small>
                  </button>
                ))}
              </div>

              <div
                className="bulk-table"
                tabIndex={0}
                role="region"
                aria-label={bi('Xem trước các dòng', 'Row preview')}
              >
                <p className="bulk-row bulk-row-head" aria-hidden="true">
                  <span>#</span>
                  <span>{bi('Trạng thái', 'Status')}</span>
                  <span>{bi('Mục', 'Item')}</span>
                  <span>{bi('Ghi chú', 'Note')}</span>
                </p>
                {visible.length === 0 ? (
                  <p className="muted bulk-empty">
                    {bi('Không có dòng nào ở trạng thái này.', 'No rows in this status.')}
                  </p>
                ) : (
                  <ol className="bulk-rows">
                    {visible.slice(0, shown).map((r) => (
                      <li key={r.index} className={`bulk-row ${r.status}`}>
                        <span className="bulk-n">{r.index + 1}</span>
                        <span className={`bulk-chip ${r.status}`}>{statusName[r.status]}</span>
                        <span className="bulk-what">
                          <strong>{r.title}</strong>
                          <small>
                            <code>{r.id}</code>
                            {aiFilled.has(r.index) && (
                              <span className="bulk-ai">{bi('AI điền', 'AI filled')}</span>
                            )}
                          </small>
                        </span>
                        <span className="bulk-reason">{r.reason ? bi(...r.reason) : ''}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {visible.length > shown && (
                  <button
                    type="button"
                    className="bulk-more"
                    onClick={() => setShown(shown + PAGE)}
                  >
                    {bi(
                      `Hiện thêm (còn ${visible.length - shown} dòng)`,
                      `Show more (${visible.length - shown} rows left)`,
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="bulk-section">
              <div className="bulk-step-head">
                <span className="bulk-step-num" aria-hidden="true">
                  {isWord ? 4 : 3}
                </span>
                <span>{bi('Xác nhận nhập', 'Confirm import')}</span>
              </div>
              <div className="bulk-actions">
                <button
                  type="button"
                  className="primary"
                  disabled={busy || counts.ready === 0}
                  onClick={() => void send()}
                >
                  {sending
                    ? bi('Đang thêm…', 'Adding…')
                    : bi(`Thêm ${counts.ready} mục mới`, `Add ${counts.ready} new items`)}
                </button>
                <button type="button" onClick={reset} disabled={busy}>
                  {bi('Chọn file khác', 'Choose another file')}
                </button>
                {counts.new > counts.ready && (
                  <small>
                    {bi(
                      `${counts.new - counts.ready} mục mới chưa đủ dữ liệu nên chưa được thêm.`,
                      `${counts.new - counts.ready} new items are incomplete and will not be added yet.`,
                    )}
                  </small>
                )}
              </div>
            </div>
          </>
        )}

        {result && (
          <div className="bulk-section">
            <div className="bulk-step-head">
              <span className="bulk-step-num done" aria-hidden="true">
                {isWord ? 4 : 3}
              </span>
              <span>{bi('Xác nhận nhập', 'Confirm import')}</span>
            </div>
            <div className="bulk-result" role="status">
              <h4>
                <span className="bulk-result-icon" aria-hidden="true">
                  <SkillIcon skill="check" size={18} />
                </span>
                {bi(`Đã thêm ${result.added.length} mục`, `Added ${result.added.length} items`)}
              </h4>
              <p className="bulk-result-skipped">
                {bi(
                  `Bỏ qua ${result.skipped.length} mục: ${skippedBy('exists')} đã có, ${skippedBy('duplicate')} trùng, ${skippedBy('invalid')} không hợp lệ.`,
                  `Skipped ${result.skipped.length} items: ${skippedBy('exists')} already there, ${skippedBy('duplicate')} repeated, ${skippedBy('invalid')} invalid.`,
                )}
              </p>
              {result.unsent > 0 && (
                <p role="alert" className="notice error">
                  {bi(
                    `Chưa gửi được ${result.unsent} mục (mã lỗi ${result.failedStatus || 'mạng'}). Hãy kiểm tra kết nối rồi nhập lại file; mục đã có sẽ được bỏ qua.`,
                    `${result.unsent} items were not sent (error ${result.failedStatus || 'network'}). Check the connection and import the file again; items already there are skipped.`,
                  )}
                </p>
              )}
              {result.added.length > 0 && (
                <p className="bulk-rag">
                  {bi(
                    `Vào Quản lý RAG, bấm "Đồng bộ mục chờ" để Tom học các mục mới${result.pendingEmbedding ? ` (đang chờ ${result.pendingEmbedding} mục)` : ''}.`,
                    `Open RAG management and press "Sync pending items" so Tom learns the new items${result.pendingEmbedding ? ` (${result.pendingEmbedding} waiting)` : ''}.`,
                  )}
                </p>
              )}
              <div className="bulk-actions">
                <button type="button" className="primary" onClick={onClose}>
                  {bi('Xong', 'Done')}
                </button>
                <button type="button" onClick={reset}>
                  {bi('Nhập file khác', 'Import another file')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
