import { guideCategories } from '../data/schema';
import { blankItem, problems, specs, type Field } from '../features/admin/ContentForm';
import { parseCSV } from './csv';
import { contentKinds, type ContentKind, type ContentRow, type FilledWord } from './content';

/**
 * Reads many learning items from a file (CSV, Word table or lines, JSON), checks them against the library
 * and the app's schema, and prepares what the bulk endpoint needs. Pure logic: no network, no React.
 */
export type Draft = Record<string, unknown>;
type Item = { id: string } & Draft;
export type Label = [string, string];

/** A problem with the file itself, said in both languages. */
export class ImportError extends Error {
  constructor(readonly label: Label) {
    super(label[1]);
  }
}

// ---------- duplicate keys (the same rules as the server) ----------

/** Lower case, trimmed, runs of spaces collapsed. */
export const norm = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
/** Words also lose a leading "a ", "an ", "the " or "to " and read "-" as a space. */
export const normWord = (value: unknown) =>
  norm(
    norm(value)
      .replace(/^(a|an|the|to) /, '')
      .replace(/-/g, ' '),
  );

const getPath = (value: unknown, key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const first = (value: unknown) => (Array.isArray(value) ? text(value[0]) : '');

/** What makes two items the same thing, or null when the item lacks it. A word without a part of speech has no key yet. */
export function keyOf(kind: ContentKind, item: Draft): string | null {
  const key = (value: string, wrap: (s: unknown) => string = norm) => (value ? wrap(value) : null);
  switch (kind) {
    case 'word':
    case 'relation': {
      const word = normWord(item.word);
      const pos = norm(item.pos);
      return word && pos ? `${word}|${pos}` : null;
    }
    case 'structure':
      return key(text(item.formula));
    case 'reading':
    case 'listening':
    case 'speaking':
    case 'writing':
      return key(text(item.title));
    case 'dictation':
      return key(text(item.text));
    case 'translation':
      return key(first(item.en));
    case 'quiz':
      return key(text(item.sentence));
    case 'tense':
      return key(text(getPath(item, 'name.en')));
    case 'guide':
      return key(text(getPath(item, 'question.en')));
    case 'roadmap':
      return text(item.from) && text(item.to) ? `${norm(item.from)}-${norm(item.to)}` : null;
  }
}

/** What the library already holds of one kind: ids, duplicate keys and (for words) every headword. */
function existing(kind: ContentKind, rows: ContentRow[]) {
  const ids = new Set<string>();
  const keys = new Set<string>();
  const words = new Set<string>();
  for (const row of rows) {
    if (row.kind !== kind) continue;
    ids.add(row.id);
    const data = (row.data ?? {}) as Draft;
    const key = keyOf(kind, data);
    if (key) keys.add(key);
    if (kind === 'word' || kind === 'relation') words.add(normWord(data.word));
  }
  return { ids, keys, words };
}

// ---------- ids ----------

const prefixes: Record<ContentKind, string> = {
  word: 'v',
  structure: 's',
  reading: 'r',
  listening: 'l',
  dictation: 'd',
  speaking: 's',
  writing: 'w',
  translation: 'tr',
  relation: 'rel',
  quiz: 'q',
  roadmap: 'rm',
  tense: 't',
  guide: 'g',
};

/** Lower-case ASCII words joined by "-" (accents dropped), short enough for an id. */
export function slugify(value: unknown, lettersOnly = false) {
  const slug = String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(lettersOnly ? /[^a-z]+/g : /[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return slug || 'item';
}
/** 2 → "b", 3 → "c", 27 → "aa": a suffix for ids that may hold letters only. */
const alpha = (n: number) => {
  let out = '';
  for (let m = n - 1; m >= 0; m = Math.floor(m / 26) - 1)
    out = String.fromCharCode(97 + (m % 26)) + out;
  return out;
};

/** A new id `<prefix>-<slug>` that is not taken. Sentence patterns need s### and tenses and synonyms letters only. */
export function newId(kind: ContentKind, draft: Draft, taken: Set<string>): string {
  if (kind === 'structure') {
    for (let n = 101; n < 1000; n++) if (!taken.has(`s${n}`)) return `s${n}`;
    return `s-${slugify(draft.formula)}`;
  }
  const lettersOnly = kind === 'tense' || kind === 'relation';
  const source =
    kind === 'word' || kind === 'relation'
      ? draft.word
      : kind === 'dictation'
        ? draft.text
        : kind === 'translation'
          ? first(draft.en)
          : kind === 'quiz'
            ? draft.sentence
            : kind === 'tense'
              ? getPath(draft, 'name.en')
              : kind === 'guide'
                ? getPath(draft, 'question.en')
                : kind === 'roadmap'
                  ? `${text(draft.from)}-${text(draft.to)}`
                  : draft.title;
  const head = kind === 'relation' ? `rel-${norm(draft.level)}` : prefixes[kind];
  const base = `${head}-${slugify(source, lettersOnly)}`;
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const id = `${base}-${lettersOnly ? alpha(n) : n}`;
    if (!taken.has(id)) return id;
  }
}

// ---------- reading files ----------

const columns = (kind: ContentKind) => specs[kind].map((f) => f.key);
/** Kinds whose fields are all single cells; the others have repeating rows only JSON can hold. */
export const csvSupported = (kind: ContentKind) => specs[kind].every((f) => f.type !== 'rows');

const unsupportedTable = (): ImportError =>
  new ImportError([
    'Loại học liệu này có nhiều hàng lồng nhau (câu hỏi, chặng…), CSV và Word không biểu diễn được. Hãy dùng file .json.',
    'This kind has nested rows (questions, stages…) that CSV and Word cannot hold. Use a .json file.',
  ]);

export function setPath(root: Draft, key: string, value: unknown) {
  const parts = key.split('.');
  let at = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const next = at[parts[i]];
    if (next === null || typeof next !== 'object')
      at[parts[i]] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    at = at[parts[i]] as Draft;
  }
  at[parts[parts.length - 1]] = value;
}

/** The pieces of a list cell: "a | b" or one per line. */
export const splitList = (cell: string) =>
  cell
    .split(/\s*\|\s*|\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);

function cellValue(field: Field, cell: string): unknown {
  if (field.type === 'list') return splitList(cell);
  if (field.type === 'number') {
    const n = Number(cell.trim());
    return Number.isFinite(n) ? n : cell.trim();
  }
  return cell.trim();
}

/** A table whose first row names the fields (keys of the form, "question.vi" for nested ones). */
export function tableToDrafts(kind: ContentKind, table: string[][]): Draft[] {
  if (!csvSupported(kind)) throw unsupportedTable();
  const [head, ...body] = table;
  const known = new Map<string, Field | 'id'>([
    ['id', 'id'],
    ...specs[kind].map((f) => [f.key.toLowerCase(), f] as const),
  ]);
  const mapped = (head ?? []).map((h) => known.get(h.trim().split(BOM).join('').toLowerCase()));
  const required = kind === 'word' ? 'word' : specs[kind].find((f) => !f.optional)?.key;
  if (
    !mapped.some(Boolean) ||
    (required && !mapped.some((m) => typeof m === 'object' && m.key === required))
  )
    throw new ImportError([
      `Hàng đầu phải là tiêu đề cột. Các cột nhận được: ${columns(kind).join(', ')}.`,
      `The first row must name the columns. Accepted columns: ${columns(kind).join(', ')}.`,
    ]);
  const drafts: Draft[] = [];
  for (const row of body) {
    if (!row.some((cell) => cell.trim())) continue;
    const draft: Draft = {};
    mapped.forEach((column, i) => {
      const cell = row[i] ?? '';
      if (!column || !cell.trim()) return;
      if (column === 'id') draft.id = cell.trim();
      else setPath(draft, column.key, cellValue(column, cell));
    });
    // The pronunciation may stay empty; the schema still wants the key.
    if (kind === 'word' && draft.ipa === undefined) draft.ipa = '';
    drafts.push(draft);
  }
  return drafts;
}

/**
 * Word lists capitalise each line ("Professional: …"), while the library stores headwords in lower case. A word that is
 * capitalised only at its start is lowered; acronyms ("IELTS") and mixed case ("iPhone") are kept as written.
 */
export const lowerHeadword = (word: string) =>
  /^\p{Lu}[\p{Ll}'’-]*(?:\s+[\p{Ll}'’-]+)*$/u.test(word)
    ? word.charAt(0).toLowerCase() + word.slice(1)
    : word;

/** Lines such as "Professional: chuyên nghiệp" or "Debate = argument: tranh luận" become words with a meaning. */
export function wordLines(paragraphs: string[]): Draft[] {
  const drafts: Draft[] = [];
  for (const raw of paragraphs) {
    const line = raw.replace(/^\s*(?:[-•*·–]|\d+[.)])\s*/, '').trim();
    const colon = line.search(/[:：]/);
    if (colon < 1) continue;
    const word = lowerHeadword(line.slice(0, colon).split('=')[0].trim());
    const meaning = line.slice(colon + 1).trim();
    if (!word || !meaning || /\d/.test(word) || word.split(/\s+/).length > 6) continue;
    drafts.push({ word, meaning, ipa: '' });
  }
  return drafts;
}

/** The byte order mark Excel needs to read UTF-8. */
const BOM = String.fromCharCode(0xfeff);

/** Quotes a cell when it holds a comma, quote or line break. */
const csvCell = (cell: string) => (/[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
export const toCsv = (rows: string[][]) =>
  `${BOM}${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

// ----- Word (.docx) -----

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Inflates raw deflate data (what a zip entry holds) with the browser's own decompressor. */
export async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined')
    throw new ImportError([
      'Trình duyệt này chưa hỗ trợ giải nén file Word. Hãy dùng bản mới hơn hoặc xuất ra CSV.',
      'This browser cannot unzip Word files. Use a newer one or export to CSV.',
    ]);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair);
  const reader = (stream as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** One file of a zip, found through its central directory; null when it is not there. */
export async function readZipEntry(zip: Uint8Array, name: string): Promise<Uint8Array | null> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i--)
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0)
    throw new ImportError(['File Word bị hỏng hoặc không phải .docx.', 'Not a valid .docx.']);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  for (let n = 0; n < count && view.getUint32(at, true) === 0x02014b50; n++) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const entry = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));
    if (entry === name) {
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = zip.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new ImportError([
        'File Word dùng kiểu nén lạ.',
        'The Word file uses an unknown compression.',
      ]);
    }
    at += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

/** The tables (rows of cell texts) and the loose paragraphs of a document.xml. */
export function parseDocxXml(xml: string): { tables: string[][][]; paragraphs: string[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const body = doc.getElementsByTagNameNS(WORD_NS, 'body')[0];
  if (!body || doc.getElementsByTagName('parsererror').length)
    throw new ImportError([
      'Không đọc được nội dung file Word.',
      'Could not read the Word content.',
    ]);
  const paragraphText = (p: Element) =>
    Array.from(p.getElementsByTagNameNS(WORD_NS, '*'))
      .map((node) =>
        node.localName === 't'
          ? (node.textContent ?? '')
          : /^(tab|br)$/.test(node.localName)
            ? ' '
            : '',
      )
      .join('')
      .trim();
  const named = (parent: Element, name: string) =>
    Array.from(parent.children).filter((c) => c.localName === name && c.namespaceURI === WORD_NS);
  const tables: string[][][] = [];
  const paragraphs: string[] = [];
  for (const child of Array.from(body.children)) {
    if (child.namespaceURI !== WORD_NS) continue;
    if (child.localName === 'p') {
      const line = paragraphText(child);
      if (line) paragraphs.push(line);
    } else if (child.localName === 'tbl')
      tables.push(
        named(child, 'tr').map((tr) =>
          named(tr, 'tc').map((tc) => named(tc, 'p').map(paragraphText).filter(Boolean).join('\n')),
        ),
      );
  }
  return { tables, paragraphs };
}

/** Drafts from a parsed document: every table with a header row, plus "word: meaning" lines for vocabulary. */
export function docxToDrafts(
  kind: ContentKind,
  parsed: { tables: string[][][]; paragraphs: string[] },
): Draft[] {
  if (!csvSupported(kind)) throw unsupportedTable();
  const drafts: Draft[] = [];
  for (const table of parsed.tables) {
    try {
      drafts.push(...tableToDrafts(kind, table));
    } catch (e) {
      if (!(e instanceof ImportError)) throw e;
    }
  }
  if (kind === 'word') drafts.push(...wordLines(parsed.paragraphs));
  if (!drafts.length)
    throw new ImportError([
      kind === 'word'
        ? 'File Word không có bảng có hàng tiêu đề (word, meaning…) hay dòng dạng "từ: nghĩa".'
        : 'File Word không có bảng nào có hàng tiêu đề đúng tên cột.',
      kind === 'word'
        ? 'The Word file has no table with a header row (word, meaning…) or "word: meaning" lines.'
        : 'The Word file has no table whose header row names the columns.',
    ]);
  return drafts;
}

export async function readDocx(
  buffer: ArrayBuffer,
): Promise<{ tables: string[][][]; paragraphs: string[] }> {
  const xml = await readZipEntry(new Uint8Array(buffer), 'word/document.xml');
  if (!xml)
    throw new ImportError([
      'File này không có nội dung Word (word/document.xml).',
      'No Word content found in this file.',
    ]);
  return parseDocxXml(new TextDecoder().decode(xml));
}

// ----- files -----

/** Blob.text() and arrayBuffer() are missing in some environments; FileReader always works. */
const readBlob = <T extends string | ArrayBuffer>(file: Blob, as: 'text' | 'buffer') =>
  new Promise<T>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as T);
    reader.onerror = () => reject(reader.error);
    if (as === 'text') reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  });

/** Reads a chosen file (.csv, .docx or .json) into drafts for the kind; throws ImportError with a clear reason. */
export async function readImportFile(kind: ContentKind, file: File): Promise<Draft[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.json')) {
    let data: unknown;
    try {
      data = JSON.parse(await readBlob<string>(file, 'text'));
    } catch {
      throw new ImportError(['File JSON không đọc được.', 'The JSON file could not be read.']);
    }
    const list = Array.isArray(data) ? data : (data as { items?: unknown })?.items;
    if (!Array.isArray(list) || !list.every((x) => x && typeof x === 'object' && !Array.isArray(x)))
      throw new ImportError([
        'File JSON phải là một mảng các mục.',
        'The JSON file must be an array of items.',
      ]);
    return list as Draft[];
  }
  if (name.endsWith('.csv')) {
    if (!csvSupported(kind)) throw unsupportedTable();
    let table: string[][];
    try {
      table = parseCSV(await readBlob<string>(file, 'text'));
    } catch {
      throw new ImportError([
        'File CSV sai định dạng (dấu ngoặc kép chưa đóng hoặc đặt sai chỗ).',
        'The CSV is malformed (an unclosed or misplaced quote).',
      ]);
    }
    return tableToDrafts(kind, table);
  }
  if (name.endsWith('.docx')) {
    if (!csvSupported(kind)) throw unsupportedTable();
    return docxToDrafts(kind, await readDocx(await readBlob<ArrayBuffer>(file, 'buffer')));
  }
  throw new ImportError([
    'Chỉ nhận file .csv, .docx hoặc .json.',
    'Only .csv, .docx and .json files are accepted.',
  ]);
}

// ---------- checking rows ----------

export type RowStatus = 'new' | 'duplicate' | 'exists' | 'invalid';
export type PreviewRow = {
  /** Position in the file, from 0. */
  index: number;
  draft: Draft;
  /** The checked item, ready to send; null while it is invalid or waits for the AI. */
  item: Item | null;
  id: string;
  status: RowStatus;
  reason: Label | null;
  /** A word with fields the AI can still complete. */
  needsFill: boolean;
  title: string;
};
export type Defaults = { level?: string; topic?: string };

/** The fields of a vocabulary row that the AI can write from the word alone. */
export function needsFill(kind: ContentKind, draft: Draft): boolean {
  if (kind !== 'word' || !text(draft.word)) return false;
  const examples = Array.isArray(draft.examples) ? draft.examples.some((e) => text(e)) : false;
  return !text(draft.pos) || !text(draft.meaning) || !text(draft.definition) || !examples;
}

/** One line that names a row, whatever its kind. */
export function titleOf(kind: ContentKind, item: Draft): string {
  const name = (key: string) => text(getPath(item, key));
  const pick =
    kind === 'word' || kind === 'relation'
      ? [name('word'), name('meaning')].filter(Boolean).join(' — ')
      : kind === 'translation'
        ? first(item.en)
        : kind === 'structure'
          ? name('formula')
          : kind === 'quiz'
            ? name('sentence')
            : kind === 'roadmap'
              ? name('title.vi') || `${name('from')} → ${name('to')}`
              : kind === 'tense'
                ? name('name.vi') || name('name.en')
                : kind === 'guide'
                  ? name('question.vi') || name('question.en')
                  : kind === 'dictation'
                    ? name('text')
                    : name('title');
  return pick || '—';
}

const labelOf = (name: Label | null, text: Label): Label =>
  name ? [`${name[0]}: ${text[0]}`, `${name[1]}: ${text[1]}`] : text;

/** A short reason (the first two problems) for an item that fails the schema. */
function invalidReason(
  kind: ContentKind,
  draft: Draft,
  issues: Parameters<typeof problems>[2],
): Label {
  const found = problems(kind, draft, issues).slice(0, 2);
  if (!found.length) return ['Dữ liệu không hợp lệ', 'Invalid data'];
  const lines = found.map((p) => labelOf(p.name, p.text));
  const more = problems(kind, draft, issues).length > 2 ? ['…', '…'] : null;
  return [
    lines.map((l) => l[0]).join('; ') + (more ? '…' : ''),
    lines.map((l) => l[1]).join('; ') + (more ? '…' : ''),
  ];
}

/** Fills the level and topic a row left out (vocabulary imports pick them once for the whole file). */
function withDefaults(kind: ContentKind, draft: Draft, defaults: Defaults): Draft {
  if (kind !== 'word') return draft;
  const out = { ...draft };
  if (!text(out.level) && defaults.level) out.level = defaults.level;
  if (!text(out.topic) && defaults.topic) out.topic = defaults.topic;
  return out;
}

/**
 * Decides, for each row in file order, whether it is new, repeats an earlier row, is already in the
 * library, or is invalid. The first copy in a file counts as new; later copies are "duplicate".
 */
export function analyze(
  kind: ContentKind,
  drafts: Draft[],
  rows: ContentRow[],
  defaults: Defaults = {},
): PreviewRow[] {
  const library = existing(kind, rows);
  const taken = new Set(library.ids);
  const seen = new Map<string, number>();
  const seenWords = new Map<string, number>();
  const seenWithoutPos = new Map<string, number>();
  const schema = contentKinds[kind].schema;
  return drafts.map((raw, index) => {
    const draft = withDefaults(kind, raw, defaults);
    const word = kind === 'word' || kind === 'relation' ? normWord(draft.word) : '';
    const key = keyOf(kind, draft);
    const fill = needsFill(kind, draft);
    const givenId = text(draft.id);
    const id = givenId || newId(kind, draft, taken);
    const title = titleOf(kind, draft);
    const base = { index, draft, id, needsFill: fill, title };
    const line = (n: number) => n + 1;

    let status: RowStatus | null = null;
    let reason: Label | null = null;
    // Words without a part of speech yet match any library word with the same headword.
    if (key === null && word) {
      if (library.words.has(word)) status = 'exists';
      else if (seenWords.has(word)) {
        status = 'duplicate';
        reason = [
          `Trùng với dòng ${line(seenWords.get(word)!)} trong file`,
          `Same as row ${line(seenWords.get(word)!)} in the file`,
        ];
      }
    } else if (key !== null) {
      if (library.keys.has(key)) status = 'exists';
      else if (seen.has(key) || (word && seenWithoutPos.has(word))) {
        const at = seen.get(key) ?? seenWithoutPos.get(word)!;
        status = 'duplicate';
        reason = [`Trùng với dòng ${line(at)} trong file`, `Same as row ${line(at)} in the file`];
      }
    }
    if (!status && givenId && library.ids.has(givenId)) status = 'exists';
    if (status === 'exists') reason = ['Đã có trong thư viện', 'Already in the library'];

    // Only the first copy claims its key.
    if (status !== 'exists' && status !== 'duplicate') {
      if (key !== null) seen.set(key, index);
      if (word) {
        if (!seenWords.has(word)) seenWords.set(word, index);
        if (key === null) seenWithoutPos.set(word, index);
      }
    }
    taken.add(id);
    if (status) return { ...base, item: null, status, reason };

    if (fill)
      return {
        ...base,
        item: null,
        status: 'new' as const,
        reason: ['Thiếu trường, cần AI điền', 'Missing fields, needs the AI'] as Label,
      };
    if (kind === 'word' && !word)
      return {
        ...base,
        item: null,
        status: 'invalid' as const,
        reason: ['Thiếu từ', 'Missing word'] as Label,
      };

    const checked = schema.safeParse({ ...draft, id });
    if (checked.success && key === null && kind !== 'word')
      return {
        ...base,
        item: null,
        status: 'invalid' as const,
        reason: ['Thiếu nội dung chính', 'Missing the main field'] as Label,
      };
    if (checked.success)
      return { ...base, item: checked.data as Item, status: 'new' as const, reason: null };
    return {
      ...base,
      item: null,
      status: 'invalid' as const,
      reason: invalidReason(kind, { ...draft, id }, checked.error.issues),
    };
  });
}

export function summarize(preview: PreviewRow[]) {
  const count = (status: RowStatus) => preview.filter((r) => r.status === status).length;
  return {
    total: preview.length,
    new: count('new'),
    duplicate: count('duplicate'),
    exists: count('exists'),
    invalid: count('invalid'),
    fill: preview.filter((r) => r.status === 'new' && r.needsFill).length,
    ready: preview.filter((r) => r.status === 'new' && r.item).length,
  };
}

/** Writes what the AI knew into the gaps of a word row; what the file already says stays. */
export function applyFill(draft: Draft, filled: FilledWord): Draft {
  const out = { ...draft };
  const set = (key: string, value: string) => {
    if (!text(out[key]) && value.trim()) out[key] = value.trim();
  };
  set('ipa', filled.ipa);
  set('pos', filled.pos);
  set('meaning', filled.meaning);
  set('definition', filled.definition);
  const examples = Array.isArray(out.examples) ? out.examples.filter((e) => text(e)) : [];
  if (!examples.length && filled.example.trim()) out.examples = [filled.example.trim()];
  return out;
}

// ---------- sample files ----------

const sampleTopic = 'Daily life';
/** One valid example row per kind that CSV can hold. */
export const sampleDrafts: Partial<Record<ContentKind, Draft>> = {
  word: {
    word: 'harbour',
    ipa: '/ˈhɑːbə/',
    pos: 'noun',
    meaning: 'bến cảng',
    definition: 'A sheltered place where boats stay safe.',
    examples: ['The boats wait in the harbour.'],
    level: 'B1',
    topic: sampleTopic,
  },
  structure: {
    group: 'linking',
    formula: 'not only … but also …',
    meaning: 'không những … mà còn …',
    example: 'She is not only clever but also kind.',
    key: 'but also',
    options: ['and also', 'as well'],
    translation: 'Cô ấy không những thông minh mà còn tốt bụng.',
  },
  dictation: { text: 'The train leaves at nine.', level: 'A1', topic: sampleTopic },
  speaking: {
    title: 'Introduce yourself',
    level: 'A1',
    topic: sampleTopic,
    mode: 'read',
    text: 'Hello, my name is Linh. I live in Hanoi.',
    cues: ['Say your name', 'Say where you live'],
  },
  writing: {
    title: 'A note to a friend',
    level: 'A2',
    topic: sampleTopic,
    genre: 'email',
    prompt: 'Write to a friend about your weekend plans.',
    minWords: 60,
    maxWords: 120,
    checklist: ['Greet your friend', 'Say one plan', 'End politely'],
  },
  translation: {
    level: 'A1',
    topic: sampleTopic,
    en: ['I go to school by bike.'],
    vi: ['Tôi đi học bằng xe đạp.'],
  },
  guide: {
    category: Object.keys(guideCategories)[0],
    question: { vi: 'Bạn là ai?', en: 'Who are you?' },
    answer: { vi: 'Mình là Tom, trợ giảng của EnglishUp.', en: 'I am Tom, the EnglishUp tutor.' },
    keywords: ['who are you', 'bạn là ai'],
  },
  quiz: {
    level: 'A2',
    category: 'article',
    sentence: 'She bought ___ umbrella yesterday.',
    options: ['a', 'an', 'the', 'no article'],
    answer: 'an',
    explanation: 'Umbrella starts with a vowel sound, so we use an.',
  },
  relation: {
    word: 'big',
    pos: 'adjective',
    level: 'A1',
    meaning: 'to, lớn',
    definition: 'of large size',
    example: 'They live in a big house.',
    synonyms: [{ word: 'large', meaning: 'rộng, lớn', example: 'It is a large room.' }],
    antonyms: [{ word: 'small', meaning: 'nhỏ', example: 'It is a small room.' }],
    usageNote: { vi: 'Big thân mật hơn large.', en: 'Big is more casual than large.' },
  },
};

/** A CSV with the kind's header row and one example row (UTF-8 with BOM so Excel shows Vietnamese). */
export function sampleCsv(kind: ContentKind): string {
  const fields = specs[kind];
  const example = sampleDrafts[kind] ?? {};
  return toCsv([
    fields.map((f) => f.key),
    fields.map((f) => {
      const value = getPath(example, f.key);
      return Array.isArray(value) ? value.join(' | ') : value === undefined ? '' : String(value);
    }),
  ]);
}

/** For kinds CSV cannot hold: a JSON array with one empty item to fill in. */
export const sampleJson = (kind: ContentKind) =>
  `${JSON.stringify([blankItem(kind, `${prefixes[kind]}-example`)], null, 2)}\n`;
