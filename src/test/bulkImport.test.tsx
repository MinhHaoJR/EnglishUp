import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ContentManager from '../features/admin/ContentManager';
import { seedRows } from '../data/seed';
import { applyContent } from '../services/content';
import { useAuth } from '../services/auth';
import { db } from '../services/storage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const existingWord = seedRows.find((r) => r.kind === 'word')!.data as {
  word: string;
  pos: string;
};
const head = 'word,pos,meaning,definition,examples,level,topic';
const line = (word: string, pos = 'noun') =>
  `${word},${pos},nghĩa của ${word},the meaning of ${word},I use ${word} daily.,A2,Daily life`;

let fetchMock: ReturnType<typeof vi.fn>;
let fill: (items: { word: string }[]) => Response;
let bulk: (items: { id: string }[]) => Response;

beforeEach(() => {
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'admin@example.test',
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  useAuth.setState({ email: 'admin@example.test' });
  fill = (items) =>
    json({
      items: items.map((i) => ({
        word: i.word,
        ipa: '/x/',
        pos: 'verb',
        meaning: 'nghĩa AI',
        definition: `to ${i.word} something`,
        example: `We ${i.word} it.`,
        level: 'B1',
      })),
    });
  bulk = (items) =>
    json({ added: items.map((i) => i.id), skipped: [], pendingEmbedding: items.length });
  fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(init.body as string) : null;
    if (path === '/api/content') return Promise.resolve(json(seedRows));
    if (path === '/api/admin/content/word/fill') return Promise.resolve(fill(body.items));
    if (path.endsWith('/bulk')) return Promise.resolve(bulk(body.items));
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(async () => {
  applyContent(seedRows);
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
  await db.lessons.clear();
});

const calls = (suffix: string) =>
  fetchMock.mock.calls.filter(([path]) => String(path).endsWith(suffix));

async function openImport(tab?: RegExp) {
  render(
    <MemoryRouter>
      <ContentManager />
    </MemoryRouter>,
  );
  if (tab) await userEvent.click(await screen.findByRole('tab', { name: tab }));
  await userEvent.click(await screen.findByRole('button', { name: 'Nhập nhiều mục' }));
  return screen.getByRole('dialog', { name: /Nhập nhiều mục: / });
}
const upload = (dialog: HTMLElement, content: string, name = 'words.csv') =>
  userEvent.upload(
    within(dialog).getByLabelText('Chọn file học liệu'),
    new File([content], name, { type: 'text/csv' }),
  );
const statusOf = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole('listitem')
    .map((li) => li.className.replace('bulk-row ', ''));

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

describe('bulk import', () => {
  it('keeps the single add button and opens a dialog with Esc to close', async () => {
    const dialog = await openImport();
    expect(within(dialog).getByRole('heading', { name: /Từ vựng/ })).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Tải file mẫu CSV' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Thêm từ vựng' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Nhập nhiều mục' })).toHaveFocus(),
    );
  });

  it('previews new, repeated, existing and invalid rows and sends only the new ones', async () => {
    const dialog = await openImport();
    await upload(
      dialog,
      [
        head,
        line('lantern'),
        line('Lantern'),
        line(existingWord.word, existingWord.pos),
        `kite,noun,nghĩa,the meaning,I use kite.,Z9,Daily life`,
        line('anchor'),
      ].join('\r\n'),
    );
    expect(
      await within(dialog).findByText(/5 dòng: 2 mới, 1 trùng trong file, 1 đã có, 1 lỗi/),
    ).toBeVisible();
    expect(statusOf(dialog)).toEqual(['new', 'duplicate', 'exists', 'invalid', 'new']);

    // The chips say it in words and the filter narrows the table.
    await userEvent.click(within(dialog).getByRole('button', { name: /^Lỗi/ }));
    expect(statusOf(dialog)).toEqual(['invalid']);
    expect(within(dialog).getByText(/Trình độ: /)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /^Tất cả/ }));

    await userEvent.click(within(dialog).getByRole('button', { name: 'Thêm 2 mục mới' }));
    expect(await within(dialog).findByText('Đã thêm 2 mục')).toBeInTheDocument();
    expect(within(dialog).getByText(/Đồng bộ mục chờ/)).toBeInTheDocument();

    const [call] = calls('/api/admin/content/word/bulk');
    expect(call[1]).toMatchObject({ method: 'POST' });
    const sent = JSON.parse((call[1] as RequestInit).body as string).items;
    expect(sent.map((i: { word: string }) => i.word)).toEqual(['lantern', 'anchor']);
    expect(sent[0]).toMatchObject({
      id: 'v-lantern',
      level: 'A2',
      examples: ['I use lantern daily.'],
    });
    // The list is reloaded after the add.
    expect(calls('/api/content').length).toBeGreaterThan(1);
  });

  it('reports what the server skipped', async () => {
    bulk = (items) =>
      json({
        added: [items[0].id],
        skipped: [{ index: 1, id: items[1].id, reason: 'exists', errors: [] }],
        pendingEmbedding: 1,
      });
    const dialog = await openImport();
    await upload(dialog, [head, line('lantern'), line('anchor')].join('\n'));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Thêm 2 mục mới' }));
    expect(await within(dialog).findByText('Đã thêm 1 mục')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Bỏ qua 1 mục: 1 đã có, 0 trùng, 0 không hợp lệ/),
    ).toBeInTheDocument();
  });

  it('lets the AI complete bare words, then checks them again', async () => {
    const dialog = await openImport();
    await upload(
      dialog,
      ['word,meaning', `${existingWord.word},nghĩa`, 'quillfeather,bút lông', 'zorblat'].join('\n'),
    );
    // A word the library already has is not sent to the AI.
    const button = await within(dialog).findByRole('button', { name: 'AI điền 2 mục còn thiếu' });
    expect(within(dialog).getByRole('button', { name: /^Thêm 0 mục mới/ })).toBeDisabled();
    await userEvent.click(button);

    expect(await within(dialog).findByText(/AI đã điền \d+ mục/)).toBeInTheDocument();
    const [call] = calls('/api/admin/content/word/fill');
    const hints = JSON.parse((call[1] as RequestInit).body as string).items;
    expect(hints[0]).toMatchObject({ level: 'A1', topic: 'Daily life' });
    expect(hints.map((h: { word: string }) => h.word)).toEqual(['quillfeather', 'zorblat']);
    expect(within(dialog).getAllByText('AI điền').length).toBeGreaterThan(0);
    expect(within(dialog).getByRole('button', { name: /^Thêm \d+ mục mới/ })).toBeEnabled();
  });

  it('says so when the AI is busy and keeps what was filled', async () => {
    fill = () => new Response(null, { status: 503 });
    const dialog = await openImport();
    await upload(dialog, ['word,meaning', 'lantern,đèn lồng'].join('\n'));
    await userEvent.click(await within(dialog).findByRole('button', { name: /^AI điền 1 mục/ }));
    expect(await within(dialog).findByText(/AI đang bận hoặc hết lượt dùng/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^AI điền 1 mục/ })).toBeEnabled();
  });

  it('reads a Word document with word: meaning lines', async () => {
    const xml =
      '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      '<w:p><w:r><w:t>Quillfeather: bút lông</w:t></w:r></w:p></w:body></w:document>';
    const raw = new TextEncoder().encode(xml);
    const { method, data } = await deflateRaw(raw);
    const name = new TextEncoder().encode('word/document.xml');
    const local = new Uint8Array(30 + name.length);
    new DataView(local.buffer).setUint16(26, name.length, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, data.length, true);
    cv.setUint16(28, name.length, true);
    central.set(name, 46);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(10, 1, true);
    ev.setUint32(12, central.length, true);
    ev.setUint32(16, local.length + data.length, true);
    const dialog = await openImport();
    await userEvent.upload(
      within(dialog).getByLabelText('Chọn file học liệu'),
      new File([Uint8Array.from([...local, ...data, ...central, ...end])], 'unit1.docx'),
    );
    expect(await within(dialog).findByText('quillfeather — bút lông')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^AI điền 1 mục/ })).toBeInTheDocument();
  });

  it('shows a clear reason for a bad file and for kinds CSV cannot hold', async () => {
    const dialog = await openImport();
    await upload(dialog, 'foo,bar\n1,2');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /Hàng đầu phải là tiêu đề cột/,
    );
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('tab', { name: /Bài đọc/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Nhập nhiều mục' }));
    const reading = screen.getByRole('dialog');
    expect(within(reading).getByText(/chỉ nhận file \.json/)).toBeInTheDocument();
    expect(within(reading).getByRole('button', { name: 'Tải file mẫu JSON' })).toBeInTheDocument();
    expect(within(reading).queryByLabelText('Trình độ mặc định')).not.toBeInTheDocument();
    await upload(reading, '[{"id":"r-zz","title":"A day"}]', 'reading.json');
    expect(
      await within(reading).findByText(/1 dòng: 0 mới, 0 trùng trong file, 0 đã có, 1 lỗi/),
    ).toBeInTheDocument();
    expect(within(reading).getByText(/Trình độ: chưa điền/)).toBeInTheDocument();
  });

  it('reports a batch the server refused instead of failing silently', async () => {
    bulk = () => new Response(null, { status: 403 });
    const dialog = await openImport();
    await upload(dialog, [head, line('lantern')].join('\n'));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Thêm 1 mục mới' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /Chưa gửi được 1 mục \(mã lỗi 403\)/,
    );
  });
});
