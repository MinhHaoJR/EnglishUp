import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Assistant from '../features/assistant/Assistant';
import { useAuth } from '../services/auth';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const conversationId = '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c';
const citation = { n: 1, sourceType: 'word', sourceId: 'v-1-1', title: 'routine', score: 0.81 };
let conversations: unknown[] = [];

function serve(askStatus = 200, extraCitations: unknown[] = []) {
  fetchMock.mockImplementation((path: string, init?: RequestInit) => {
    if (path === '/api/assistant/ask') {
      if (askStatus !== 200) return Promise.resolve(json({}, askStatus));
      conversations = [
        { id: conversationId, title: 'routine là gì?', updatedAt: '2026-11-09T09:00:00Z' },
      ];
      return Promise.resolve(
        json({
          conversationId,
          answer: 'Routine là thói quen hằng ngày [1].',
          citations: [citation, ...extraCitations],
          questionsLeft: 19,
        }),
      );
    }
    if (path === '/api/assistant/conversations') return Promise.resolve(json(conversations));
    if (path === `/api/assistant/conversations/${conversationId}`) {
      if (init?.method === 'DELETE') {
        conversations = [];
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(
        json([
          {
            role: 'user',
            content: 'Cũ: habit là gì?',
            createdAt: '2026-11-09T09:00:00Z',
            citations: [],
          },
          {
            role: 'assistant',
            content: 'Habit là thói quen [1].',
            createdAt: '2026-11-09T09:00:01Z',
            citations: [{ ...citation, sourceId: 'v-1-8', title: 'habit' }],
          },
        ]),
      );
    }
    return Promise.resolve(json({}, 404));
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'learner@example.test',
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  useAuth.setState({ email: 'learner@example.test' });
  conversations = [];
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
});

const show = () =>
  render(
    <MemoryRouter>
      <Assistant />
    </MemoryRouter>,
  );

it('asks signed-out learners to sign in', () => {
  useAuth.setState({ email: null });
  show();
  expect(screen.getByRole('link', { name: 'đăng nhập hoặc tạo tài khoản' })).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('shows a cited answer and lists the new conversation', async () => {
  serve();
  show();
  expect(screen.getByText('Sẵn sàng')).toBeInTheDocument();
  expect(screen.queryByText(/Trợ giảng có thể sai/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Trả lời từ bài học trong app/)).not.toBeInTheDocument();

  await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'routine là gì?');
  await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));

  expect(await screen.findByText('Routine là thói quen hằng ngày [1].')).toBeInTheDocument();
  const sources = screen.getByRole('list', { name: 'Nguồn' });
  expect(within(sources).getByRole('link', { name: 'Từ vựng: routine' })).toHaveAttribute(
    'href',
    '/vocabulary',
  );
  expect(screen.getByText('Còn 19 câu hỏi hôm nay')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' })).toHaveValue('');
  expect(await screen.findByRole('button', { name: 'routine là gì?' })).toBeInTheDocument();
  const body = JSON.parse(
    (fetchMock.mock.calls.find(([p]) => p === '/api/assistant/ask')![1] as RequestInit)
      .body as string,
  );
  expect(body).toEqual({ question: 'routine là gì?', conversationId: null });
});

it('names a document an admin added among the sources, without a lesson link', async () => {
  serve(200, [
    { n: 2, sourceType: 'document', sourceId: 'doc-7-001', title: 'Linking words', score: 0.74 },
  ]);
  show();
  await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'despite là gì?');
  await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));

  await screen.findByText('Routine là thói quen hằng ngày [1].');
  const sources = screen.getByRole('list', { name: 'Nguồn' });
  expect(within(sources).getByText('Tài liệu: Linking words')).toBeInTheDocument();
  expect(
    within(sources).queryByRole('link', { name: 'Tài liệu: Linking words' }),
  ).not.toBeInTheDocument();
  expect(within(sources).getByRole('link', { name: 'Từ vựng: routine' })).toBeInTheDocument();
});

it('keeps the question and explains a used-up daily limit', async () => {
  serve(429);
  show();
  await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'Một câu nữa');
  await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));

  expect(await screen.findByText(/hết số câu hỏi hôm nay/)).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' })).toHaveValue('Một câu nữa');
  expect(screen.queryByText('Một câu nữa', { selector: 'p' })).not.toBeInTheDocument();
});

it('distinguishes 503 AI service unavailable from 503 free quota exhausted', async () => {
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/assistant/conversations') return Promise.resolve(json([]));
    if (path === '/api/assistant/ask') {
      return Promise.resolve(json({ detail: 'The AI service is unavailable.' }, 503));
    }
    return Promise.resolve(json({}, 404));
  });
  show();
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }),
    'Kiểm tra kết nối',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));

  expect(await screen.findByText(/chưa kết nối được với Google AI/)).toBeInTheDocument();
  expect(screen.queryByText(/hết hạn mức AI miễn phí/)).not.toBeInTheDocument();

  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/assistant/conversations') return Promise.resolve(json([]));
    if (path === '/api/assistant/ask') {
      return Promise.resolve(
        json({ detail: "Today's AI quota is used up; try again tomorrow." }, 503),
      );
    }
    return Promise.resolve(json({}, 404));
  });
  await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
  expect(await screen.findByText(/hết hạn mức AI miễn phí/)).toBeInTheDocument();
});

it('opens, continues and deletes a saved conversation', async () => {
  serve();
  conversations = [
    { id: conversationId, title: 'Cũ: habit là gì?', updatedAt: '2026-11-09T09:00:00Z' },
  ];
  show();
  await userEvent.click(await screen.findByRole('button', { name: 'Cũ: habit là gì?' }));
  expect(await screen.findByText('Habit là thói quen [1].')).toBeInTheDocument();

  await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'Còn routine?');
  await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
  await screen.findByText('Routine là thói quen hằng ngày [1].');
  const body = JSON.parse(
    (fetchMock.mock.calls.find(([p]) => p === '/api/assistant/ask')![1] as RequestInit)
      .body as string,
  );
  expect(body.conversationId).toBe(conversationId);

  await userEvent.click(screen.getByRole('button', { name: 'Xoá: routine là gì?' }));
  await waitFor(() => expect(screen.getByText('Chưa có cuộc trò chuyện nào.')).toBeInTheDocument());
  expect(screen.queryByText('Habit là thói quen [1].')).not.toBeInTheDocument();
});

it('sends a starter question and shows the new chat as the open frame under Today', async () => {
  serve();
  conversations = [];
  show();
  await userEvent.click(
    screen.getByRole('button', { name: /"routine" và "habit" khác nhau thế nào\?/ }),
  );
  expect(await screen.findByText('Routine là thói quen hằng ngày [1].')).toBeInTheDocument();
  const body = JSON.parse(
    (fetchMock.mock.calls.find(([p]) => p === '/api/assistant/ask')![1] as RequestInit)
      .body as string,
  );
  expect(body.question).toBe('"routine" và "habit" khác nhau thế nào?');
  // The mock's conversation is dated 2026-11-09, so it sits under "Earlier" unless that is today.
  const frame = await screen.findByRole('button', { name: 'routine là gì?' });
  expect(frame).toHaveAttribute('aria-current', 'true');
  expect(
    screen.queryByRole('heading', { name: 'Hôm nay bạn muốn hỏi gì?' }),
  ).not.toBeInTheDocument();
});

it('streams SSE deltas live and finishes with citations and remaining count', async () => {
  let releaseSecondChunk!: () => void;
  const secondGate = new Promise<void>((resolve) => {
    releaseSecondChunk = resolve;
  });
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/assistant/conversations') return Promise.resolve(json(conversations));
    if (path === '/api/assistant/ask') {
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(
            encoder.encode(
              `event: meta\ndata: ${JSON.stringify({ conversationId, questionsLeft: 18 })}\n\n` +
                'event: delta\ndata: {"text":"Gọi món: "}\n\n',
            ),
          );
          await secondGate;
          controller.enqueue(
            encoder.encode(
              'event: delta\ndata: {"text":"Could I see the menu? [1]."}\n\n' +
                `event: done\ndata: ${JSON.stringify({
                  conversationId,
                  answer: 'Gọi món: Could I see the menu? [1].',
                  citations: [
                    {
                      n: 1,
                      sourceType: 'guide',
                      sourceId: 'g-p-restaurant',
                      title: 'Gọi món ở nhà hàng nói thế nào?',
                      score: 0.91,
                    },
                  ],
                  questionsLeft: 18,
                })}\n\n`,
            ),
          );
          controller.close();
        },
      });
      return Promise.resolve(
        new Response(body, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
        }),
      );
    }
    return Promise.resolve(json({}, 404));
  });

  show();
  await userEvent.click(screen.getByRole('button', { name: /Gọi món ở nhà hàng nói thế nào\?/ }));

  // Live partial text appears before the final done payload arrives.
  expect(await screen.findByText('Gọi món:')).toHaveClass('streaming');
  releaseSecondChunk();
  await waitFor(() =>
    expect(screen.getByText('Gọi món: Could I see the menu? [1].')).not.toHaveClass('streaming'),
  );
  expect(screen.getByText('Còn 18 câu hỏi hôm nay')).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'Hướng dẫn EnglishUp: Gọi món ở nhà hàng nói thế nào?' }),
  ).toBeInTheDocument();
});
