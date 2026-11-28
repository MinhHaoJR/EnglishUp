import { seedRows } from '../data/seed';
import { contentKinds, type ContentKind, type ContentRow } from './content';
import {
  analyze,
  applyFill,
  csvSupported,
  docxToDrafts,
  keyOf,
  newId,
  norm,
  normWord,
  parseDocxXml,
  readImportFile,
  readZipEntry,
  sampleCsv,
  sampleDrafts,
  sampleJson,
  splitList,
  summarize,
  tableToDrafts,
  wordLines,
  lowerHeadword,
  ImportError,
} from './contentImport';
import { parseCSV } from './csv';

const at = '2026-11-10T08:00:00Z';
const row = (kind: string, id: string, data: Record<string, unknown>): ContentRow => ({
  kind,
  id,
  data,
  hidden: false,
  updatedAt: at,
});
const library: ContentRow[] = [
  row('word', 'v-harbour', { id: 'v-harbour', word: 'harbour', pos: 'noun' }),
  row('word', 'v-run', { id: 'v-run', word: 'run', pos: 'verb' }),
];

/** Compresses raw bytes with CompressionStream, falling back to stored (method 0) if absent. */
async function deflateRaw(raw: Uint8Array): Promise<{ method: number; data: Uint8Array }> {
  const Stream = globalThis.CompressionStream;
  if (typeof Stream === 'undefined') return { method: 0, data: raw };
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(raw);
      controller.close();
    },
  }).pipeThrough(
    new Stream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>,
  );
  const reader = stream.getReader();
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
  return { method: 8, data: out };
}

/** A minimal zip with one entry, deflated like Word does. */
async function zipOf(name: string, content: string, stored = false) {
  const raw = new TextEncoder().encode(content);
  const { method, data } = stored ? { method: 0, data: raw } : await deflateRaw(raw);
  const label = new TextEncoder().encode(name);
  const local = new Uint8Array(30 + label.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(8, method, true);
  lv.setUint32(18, data.length, true);
  lv.setUint32(22, raw.length, true);
  lv.setUint16(26, label.length, true);
  local.set(label, 30);
  const central = new Uint8Array(46 + label.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(10, method, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, raw.length, true);
  cv.setUint16(28, label.length, true);
  cv.setUint32(42, 0, true);
  central.set(label, 46);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, local.length + data.length, true);
  return Uint8Array.from([...local, ...data, ...central, ...end]);
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const para = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
const cell = (...lines: string[]) => `<w:tc>${lines.map(para).join('')}</w:tc>`;
const documentXml = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`;
const wordTable =
  '<w:tbl>' +
  `<w:tr>${cell('word')}${cell('meaning')}${cell('pos')}</w:tr>` +
  `<w:tr>${cell('lantern')}${cell('đèn lồng')}${cell('noun')}</w:tr>` +
  `<w:tr>${cell('Professional')}${cell('chuyên nghiệp')}${cell('')}</w:tr>` +
  '</w:tbl>';

describe('duplicate keys follow the server', () => {
  it('normalises text and headwords', () => {
    expect(norm('  Big   House ')).toBe('big house');
    expect(normWord('To  Run')).toBe('run');
    expect(normWord('a Well-known')).toBe('well known');
    expect(normWord('the')).toBe('the');
  });

  it('builds a key per kind', () => {
    expect(keyOf('word', { word: 'To Run', pos: 'Verb' })).toBe('run|verb');
    expect(keyOf('word', { word: 'run' })).toBeNull();
    expect(keyOf('structure', { formula: ' Not  only ' })).toBe('not only');
    expect(keyOf('translation', { en: ['I  Run', 'x'] })).toBe('i run');
    expect(keyOf('tense', { name: { en: 'Past Simple' } })).toBe('past simple');
    expect(keyOf('guide', { question: { en: 'Who?' } })).toBe('who?');
    expect(keyOf('roadmap', { from: 'A1', to: 'A2' })).toBe('a1-a2');
    expect(keyOf('dictation', { text: 'Hello.' })).toBe('hello.');
    expect(keyOf('quiz', { sentence: 'a ___ b' })).toBe('a ___ b');
    expect(keyOf('reading', { title: 'Title' })).toBe('title');
  });
});

describe('ids', () => {
  it('uses <prefix>-<slug>, avoiding the ids taken', () => {
    const taken = new Set(['v-cafe']);
    expect(newId('word', { word: 'Café' }, taken)).toBe('v-cafe-2');
    expect(newId('word', { word: 'Bến cảng' }, taken)).toBe('v-ben-cang');
    expect(newId('reading', { title: 'My Day' }, taken)).toBe('r-my-day');
  });
  it('keeps the formats the schemas require', () => {
    expect(newId('structure', {}, new Set(['s101']))).toBe('s102');
    const tense = newId('tense', { name: { en: 'Past 2 Simple' } }, new Set(['t-past-simple']));
    expect(tense).toBe('t-past-simple-b');
    expect(tense).toMatch(/^t-[a-z-]+$/);
    expect(newId('relation', { word: 'big', level: 'A1' }, new Set())).toBe('rel-a1-big');
    expect(newId('guide', { question: { en: 'Who are you?' } }, new Set())).toMatch(
      /^g-[a-z0-9-]+$/,
    );
  });
});

describe('CSV and table reading', () => {
  it('reads lists with " | " and nested keys', () => {
    expect(splitList('a | b|c')).toEqual(['a', 'b', 'c']);
    const guide = tableToDrafts('guide', [
      ['category', 'question.vi', 'question.en', 'keywords', 'ignored'],
      ['greeting', 'Chào?', 'Hi?', 'hi | hello', 'x'],
    ]);
    expect(guide[0]).toEqual({
      category: 'greeting',
      question: { vi: 'Chào?', en: 'Hi?' },
      keywords: ['hi', 'hello'],
    });
  });

  it('turns nested synonym columns into arrays and numbers into numbers', () => {
    const [entry] = tableToDrafts('relation', [
      ['word', 'synonyms.0.word', 'synonyms.0.meaning'],
      ['big', 'large', 'lớn'],
    ]);
    expect(entry.synonyms).toEqual([{ word: 'large', meaning: 'lớn' }]);
    const [prompt] = tableToDrafts('writing', [
      ['title', 'minWords'],
      ['A', '60'],
    ]);
    expect(prompt.minWords).toBe(60);
  });

  it('refuses a table without recognised headers, and kinds with nested rows', () => {
    expect(() =>
      tableToDrafts('word', [
        ['foo', 'bar'],
        ['a', 'b'],
      ]),
    ).toThrow(ImportError);
    expect(() => tableToDrafts('word', [['meaning'], ['a']])).toThrow(ImportError);
    for (const kind of ['reading', 'listening', 'tense', 'roadmap'] as ContentKind[]) {
      expect(csvSupported(kind)).toBe(false);
      expect(() => tableToDrafts(kind, [['title'], ['a']])).toThrow(/json/i);
    }
  });

  it('reads a file with a BOM, quotes and Vietnamese', async () => {
    const csv = '﻿word,meaning,pos\r\n"lantern, paper","đèn lồng, giấy",noun\r\n\r\n';
    const file = new File([csv], 'words.csv', { type: 'text/csv' });
    const drafts = await readImportFile('word', file);
    expect(drafts).toEqual([
      { word: 'lantern, paper', meaning: 'đèn lồng, giấy', pos: 'noun', ipa: '' },
    ]);
  });

  it('reads JSON arrays for every kind, and rejects other files', async () => {
    const json = new File([JSON.stringify([{ id: 'r-x', title: 'T' }])], 'a.json');
    expect(await readImportFile('reading', json)).toEqual([{ id: 'r-x', title: 'T' }]);
    await expect(readImportFile('reading', new File(['{"a":1}'], 'a.json'))).rejects.toThrow(
      ImportError,
    );
    await expect(readImportFile('word', new File(['x'], 'a.pdf'))).rejects.toThrow(ImportError);
    await expect(readImportFile('reading', new File(['a,b'], 'a.csv'))).rejects.toThrow(/json/i);
  });
});

describe('Word files', () => {
  it('reads "word: meaning" lines, with = alternatives, and skips headings and blanks', () => {
    expect(
      wordLines([
        'Unit 1: Work',
        'Vocabulary list',
        'Professional: chuyên nghiệp',
        '- Debate = argument: tranh luận',
        '2. Take care of: chăm sóc',
        'Note: ',
      ]),
    ).toEqual([
      { word: 'professional', meaning: 'chuyên nghiệp', ipa: '' },
      { word: 'debate', meaning: 'tranh luận', ipa: '' },
      { word: 'take care of', meaning: 'chăm sóc', ipa: '' },
    ]);
  });

  it('parses tables and loose paragraphs from document.xml', () => {
    const parsed = parseDocxXml(
      documentXml(para('Từ vựng') + wordTable + para('Debate = argument: tranh luận')),
    );
    expect(parsed.tables).toHaveLength(1);
    expect(parsed.tables[0][1]).toEqual(['lantern', 'đèn lồng', 'noun']);
    // Text inside the table is not counted twice as loose paragraphs.
    expect(parsed.paragraphs).toEqual(['Từ vựng', 'Debate = argument: tranh luận']);
    const drafts = docxToDrafts('word', parsed);
    expect(drafts.map((d) => d.word)).toEqual(['lantern', 'Professional', 'debate']);
    expect(drafts[2].meaning).toBe('tranh luận');
  });

  it('joins several paragraphs of a cell so list columns work', () => {
    const xml = documentXml(
      `<w:tbl><w:tr>${cell('text')}${cell('level')}${cell('topic')}</w:tr><w:tr>${cell('One.', 'Two.')}${cell('A1')}${cell('Daily life')}</w:tr></w:tbl>`,
    );
    expect(docxToDrafts('dictation', parseDocxXml(xml))[0].text).toBe('One.\nTwo.');
  });

  it('says so when nothing usable is in the document', () => {
    expect(() => docxToDrafts('word', parseDocxXml(documentXml(para('Nothing here'))))).toThrow(
      ImportError,
    );
    expect(() => parseDocxXml('<not xml')).toThrow(ImportError);
  });

  it('unzips document.xml, deflated or stored', async () => {
    const xml = documentXml(wordTable);
    for (const stored of [false, true]) {
      const zip = await zipOf('word/document.xml', xml, stored);
      const found = await readZipEntry(zip, 'word/document.xml');
      expect(new TextDecoder().decode(found!)).toBe(xml);
      expect(await readZipEntry(zip, 'word/other.xml')).toBeNull();
    }
    await expect(readZipEntry(new Uint8Array(40), 'x')).rejects.toThrow(ImportError);
  });

  it('reads a whole .docx file', async () => {
    const zip = await zipOf(
      'word/document.xml',
      documentXml(wordTable + para('Debate: tranh luận')),
    );
    const file = new File([zip], 'words.docx');
    const drafts = await readImportFile('word', file);
    expect(drafts.map((d) => d.word)).toEqual(['lantern', 'Professional', 'debate']);
  });
});

describe('checking rows against the library', () => {
  const full = (word: string, pos: string, extra: Record<string, unknown> = {}) => ({
    word,
    ipa: '',
    pos,
    meaning: 'nghĩa',
    definition: 'a definition',
    examples: ['An example.'],
    level: 'A1',
    topic: 'Daily life',
    ...extra,
  });

  it('marks new, in-file duplicate, existing and invalid rows', () => {
    const preview = analyze(
      'word',
      [
        full('lantern', 'noun'),
        full('The Lantern', 'noun'),
        full('run', 'verb'),
        full('lantern', 'verb'),
        full('broken', 'noun', { level: 'Z9' }),
        { ...full('', 'noun') },
      ],
      library,
    );
    expect(preview.map((r) => r.status)).toEqual([
      'new',
      'duplicate',
      'exists',
      'new',
      'invalid',
      'invalid',
    ]);
    expect(preview[1].reason![0]).toMatch(/dòng 1/);
    expect(preview[4].reason![0]).toMatch(/Trình độ/);
    expect(summarize(preview)).toMatchObject({
      total: 6,
      new: 2,
      duplicate: 1,
      exists: 1,
      invalid: 2,
      ready: 2,
    });
    expect(preview[0].item).toMatchObject({ id: 'v-lantern', word: 'lantern' });
    expect(preview[3].id).not.toBe(preview[0].id);
  });

  it('treats a word without a part of speech as existing when any library word matches', () => {
    const preview = analyze(
      'word',
      [
        { word: 'Harbour', meaning: 'bến cảng' },
        { word: 'lantern', meaning: 'đèn lồng' },
        { word: 'Lantern', meaning: 'đèn' },
        full('lantern', 'noun'),
      ],
      library,
      { level: 'A2', topic: 'Travel' },
    );
    expect(preview.map((r) => r.status)).toEqual(['exists', 'new', 'duplicate', 'duplicate']);
    expect(preview[1]).toMatchObject({ needsFill: true, item: null });
    expect(summarize(preview)).toMatchObject({ fill: 1, ready: 0 });
  });

  it('after the AI fills a row it is checked again on word and part of speech', () => {
    const [before] = analyze('word', [{ word: 'run', meaning: 'chạy' }], []);
    expect(before.needsFill).toBe(true);
    const filled = applyFill(
      { word: 'run', meaning: 'chạy', ipa: '' },
      {
        word: 'run',
        ipa: '/rʌn/',
        pos: 'verb',
        meaning: 'khác',
        definition: 'to move fast on foot',
        example: 'I run daily.',
        level: 'A1',
      },
    );
    // The file's own meaning wins; empty fields take the AI's text.
    expect(filled).toMatchObject({
      meaning: 'chạy',
      pos: 'verb',
      ipa: '/rʌn/',
      examples: ['I run daily.'],
    });
    const [existing] = analyze('word', [filled], library, { level: 'A1', topic: 'Daily life' });
    expect(existing.status).toBe('exists');
    const [fresh] = analyze('word', [filled], [], { level: 'A1', topic: 'Daily life' });
    expect(fresh).toMatchObject({ status: 'new', needsFill: false });
    expect(fresh.item).toBeTruthy();
  });

  it('applies the default level and topic to vocabulary rows that lack them', () => {
    const [r] = analyze('word', [full('kite', 'noun', { level: '', topic: '' })], [], {
      level: 'B2',
      topic: 'Travel',
    });
    expect(r.item).toMatchObject({ level: 'B2', topic: 'Travel' });
  });

  it('refuses an id already in the library', () => {
    const [r] = analyze('word', [full('kite', 'noun', { id: 'v-run' })], library);
    expect(r.status).toBe('exists');
  });

  it('checks the kinds that use another key', () => {
    const rows = [row('dictation', 'd1', { id: 'd1', text: 'Hello there.' })];
    const preview = analyze(
      'dictation',
      [
        { text: 'hello  there.', level: 'A1', topic: 'Daily life' },
        { text: 'Good night.', level: 'A1', topic: 'Daily life' },
        { text: 'Good night.', level: 'A1', topic: 'Daily life' },
        { text: '', level: 'A1', topic: 'Daily life' },
      ],
      rows,
    );
    expect(preview.map((r) => r.status)).toEqual(['exists', 'new', 'duplicate', 'invalid']);
  });
});

describe('sample files', () => {
  it('every CSV kind has a sample that its own schema accepts', () => {
    for (const kind of Object.keys(contentKinds) as ContentKind[]) {
      if (!csvSupported(kind)) continue;
      const [head, line] = parseCSV(sampleCsv(kind));
      expect(head.length).toBeGreaterThan(2);
      const [draft] = tableToDrafts(kind, [head, line]);
      const [checked] = analyze(kind, [draft], []);
      expect(checked.reason, kind).toBeNull();
      expect(checked.status, kind).toBe('new');
      expect(sampleDrafts[kind], kind).toBeDefined();
    }
  });

  it('kinds with nested rows get a JSON sample', () => {
    expect(JSON.parse(sampleJson('reading'))).toHaveLength(1);
  });

  it('the shipped content is all "exists" when imported back', () => {
    const word = seedRows.find((r) => r.kind === 'word')!;
    const [r] = analyze('word', [word.data as Record<string, unknown>], seedRows);
    expect(r.status).toBe('exists');
  });
});

test('word-list lines keep the library lower-case headwords but leave acronyms and mixed case alone', () => {
  expect(lowerHeadword('Professional')).toBe('professional');
  expect(lowerHeadword('Further education')).toBe('further education');
  expect(lowerHeadword('IELTS')).toBe('IELTS');
  expect(lowerHeadword('iPhone')).toBe('iPhone');
  expect(lowerHeadword('New York')).toBe('New York');
  expect(
    wordLines(['Literacy: khả năng đọc viết', 'Tuition = course fee: học phí']).map((w) => w.word),
  ).toEqual(['literacy', 'tuition']);
});
