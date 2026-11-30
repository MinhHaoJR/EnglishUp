import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router-dom';
import ChatWidget from '../features/assistant/ChatWidget';
import { useAuth } from '../services/auth';
import { resetTutorVoiceCache } from '../services/tutorVoice';

// jsdom has no PointerEvent; a MouseEvent that carries a pointer id is enough for the drag handlers.
if (!('PointerEvent' in window)) {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetTutorVoiceCache();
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
  fetchMock = vi.fn(() =>
    Promise.resolve(
      json({
        conversationId: '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c',
        answer: 'Routine là thói quen hằng ngày [1].',
        citations: [{ n: 1, sourceType: 'word', sourceId: 'v-1-1', title: 'routine', score: 0.8 }],
        questionsLeft: 19,
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
});

const show = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/reading">Đi tới bài đọc</Link>
      <ChatWidget />
    </MemoryRouter>,
  );
const toggle = () => screen.getByRole('button', { name: 'Trợ giảng Tom' });

it('opens from the corner, sends with Enter and keeps the chat across pages', async () => {
  show();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(toggle()).toHaveAttribute('aria-expanded', 'false');

  await userEvent.click(toggle());
  expect(screen.getByRole('dialog', { name: 'Trợ giảng Tom' })).toBeInTheDocument();
  const box = screen.getByRole('textbox', { name: 'Câu hỏi của bạn' });
  expect(box).toHaveFocus();
  expect(screen.getByText(/Hỏi mình về từ vựng/)).toBeInTheDocument();
  await userEvent.type(box, 'routine là gì?{Enter}');
  expect(await screen.findByText('Routine là thói quen hằng ngày [1].')).toBeInTheDocument();
  // Once a question is sent, the welcome steps aside and only the conversation remains.
  expect(screen.queryByText(/Hỏi mình về từ vựng/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Từ vựng: routine' })).toHaveAttribute(
    'href',
    '/vocabulary',
  );

  await userEvent.click(screen.getByRole('link', { name: 'Đi tới bài đọc' }));
  expect(screen.getByText('Routine là thói quen hằng ngày [1].')).toBeInTheDocument();
});

it('Shift+Enter adds a line instead of sending', async () => {
  show();
  await userEvent.click(toggle());
  const box = screen.getByRole('textbox', { name: 'Câu hỏi của bạn' });
  await userEvent.type(box, 'dòng một{Shift>}{Enter}{/Shift}dòng hai');
  expect(box).toHaveValue('dòng một\ndòng hai');
  expect(fetchMock).not.toHaveBeenCalledWith('/api/assistant/ask', expect.anything());
  expect(fetchMock.mock.calls.filter(([path]) => path !== '/api/tts/status')).toEqual([]);
});

it('closes with Escape and returns focus to the corner button', async () => {
  show();
  await userEvent.click(toggle());
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(toggle()).toHaveFocus();
});

it('asks signed-out learners to sign in and hides on the full tutor page', async () => {
  useAuth.setState({ email: null });
  const { unmount } = show();
  await userEvent.click(toggle());
  expect(screen.getByRole('link', { name: 'đăng nhập hoặc tạo tài khoản' })).toBeInTheDocument();
  unmount();

  show('/assistant');
  expect(screen.queryByRole('button', { name: 'Trợ giảng Tom' })).not.toBeInTheDocument();
});

it('sends a suggested question and splits a long answer into bubbles', async () => {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      json({
        conversationId: '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c',
        answer: 'Routine là thói quen hằng ngày [1].\n\nHabit là việc bạn làm thường xuyên [2].',
        citations: [],
        questionsLeft: 18,
      }),
    ),
  );
  show();
  await userEvent.click(toggle());
  await userEvent.click(
    screen.getByRole('button', { name: '"routine" và "habit" khác nhau thế nào?' }),
  );

  const first = await screen.findByText('Routine là thói quen hằng ngày [1].');
  const second = screen.getByText('Habit là việc bạn làm thường xuyên [2].');
  expect(first).toHaveClass('bubble');
  expect(second).toHaveClass('bubble');
  expect(first.parentElement).toBe(second.parentElement);
  const askCall = fetchMock.mock.calls.find(([path]) => path === '/api/assistant/ask') as [
    string,
    RequestInit,
  ];
  expect(askCall).toBeDefined();
  const body = JSON.parse(askCall[1].body as string);
  expect(body.question).toBe('"routine" và "habit" khác nhau thế nào?');
  expect(screen.queryByRole('button', { name: /khác nhau thế nào/ })).not.toBeInTheDocument();
});

// jsdom's window is 1024 × 768, so the head starts 20px from the bottom-right corner at 944, 688.
const at = (element: HTMLElement) => [
  Math.round(parseFloat(element.style.left)),
  Math.round(parseFloat(element.style.top)),
];
const drag = (element: HTMLElement, from: [number, number], to: [number, number]) => {
  fireEvent.pointerDown(element, { button: 0, pointerId: 1, clientX: from[0], clientY: from[1] });
  fireEvent.pointerMove(element, {
    pointerId: 1,
    clientX: (from[0] + to[0]) / 2,
    clientY: (from[1] + to[1]) / 2,
  });
  fireEvent.pointerUp(element, { pointerId: 1, clientX: to[0], clientY: to[1] });
  // Browsers send a click after the release; it must not open the chat.
  fireEvent.click(element);
};

it('drags Tom anywhere in the window without opening the chat, and remembers the spot', () => {
  const { unmount } = show();
  expect(at(toggle())).toEqual([944, 688]);
  drag(toggle(), [970, 715], [500, 300]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(at(toggle())).toEqual([474, 273]);
  unmount();

  show();
  expect(at(toggle())).toEqual([474, 273]);
});

it('keeps Tom inside the window and opens the chat beside him, towards the middle', async () => {
  show();
  drag(toggle(), [970, 715], [5000, 5000]);
  expect(at(toggle())).toEqual([944, 688]);

  drag(toggle(), [970, 715], [60, 60]);
  expect(at(toggle())).toEqual([34, 33]);
  await userEvent.click(toggle());
  const panel = screen.getByRole('dialog', { name: 'Trợ giảng Tom' });
  // Below the head (there is no room above) and lined up with its left side.
  expect(at(panel)).toEqual([34, 105]);
  expect(parseFloat(panel.style.height)).toBeGreaterThanOrEqual(320);
});

it('moves Tom with the arrow keys, Home brings him back, and Enter still opens the chat', async () => {
  show();
  toggle().focus();
  await userEvent.keyboard('{ArrowLeft}');
  expect(at(toggle())).toEqual([920, 688]);
  await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}');
  expect(at(toggle())).toEqual([920, 592]);
  await userEvent.keyboard('{Home}');
  expect(at(toggle())).toEqual([944, 688]);
  expect(toggle()).toHaveAccessibleDescription(/phím mũi tên/);
  await userEvent.keyboard('{Enter}');
  expect(screen.getByRole('dialog', { name: 'Trợ giảng Tom' })).toBeInTheDocument();
});

it('links grammar questions, synonym notes and speaking lessons to the pages that practise them', async () => {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      json({
        conversationId: '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c',
        answer: 'Dùng walks [1]. Big gần nghĩa large [2]. Luyện đọc to bài này [3].',
        citations: [
          {
            n: 1,
            sourceType: 'quiz',
            sourceId: 'q-a1-001',
            title: 'She walks to school every day.',
            score: 0.8,
          },
          { n: 2, sourceType: 'relation', sourceId: 'rel-a1-big', title: 'big', score: 0.7 },
          { n: 3, sourceType: 'speaking', sourceId: 's1', title: 'A fresh morning', score: 0.6 },
        ],
        questionsLeft: 17,
      }),
    ),
  );
  show();
  await userEvent.click(toggle());
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }),
    'walk hay walks?{Enter}',
  );
  expect(
    await screen.findByRole('link', { name: 'Câu hỏi ngữ pháp: She walks to school every day.' }),
  ).toHaveAttribute('href', '/game?mode=grammar');
  expect(screen.getByRole('link', { name: 'Đồng nghĩa và trái nghĩa: big' })).toHaveAttribute(
    'href',
    '/vocabulary?tab=relations',
  );
  expect(screen.getByRole('link', { name: 'Bài nói: A fresh morning' })).toHaveAttribute(
    'href',
    '/speaking',
  );
});

it('renders animated internal parts inside TutorAvatar and toggles busy state while replying', async () => {
  let resolveAsk!: (response: Response) => void;
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/tts/status') {
      return Promise.resolve(json({ vi: false, mixed: false, voices: [] }));
    }
    return new Promise<Response>((resolve) => {
      resolveAsk = resolve;
    });
  });

  show();
  const headAvatar = toggle().querySelector('svg.tutor-avatar');
  expect(headAvatar).toBeInTheDocument();
  expect(headAvatar?.querySelector('.tom-av-eye-l')).toBeInTheDocument();
  expect(headAvatar?.querySelector('.tom-av-tassel')).toBeInTheDocument();
  expect(headAvatar).not.toHaveAttribute('data-busy');

  await userEvent.click(toggle());
  const panel = screen.getByRole('dialog', { name: 'Trợ giảng Tom' });
  const headerAvatar = panel.querySelector('.chat-header-avatar svg.tutor-avatar');
  expect(headerAvatar).toBeInTheDocument();

  // Multiple avatar instances must have distinct clipPath IDs so SVG definitions never collide.
  const clipIds = [...document.querySelectorAll('svg.tutor-avatar clipPath')].map((el) => el.id);
  expect(new Set(clipIds).size).toBe(clipIds.length);

  await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'hello{Enter}');
  expect(toggle()).toHaveAttribute('data-busy', 'true');
  expect(toggle().querySelector('svg.tutor-avatar')).toHaveAttribute('data-busy', 'true');
  expect(panel.querySelector('.chat-header-avatar svg.tutor-avatar')).toHaveAttribute(
    'data-busy',
    'true',
  );

  resolveAsk(
    json({
      conversationId: '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c',
      answer: 'Chào bạn!',
      citations: [],
      questionsLeft: 19,
    }),
  );
  expect(await screen.findByText('Chào bạn!')).toBeInTheDocument();
  expect(toggle()).not.toHaveAttribute('data-busy');
});

it('clears the input immediately while ask is pending and omits the old disclaimer footnote', async () => {
  let resolveAsk!: (response: Response) => void;
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/tts/status') {
      return Promise.resolve(json({ vi: false, mixed: false, voices: [] }));
    }
    return new Promise<Response>((resolve) => {
      resolveAsk = resolve;
    });
  });

  show();
  await userEvent.click(toggle());
  const box = screen.getByRole('textbox', { name: 'Câu hỏi của bạn' });

  expect(document.querySelector('.chat-footnote')).toBeNull();
  expect(screen.queryByText(/Trợ giảng có thể sai/)).not.toBeInTheDocument();
  expect(screen.getByText('Sẵn sàng')).toBeInTheDocument();

  await userEvent.type(box, 'routine nghĩa là gì?{Enter}');

  expect(box).toHaveValue('');
  expect(box).toHaveAttribute('placeholder', 'Tom đang trả lời…');
  expect(screen.getByText('Đang trả lời…')).toBeInTheDocument();

  resolveAsk(
    json({
      conversationId: '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c',
      answer: 'Routine là thói quen.',
      citations: [],
      questionsLeft: 15,
    }),
  );

  expect(await screen.findByText('Routine là thói quen.')).toBeInTheDocument();
  expect(screen.getByText('Còn 15 câu hỏi hôm nay')).toBeInTheDocument();
  expect(screen.getByText('Sẵn sàng')).toBeInTheDocument();
  expect(box).toHaveAttribute('placeholder', 'Nhắn cho trợ giảng Tom…');
});

it('restores the unsent question when ask rejects unless the learner already typed something new', async () => {
  let rejectAsk!: (reason?: unknown) => void;
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/tts/status') {
      return Promise.resolve(json({ vi: false, mixed: false, voices: [] }));
    }
    return new Promise<Response>((_resolve, reject) => {
      rejectAsk = reject;
    });
  });

  show();
  await userEvent.click(toggle());
  const box = screen.getByRole('textbox', { name: 'Câu hỏi của bạn' });

  await userEvent.type(box, 'Câu hỏi chưa gửi{Enter}');
  expect(box).toHaveValue('');

  rejectAsk(new Error('network error'));
  await waitFor(() => expect(box).toHaveValue('Câu hỏi chưa gửi'));
  expect(screen.getByRole('alert')).toHaveTextContent(/Không kết nối được trợ giảng/);
  expect(screen.queryByText('Câu hỏi chưa gửi', { selector: 'p' })).not.toBeInTheDocument();

  // If the learner types a new draft while the next request is pending, failure keeps the new draft.
  await userEvent.clear(box);
  await userEvent.type(box, 'Câu thứ nhất{Enter}');
  expect(box).toHaveValue('');
  await userEvent.type(box, 'Đang gõ câu mới');

  rejectAsk(new Error('network error'));
  await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
  expect(box).toHaveValue('Đang gõ câu mới');
});
