import { useEffect, useId, useRef, useState } from 'react';
import { useBi } from '../../i18n';
import { Notice } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { ApiError } from '../../services/auth';
import {
  createRagDocuments,
  ingestRag,
  previewRagDocuments,
  type DocumentInput,
  type DocumentIssue,
  type DocumentPreview,
  type DocumentPreviewResult,
} from '../../services/admin';
import { issueText, requestError, useFormat } from './ragText';

/*
 * Adding documents to Tom's knowledge in three moves: write or pick files, scan (the server reads, cleans
 * and checks everything and shows how it will be split, saving nothing), then confirm what to add. A
 * document with an error cannot be added; every warning on a document that will be added must be ticked.
 * The limits below mirror Documents.cs, which checks them again.
 */
const ACCEPTED = ['.txt', '.md', '.markdown', '.csv', '.json'];
/** The server takes 500,000 characters a file; past 2 MB a text file is longer than that. */
const MAX_FILE_BYTES = 2_000_000;
const MAX_DOCUMENT_CHARS = 100_000;
const MAX_REQUEST_CHARS = 1_500_000;
/** Passages embedded while the admin waits; the rest wait for "Embed the rest". */
const EMBED_NOW = 100;

type Mode = 'text' | 'files';
type Picked = { key: string; file: File; problem: 'type' | 'size' | null };
type State = 'ready' | 'attention' | 'blocked' | 'left';
type Outcome = {
  documents: number;
  chunks: number;
  embedded: number;
  remaining: number;
  embedError: string | null;
};

const extension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot).toLowerCase();
};

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

function readText(file: File) {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsText(file);
  });
}

/** Opens the first document that needs the admin, or the first one. */
const firstToOpen = (documents: DocumentPreview[]) => {
  if (documents.length === 0) return null;
  const index = documents.findIndex((d) => d.issues.some((i) => i.severity !== 'info'));
  return index < 0 ? 0 : index;
};

export default function RagIntake({
  knowledgeChunks,
  onSaved,
}: {
  /** Passages in the knowledge base now, to show what this batch adds. */
  knowledgeChunks: number | null;
  /** Called after documents are saved or embedded, so the page reloads its figures. */
  onSaved: () => void;
}) {
  const bi = useBi();
  const { num } = useFormat();
  const uid = useId();
  const [mode, setMode] = useState<Mode>('text');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [titleMissing, setTitleMissing] = useState(false);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<'scan' | 'save' | 'embed' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<DocumentPreviewResult | null>(null);
  const [stale, setStale] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);

  // Lands keyboard and screen reader users on what just appeared.
  useEffect(() => {
    if (preview) reviewHeading.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus();
  }, [outcome]);

  const docs = preview?.documents ?? [];
  const warningKeys = (i: number) =>
    docs[i].issues.flatMap((issue, j) => (issue.severity === 'warning' ? [`${i}:${j}`] : []));
  const included = (i: number) => docs[i].ready && !left.has(i);
  const stateOf = (i: number): State =>
    !docs[i].ready
      ? 'blocked'
      : left.has(i)
        ? 'left'
        : warningKeys(i).some((k) => !seen.has(k))
          ? 'attention'
          : 'ready';
  const chosen = docs.flatMap((_, i) => (included(i) ? [i] : []));
  const unseen = chosen.reduce((n, i) => n + warningKeys(i).filter((k) => !seen.has(k)).length, 0);
  const chunkCount = chosen.reduce((n, i) => n + docs[i].chunks.length, 0);
  const blocked = docs.filter((d) => !d.ready).length;
  const gate = stale
    ? bi('Dò xét lại sau khi sửa nội dung.', 'Scan again after changing the content.')
    : chosen.length === 0
      ? bi(
          'Chọn ít nhất một tài liệu có thể nạp.',
          'Choose at least one document that can be added.',
        )
      : unseen > 0
        ? bi(
            `Còn ${num(unseen)} cảnh báo chưa đánh dấu đã xem.`,
            `${num(unseen)} warning${unseen === 1 ? '' : 's'} not yet marked as read.`,
          )
        : null;
  const canConfirm = gate === null && busy === null;

  const usableFiles = picked.filter((p) => !p.problem);
  const canScan = busy === null && (mode === 'text' ? text.trim() !== '' : usableFiles.length > 0);
  const hasInput = title !== '' || text !== '' || picked.length > 0;

  function changed() {
    if (preview) setStale(true);
    setOutcome(null);
  }

  function addFiles(list: FileList | null) {
    // Copy now: the browser empties the input's FileList when its value is reset, and a drop's
    // DataTransfer once the event ends, both before React runs the updater below.
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setPicked((current) => {
      const next = [...current];
      for (const file of files) {
        const problem: Picked['problem'] = !ACCEPTED.includes(extension(file.name))
          ? 'type'
          : file.size > MAX_FILE_BYTES
            ? 'size'
            : null;
        const entry = { key: `${file.name}:${file.size}:${file.lastModified}`, file, problem };
        // Picking the same name again replaces the earlier copy.
        const same = next.findIndex((p) => p.file.name === file.name);
        if (same < 0) next.push(entry);
        else next[same] = entry;
      }
      return next;
    });
    changed();
  }

  function switchMode(next: Mode, focus = false) {
    setMode(next);
    if (focus) document.getElementById(`${uid}-tab-${next}`)?.focus();
  }

  function onTabKey(event: React.KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 'text'
        : event.key === 'End'
          ? 'files'
          : mode === 'text'
            ? 'files'
            : 'text';
    switchMode(next, true);
  }

  function clearInput() {
    setTitle('');
    setText('');
    setTitleMissing(false);
    setPicked([]);
    setError(null);
    if (preview) setStale(true);
  }

  async function scan(note?: string) {
    setError(null);
    setOutcome(null);
    if (mode === 'text' && !title.trim()) {
      setTitleMissing(true);
      titleInput.current?.focus();
      return;
    }
    setBusy('scan');
    try {
      let files: { fileName: string; content: string }[] = [];
      const documents: DocumentInput[] = mode === 'text' ? [{ title, text }] : [];
      if (mode === 'files') {
        try {
          files = await Promise.all(
            usableFiles.map(async (p) => ({
              fileName: p.file.name,
              content: await readText(p.file),
            })),
          );
        } catch {
          setError(
            bi('Không đọc được tệp trên máy này.', 'Could not read the file on this device.'),
          );
          return;
        }
      }
      const chars =
        files.reduce((n, f) => n + f.content.length, 0) +
        documents.reduce((n, d) => n + d.text.length, 0);
      if (chars > MAX_REQUEST_CHARS) {
        setError(
          bi(
            `Lần này có ${num(chars)} ký tự, quá giới hạn 1.500.000; hãy chia thành nhiều lần.`,
            `This batch has ${num(chars)} characters, over the 1,500,000 limit; add it in parts.`,
          ),
        );
        return;
      }
      const next = await previewRagDocuments({ files, documents });
      setPreview(next);
      setStale(false);
      setLeft(new Set());
      setSeen(new Set());
      setOpen(firstToOpen(next.documents));
      if (note) setError(note);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 400
          ? bi(
              'Lần này quá nhiều: tối đa 100 tài liệu và 1.500.000 ký tự mỗi lần.',
              'Too much at once: at most 100 documents and 1,500,000 characters a time.',
            )
          : requestError(e, bi, ['Không dò xét được', 'Could not scan']),
      );
    } finally {
      setBusy(null);
    }
  }

  async function confirm() {
    if (!canConfirm) return;
    setBusy('save');
    setError(null);
    let rescan = false;
    try {
      const result = await createRagDocuments(
        chosen.map((i) => ({
          title: docs[i].title,
          text: docs[i].text,
          fileName: docs[i].fileName ?? null,
        })),
      );
      setOutcome({
        documents: result.saved.length,
        chunks: result.saved.reduce((n, s) => n + s.chunks, 0),
        embedded: result.embedded,
        remaining: result.remaining,
        embedError: result.embedError ?? null,
      });
      setPreview(null);
      setStale(false);
      setTitle('');
      setText('');
      setPicked([]);
      onSaved();
    } catch (e) {
      // Another admin added the same text meanwhile: show the batch as it stands now.
      if (e instanceof ApiError && (e.status === 400 || e.status === 409)) rescan = true;
      else
        setError(requestError(e, bi, ['Không lưu được tài liệu', 'Could not save the documents']));
    } finally {
      setBusy(null);
    }
    if (rescan)
      await scan(
        bi(
          'Có tài liệu vừa được nạp hoặc thay đổi trên máy chủ nên đã dò xét lại. Hãy xem lại rồi xác nhận.',
          'Some documents changed on the server meanwhile, so the batch was scanned again. Review it, then confirm.',
        ),
      );
  }

  async function embedRest() {
    setBusy('embed');
    setError(null);
    try {
      const report = await ingestRag({ max: EMBED_NOW, sourceType: 'document' });
      setOutcome(
        (o) =>
          o && {
            ...o,
            embedded: Math.min(o.chunks, o.embedded + report.added + report.updated),
            remaining: report.remaining,
            embedError: null,
          },
      );
      onSaved();
    } catch (e) {
      setError(requestError(e, bi, ['Không nhúng được', 'Could not embed']));
    } finally {
      setBusy(null);
    }
  }

  const outcomeReason = (o: Outcome) =>
    o.embedError === 'quota'
      ? bi(
          'Gemini đã dùng hết 1.000 lượt nhúng miễn phí của hôm nay. Tài liệu đã được lưu; hãy nhúng tiếp khi hạn mức làm mới.',
          'Gemini has used today’s 1,000 free embeddings. The documents are saved; embed the rest when the quota renews.',
        )
      : o.embedError === 'busy'
        ? bi(
            'Gemini đang giới hạn 100 lượt mỗi phút. Đợi một phút rồi bấm Nhúng tiếp.',
            'Gemini allows 100 embeddings a minute. Wait a minute, then embed the rest.',
          )
        : o.embedError
          ? bi(
              'Không kết nối được Gemini. Tài liệu đã được lưu; hãy nhúng tiếp khi Gemini hoạt động lại.',
              'Could not reach Gemini. The documents are saved; embed the rest when it is back.',
            )
          : bi(
              `Mỗi lần nhúng tối đa ${num(EMBED_NOW)} đoạn; bấm Nhúng tiếp cho phần còn lại.`,
              `Each run embeds up to ${num(EMBED_NOW)} passages; embed the rest next.`,
            );

  const stateLabel = (state: State, i: number) =>
    state === 'blocked'
      ? bi('Bị chặn', 'Blocked')
      : state === 'left'
        ? bi('Bỏ qua', 'Left out')
        : state === 'attention'
          ? bi(
              `Cần xem ${warningKeys(i).filter((k) => !seen.has(k)).length}`,
              `${warningKeys(i).filter((k) => !seen.has(k)).length} to read`,
            )
          : bi('Sẵn sàng', 'Ready');

  const issueLine = (issue: DocumentIssue, key: string | null, j: number) => {
    const message = issueText(issue, bi, num);
    if (key)
      return (
        <li key={j} data-severity="warning">
          <label>
            <input
              type="checkbox"
              checked={seen.has(key)}
              disabled={busy !== null}
              onChange={(e) =>
                setSeen((current) => {
                  const next = new Set(current);
                  if (e.target.checked) next.add(key);
                  else next.delete(key);
                  return next;
                })
              }
            />
            <span>{message}</span>
          </label>
        </li>
      );
    return (
      <li key={j} data-severity={issue.severity}>
        <SkillIcon skill={issue.severity === 'info' ? 'info' : 'alert'} size={16} />
        <span>{message}</span>
      </li>
    );
  };

  const fileFormat = (format: string) =>
    ({ text: 'TXT', markdown: 'Markdown', csv: 'CSV', json: 'JSON' })[format] ??
    bi('Không rõ', 'Unknown');

  return (
    <section className="rag-intake" aria-labelledby={`${uid}-title`}>
      <header className="rag-section-head">
        <h2 id={`${uid}-title`}>{bi('Thêm tài liệu cho Tom', 'Add documents for Tom')}</h2>
        <p>
          {bi(
            'Tom chỉ đọc những gì bạn xác nhận sau khi xem trước. Chưa lưu gì cho đến bước xác nhận.',
            'Tom reads only what you confirm after the preview. Nothing is saved until then.',
          )}
        </p>
      </header>

      <div className="rag-switch" role="tablist" aria-label={bi('Cách thêm', 'How to add')}>
        {(['text', 'files'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            id={`${uid}-tab-${m}`}
            aria-selected={mode === m}
            aria-controls={`${uid}-panel`}
            tabIndex={mode === m ? 0 : -1}
            onClick={() => switchMode(m)}
            onKeyDown={onTabKey}
          >
            <SkillIcon skill={m === 'text' ? 'writing' : 'upload'} size={16} />
            {m === 'text' ? bi('Nhập trực tiếp', 'Type or paste') : bi('Tải tệp', 'Upload files')}
            {m === 'files' && picked.length > 0 && (
              <span className="rag-count">{picked.length}</span>
            )}
          </button>
        ))}
      </div>

      <div
        className="rag-compose"
        role="tabpanel"
        id={`${uid}-panel`}
        aria-labelledby={`${uid}-tab-${mode}`}
      >
        {mode === 'text' ? (
          <div className="rag-fields">
            <div className="rag-field">
              <label htmlFor={`${uid}-field-title`}>{bi('Tiêu đề', 'Title')}</label>
              <input
                id={`${uid}-field-title`}
                ref={titleInput}
                value={title}
                maxLength={200}
                aria-invalid={titleMissing || undefined}
                aria-describedby={titleMissing ? `${uid}-title-error` : undefined}
                placeholder={bi('Ví dụ: Although hay despite', 'For example: Although or despite')}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (e.target.value.trim()) setTitleMissing(false);
                  changed();
                }}
              />
              {titleMissing && (
                <small className="rag-field-error" id={`${uid}-title-error`}>
                  {bi(
                    'Nhập tiêu đề để Tom trích dẫn được nguồn.',
                    'Add a title so Tom can cite the source.',
                  )}
                </small>
              )}
            </div>
            <div className="rag-field">
              <label htmlFor={`${uid}-field-text`}>{bi('Nội dung', 'Text')}</label>
              <textarea
                id={`${uid}-field-text`}
                rows={10}
                value={text}
                aria-describedby={`${uid}-text-hint`}
                onChange={(e) => {
                  setText(e.target.value);
                  changed();
                }}
              />
              <small className="rag-field-hint" id={`${uid}-text-hint`}>
                <span
                  className="rag-figures"
                  data-tone={text.length > MAX_DOCUMENT_CHARS ? 'danger' : undefined}
                >
                  {bi(
                    `${num(countWords(text))} từ · ${num(text.length)}/${num(MAX_DOCUMENT_CHARS)} ký tự`,
                    `${num(countWords(text))} words · ${num(text.length)}/${num(MAX_DOCUMENT_CHARS)} characters`,
                  )}
                </span>
                <span>
                  {bi(
                    'Bắt đầu một dòng bằng “## ” để tách thành đoạn riêng.',
                    'Start a line with “## ” to make its own passage.',
                  )}
                </span>
              </small>
            </div>
          </div>
        ) : (
          <div className="rag-files-pick">
            <label
              className={dragging ? 'rag-drop dragging' : 'rag-drop'}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
            >
              <span className="rag-drop-icon" aria-hidden="true">
                <SkillIcon skill="upload" size={20} />
              </span>
              <span className="rag-drop-text">
                <strong>
                  {bi('Chọn tệp hoặc kéo thả vào đây', 'Choose files or drop them here')}
                </strong>
                <small>
                  {bi(
                    'TXT, Markdown, CSV, JSON · chọn được nhiều tệp · tối đa 500.000 ký tự mỗi tệp',
                    'TXT, Markdown, CSV, JSON · several at once · up to 500,000 characters each',
                  )}
                </small>
              </span>
              <input
                type="file"
                multiple
                accept={ACCEPTED.join(',')}
                disabled={busy !== null}
                aria-label={bi('Chọn tệp tài liệu', 'Choose document files')}
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {picked.length > 0 && (
              <ul className="rag-picked" aria-label={bi('Tệp đã chọn', 'Chosen files')}>
                {picked.map((p) => (
                  <li key={p.key} data-problem={p.problem ?? undefined}>
                    <SkillIcon skill="file" size={16} />
                    <span className="rag-picked-name">{p.file.name}</span>
                    <span className="rag-picked-size">
                      {p.file.size < 1024
                        ? `${num(p.file.size)} B`
                        : `${num(Math.ceil(p.file.size / 1024))} KB`}
                    </span>
                    {p.problem && (
                      <span className="rag-picked-problem">
                        {p.problem === 'type'
                          ? bi('Không nhận loại tệp này', 'File type not accepted')
                          : bi('Tệp quá lớn', 'File too large')}
                      </span>
                    )}
                    <button
                      type="button"
                      className="rag-icon-btn"
                      disabled={busy !== null}
                      aria-label={bi(`Bỏ tệp ${p.file.name}`, `Remove ${p.file.name}`)}
                      onClick={() => {
                        setPicked((current) => current.filter((q) => q.key !== p.key));
                        changed();
                      }}
                    >
                      <SkillIcon skill="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <dl className="rag-formats">
              <div>
                <dt>TXT</dt>
                <dd>
                  {bi(
                    'Cả tệp là một tài liệu, lấy tên tệp làm tiêu đề.',
                    'The whole file is one document, titled by its name.',
                  )}
                </dd>
              </div>
              <div>
                <dt>Markdown</dt>
                <dd>
                  {bi(
                    'Dòng “# ” đầu tiên làm tiêu đề; mỗi mục “## ” thành một đoạn riêng.',
                    'The first “# ” line is the title; each “## ” section becomes its own passage.',
                  )}
                </dd>
              </div>
              <div>
                <dt>CSV</dt>
                <dd>
                  {bi(
                    'Mỗi hàng một tài liệu, cột title và text (hoặc tiêu đề và nội dung); ngăn cách bằng dấu phẩy, chấm phẩy hoặc tab.',
                    'One document a row, with title and text columns; separated by commas, semicolons or tabs.',
                  )}
                </dd>
              </div>
              <div>
                <dt>JSON</dt>
                <dd>
                  {bi(
                    'Danh sách {"title", "text"}, hoặc một đối tượng có danh sách "documents".',
                    'A list of {"title", "text"}, or an object with a "documents" list.',
                  )}
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="rag-compose-actions">
          <button
            type="button"
            className={preview ? undefined : 'primary'}
            disabled={!canScan}
            aria-busy={busy === 'scan'}
            onClick={() => void scan()}
          >
            <SkillIcon skill="search" size={16} />
            {busy === 'scan'
              ? bi('Đang dò xét…', 'Scanning…')
              : preview
                ? bi('Dò xét lại', 'Scan again')
                : bi('Dò xét và xem trước', 'Scan and preview')}
          </button>
          {hasInput && (
            <button type="button" disabled={busy !== null} onClick={clearInput}>
              {bi('Xoá nội dung', 'Clear')}
            </button>
          )}
        </div>
      </div>

      {error && <Notice error>{error}</Notice>}

      {outcome && (
        <div className="rag-outcome" ref={outcomeRef} tabIndex={-1} role="status">
          <span className="rag-outcome-icon" aria-hidden="true">
            <SkillIcon skill="check" size={18} />
          </span>
          <div>
            <p className="rag-outcome-main">
              {bi(
                `Đã nạp ${num(outcome.documents)} tài liệu, ${num(outcome.chunks)} đoạn.`,
                `Added ${num(outcome.documents)} document${outcome.documents === 1 ? '' : 's'}, ${num(outcome.chunks)} passage${outcome.chunks === 1 ? '' : 's'}.`,
              )}{' '}
              {outcome.remaining === 0
                ? bi('Tom đã có thể dùng ngay.', 'Tom can use them now.')
                : bi(
                    `Đã nhúng ${num(outcome.embedded)}/${num(outcome.chunks)} đoạn; ${num(outcome.remaining)} đoạn đang chờ.`,
                    `Embedded ${num(outcome.embedded)} of ${num(outcome.chunks)}; ${num(outcome.remaining)} waiting.`,
                  )}
            </p>
            {outcome.remaining > 0 && <p className="rag-outcome-sub">{outcomeReason(outcome)}</p>}
          </div>
          {outcome.remaining > 0 && (
            <button
              type="button"
              disabled={busy !== null}
              aria-busy={busy === 'embed'}
              onClick={() => void embedRest()}
            >
              <SkillIcon skill="bolt" size={16} />
              {busy === 'embed'
                ? bi('Đang nhúng…', 'Embedding…')
                : bi('Nhúng tiếp', 'Embed the rest')}
            </button>
          )}
        </div>
      )}

      {preview && (
        <section className="rag-review" aria-labelledby={`${uid}-review`}>
          <div className="rag-review-head">
            <h3 id={`${uid}-review`} ref={reviewHeading} tabIndex={-1}>
              {bi('Xem trước', 'Preview')}
            </h3>
            <p className="rag-figures">
              {bi(
                `${num(docs.length)} tài liệu${preview.files.length ? ` từ ${num(preview.files.length)} tệp` : ''} · ${num(preview.readyDocuments)} có thể nạp`,
                `${num(docs.length)} document${docs.length === 1 ? '' : 's'}${preview.files.length ? ` from ${num(preview.files.length)} file${preview.files.length === 1 ? '' : 's'}` : ''} · ${num(preview.readyDocuments)} can be added`,
              )}
              {blocked > 0 && (
                <span data-tone="danger">
                  {' · '}
                  {bi(`${num(blocked)} bị chặn`, `${num(blocked)} blocked`)}
                </span>
              )}
            </p>
          </div>

          {stale && (
            <p className="rag-stale" role="status">
              <SkillIcon skill="info" size={16} />
              {bi(
                'Bạn đã sửa nội dung sau lần dò xét này. Dò xét lại để xem bản mới.',
                'You changed the content after this scan. Scan again to see the new version.',
              )}
            </p>
          )}

          {preview.files.some((f) => f.issues.length > 0) && (
            <ul className="rag-file-report" aria-label={bi('Kết quả đọc tệp', 'File checks')}>
              {preview.files
                .filter((f) => f.issues.length > 0)
                .map((f) => (
                  <li key={f.fileName}>
                    <p className="rag-file-report-name">
                      <SkillIcon skill="file" size={16} />
                      <strong>{f.fileName}</strong>
                      <small>
                        {fileFormat(f.format)} ·{' '}
                        {bi(`${num(f.documents)} tài liệu`, `${num(f.documents)} documents`)}
                      </small>
                    </p>
                    <ul className="rag-issues">
                      {f.issues.map((issue, j) => issueLine(issue, null, j))}
                    </ul>
                  </li>
                ))}
            </ul>
          )}

          {docs.length > 0 ? (
            <ol className="rag-review-list">
              {docs.map((d, i) => {
                const state = stateOf(i);
                const expanded = open === i;
                const name = d.title || bi('(chưa có tiêu đề)', '(no title)');
                const warnings = included(i) && d.issues.some((x) => x.severity === 'warning');
                return (
                  <li key={`${d.hash}:${i}`} className="rag-doc" data-state={state}>
                    <div className="rag-doc-head">
                      <input
                        type="checkbox"
                        checked={included(i)}
                        disabled={!d.ready || busy !== null}
                        aria-label={bi(`Nạp “${name}”`, `Add “${name}”`)}
                        onChange={(e) =>
                          setLeft((current) => {
                            const next = new Set(current);
                            if (e.target.checked) next.delete(i);
                            else next.add(i);
                            return next;
                          })
                        }
                      />
                      <button
                        type="button"
                        className="rag-doc-toggle"
                        aria-expanded={expanded}
                        aria-controls={expanded ? `${uid}-doc-${i}` : undefined}
                        onClick={() => setOpen(expanded ? null : i)}
                      >
                        <span className="rag-doc-name">
                          <strong>{name}</strong>
                          {d.fileName && <small>{d.fileName}</small>}
                        </span>
                        <span className="rag-figures">
                          {bi(
                            `${num(d.words)} từ · ${num(d.chunks.length)} đoạn`,
                            `${num(d.words)} words · ${num(d.chunks.length)} passages`,
                          )}
                        </span>
                        <span className="rag-state" data-state={state}>
                          {stateLabel(state, i)}
                        </span>
                        <span className="rag-chevron" aria-hidden="true">
                          <SkillIcon skill="chevron" size={16} />
                        </span>
                      </button>
                    </div>

                    {expanded && (
                      <div className="rag-doc-body" id={`${uid}-doc-${i}`}>
                        {d.issues.length > 0 && (
                          <>
                            {warnings && (
                              <p className="rag-issues-hint">
                                {bi(
                                  'Đọc từng cảnh báo và đánh dấu đã xem, hoặc bỏ chọn tài liệu này.',
                                  'Read each warning and mark it, or leave this document out.',
                                )}
                              </p>
                            )}
                            <ul className="rag-issues">
                              {d.issues.map((issue, j) =>
                                issueLine(
                                  issue,
                                  issue.severity === 'warning' && included(i) ? `${i}:${j}` : null,
                                  j,
                                ),
                              )}
                            </ul>
                          </>
                        )}
                        <div className="rag-diptych">
                          <div className="rag-pane">
                            <h4 id={`${uid}-doc-${i}-text`}>
                              {bi('Văn bản sẽ lưu', 'Text to be saved')}
                              <small>{bi(`${num(d.words)} từ`, `${num(d.words)} words`)}</small>
                            </h4>
                            {/* Scrollable, so it takes keyboard focus. */}
                            <div
                              className="rag-original"
                              tabIndex={0}
                              role="region"
                              aria-labelledby={`${uid}-doc-${i}-text`}
                            >
                              {d.text || bi('(trống)', '(empty)')}
                            </div>
                          </div>
                          <div className="rag-pane">
                            <h4 id={`${uid}-doc-${i}-passages`}>
                              {bi('Tom sẽ đọc', 'What Tom will read')}
                              <small>
                                {bi(
                                  `${num(d.chunks.length)} đoạn`,
                                  `${num(d.chunks.length)} passages`,
                                )}
                              </small>
                            </h4>
                            <ol
                              className="rag-passages"
                              tabIndex={0}
                              aria-labelledby={`${uid}-doc-${i}-passages`}
                            >
                              {d.chunks.map((c, k) => (
                                <li key={k}>
                                  <p className="rag-passage-head">
                                    <span className="rag-passage-n">{k + 1}</span>
                                    <strong>{c.title}</strong>
                                    <small>
                                      {bi(`${num(c.words)} từ`, `${num(c.words)} words`)}
                                    </small>
                                  </p>
                                  <p className="rag-passage-text">{c.text}</p>
                                </li>
                              ))}
                            </ol>
                          </div>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="rag-empty">
              {bi('Không có tài liệu nào để nạp.', 'There is nothing to add.')}
            </p>
          )}

          <div className="rag-confirm">
            <div className="rag-confirm-text">
              <p className="rag-confirm-main">
                {chosen.length > 0
                  ? bi(
                      `Nạp ${num(chosen.length)} tài liệu, ${num(chunkCount)} đoạn`,
                      `Add ${num(chosen.length)} document${chosen.length === 1 ? '' : 's'}, ${num(chunkCount)} passage${chunkCount === 1 ? '' : 's'}`,
                    )
                  : bi('Chưa chọn tài liệu nào', 'No documents chosen')}
              </p>
              <p className="rag-confirm-sub">
                {bi(
                  `Dùng ${num(chunkCount)} trong 1.000 lượt nhúng miễn phí mỗi ngày`,
                  `Uses ${num(chunkCount)} of the 1,000 free embeddings a day`,
                )}
                {knowledgeChunks !== null &&
                  bi(
                    ` · Kho: ${num(knowledgeChunks)} → ${num(knowledgeChunks + chunkCount)} đoạn`,
                    ` · Knowledge: ${num(knowledgeChunks)} → ${num(knowledgeChunks + chunkCount)} passages`,
                  )}
                {chunkCount > EMBED_NOW &&
                  bi(
                    ` · Nhúng ngay ${num(EMBED_NOW)} đoạn đầu, phần còn lại chờ lần sau`,
                    ` · The first ${num(EMBED_NOW)} are embedded now, the rest later`,
                  )}
              </p>
              {busy === 'save' ? (
                <p className="rag-confirm-gate" role="status">
                  {bi(
                    'Đang lưu và nhúng; có thể mất đến một phút nếu Gemini giới hạn tốc độ.',
                    'Saving and embedding; this can take a minute if Gemini limits the rate.',
                  )}
                </p>
              ) : (
                gate && (
                  <p className="rag-confirm-gate" id={`${uid}-gate`}>
                    {gate}
                  </p>
                )
              )}
            </div>
            <div className="rag-confirm-actions">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setPreview(null);
                  setStale(false);
                }}
              >
                {bi('Huỷ xem trước', 'Close preview')}
              </button>
              <button
                type="button"
                className="primary"
                disabled={!canConfirm}
                aria-busy={busy === 'save'}
                aria-describedby={gate ? `${uid}-gate` : undefined}
                onClick={() => void confirm()}
              >
                <SkillIcon skill="check" size={16} />
                {busy === 'save'
                  ? bi('Đang lưu…', 'Saving…')
                  : bi('Xác nhận nạp', 'Confirm and add')}
              </button>
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
