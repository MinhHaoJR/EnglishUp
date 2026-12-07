import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Assistant from '../features/assistant/Assistant';
import ChatWidget from '../features/assistant/ChatWidget';
import { useAuth } from '../services/auth';
import { resetTutorVoiceCache, speakTutor, stopTutor } from '../services/tutorVoice';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const conversationId = '3f2a8c1e-5b7d-4e9a-8c6b-1d2e3f4a5b6c';

class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

function createMockSynth(
  voices = [
    { lang: 'vi-VN', name: 'Vietnamese' },
    { lang: 'en-US', name: 'English US' },
  ] as SpeechSynthesisVoice[],
) {
  const utterances: FakeUtterance[] = [];

  const synth = {
    getVoices: vi.fn(() => voices),
    speak: vi.fn((u: FakeUtterance) => {
      utterances.push(u);
    }),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  return { synth, utterances };
}

class FakeSpeechRecognition {
  static instances: FakeSpeechRecognition[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((e: { resultIndex?: number; results: unknown }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  stopped = false;
  aborted = false;

  constructor() {
    FakeSpeechRecognition.instances.push(this);
  }

  start = vi.fn(() => {
    this.started = true;
  });

  stop = vi.fn(() => {
    this.stopped = true;
    this.onend?.();
  });

  abort = vi.fn(() => {
    this.aborted = true;
  });

  emitResult(transcript: string, isFinal: boolean) {
    this.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: { isFinal, 0: { transcript } },
      },
    });
  }

  emitError(error: string) {
    this.onerror?.({ error });
  }

  emitEnd() {
    this.onend?.();
  }
}

let fetchMock: ReturnType<typeof vi.fn>;
let mediaRecorderSpy: ReturnType<typeof vi.fn>;
let getUserMediaSpy: ReturnType<typeof vi.fn>;

function setupSignedIn() {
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
}

function setupAskFetch(answer = 'Routine là thói quen hằng ngày [1]. "She walks to school."') {
  let count = 0;
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/assistant/conversations') {
      return Promise.resolve(
        json([
          {
            id: conversationId,
            title: 'Lịch sử cũ',
            updatedAt: '2026-11-09T09:00:00Z',
          },
        ]),
      );
    }
    if (path === `/api/assistant/conversations/${conversationId}`) {
      return Promise.resolve(
        json([
          {
            role: 'user',
            content: 'Câu hỏi cũ',
            createdAt: '2026-11-09T09:00:00Z',
            citations: [],
          },
          {
            role: 'assistant',
            content: 'Habit là thói quen cũ.',
            createdAt: '2026-11-09T09:00:01Z',
            citations: [],
          },
        ]),
      );
    }
    if (path === '/api/assistant/ask') {
      count += 1;
      return Promise.resolve(
        json({
          conversationId,
          answer: count === 1 ? answer : 'Câu trả lời thứ hai.',
          citations: [],
          questionsLeft: 20 - count,
        }),
      );
    }
    return Promise.resolve(json({}, 404));
  });
}

beforeEach(() => {
  resetTutorVoiceCache();
  FakeSpeechRecognition.instances = [];
  setupSignedIn();
  fetchMock = vi.fn();
  setupAskFetch();
  vi.stubGlobal('fetch', fetchMock);

  mediaRecorderSpy = vi.fn();
  getUserMediaSpy = vi.fn();
  vi.stubGlobal('MediaRecorder', mediaRecorderSpy);
  vi.stubGlobal('navigator', {
    ...navigator,
    mediaDevices: { getUserMedia: getUserMediaSpy },
  });
});

afterEach(() => {
  stopTutor();
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
});

describe('Tutor Tom voice features', () => {
  it('reads a message aloud when clicking Nghe and toggles stop cleanly', async () => {
    const { synth, utterances } = createMockSynth();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);

    render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }),
      'routine là gì?',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    await screen.findByText(/Routine là thói quen hằng ngày/);

    const listenBtn = screen.getByRole('button', { name: 'Nghe' });
    expect(listenBtn).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(listenBtn);
    expect(listenBtn).toHaveAttribute('aria-pressed', 'true');
    expect(listenBtn).toHaveTextContent('Dừng đọc');
    // "Routine" (English), the Vietnamese explanation, then the English example.
    expect(synth.speak).toHaveBeenCalledTimes(3);
    expect(utterances.map((u) => u.lang)).toEqual(['en-US', 'vi-VN', 'en-US']);

    // Clicking again stops playback and clears aria-pressed.
    await userEvent.click(listenBtn);
    expect(synth.cancel).toHaveBeenCalled();
    expect(listenBtn).toHaveAttribute('aria-pressed', 'false');
    expect(listenBtn).toHaveTextContent('Nghe');

    // Reading again and letting the last segment finish resets aria-pressed to false.
    await userEvent.click(listenBtn);
    expect(listenBtn).toHaveAttribute('aria-pressed', 'true');
    act(() => {
      utterances[3].onend?.();
      utterances[4].onend?.();
      utterances[5].onend?.();
    });
    expect(listenBtn).toHaveAttribute('aria-pressed', 'false');
    expect(mediaRecorderSpy).not.toHaveBeenCalled();
    expect(getUserMediaSpy).not.toHaveBeenCalled();
  });

  it('says Vietnamese cannot be read when neither the device nor the server has the voice', async () => {
    // A Windows machine with only the English voices installed.
    const { synth, utterances } = createMockSynth([
      { lang: 'en-US', name: 'Microsoft David' },
    ] as SpeechSynthesisVoice[]);
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);

    render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }),
      'routine là gì?',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    await screen.findByText(/Routine là thói quen hằng ngày/);
    await userEvent.click(screen.getByRole('button', { name: 'Nghe' }));

    // The server voice is off here (no /api/tts/status), so only the English parts are read, one after another.
    expect(await screen.findByText(/Chưa đọc được tiếng Việt/)).toBeInTheDocument();
    await waitFor(() => expect(utterances.map((u) => u.text)).toEqual(['Routine']));
    act(() => utterances[0].onend?.());
    await waitFor(() =>
      expect(utterances.map((u) => u.text)).toEqual(['Routine', '"She walks to school."']),
    );
  });

  it('auto-reads each new Tom answer when the header toggle is on and persists the choice', async () => {
    const { synth, utterances } = createMockSynth();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);

    const { unmount } = render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );

    const autoReadToggle = screen.getByRole('button', { name: 'Tự đọc câu trả lời' });
    expect(autoReadToggle).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(autoReadToggle);
    expect(autoReadToggle).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('englishup.tutorAutoRead')).toBe('1');

    // Opening a saved conversation must NOT auto-read old messages.
    await userEvent.click(await screen.findByRole('button', { name: 'Lịch sử cũ' }));
    await screen.findByText('Habit là thói quen cũ.');
    expect(synth.speak).not.toHaveBeenCalled();

    // Asking a new question auto-reads the newly arrived reply.
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }),
      'Giải thích lại',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    await screen.findByText(/Routine là thói quen hằng ngày/);
    await waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(3));
    expect(utterances[1].text).toBe('là thói quen hằng ngày.');

    // Sending a new question stops the current speech immediately.
    await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'Câu tiếp');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(synth.cancel).toHaveBeenCalled();

    // Unmounting stops any active reading and remembers autoRead in localStorage.
    unmount();
    render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Tự đọc câu trả lời' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('fills the input from SpeechRecognition without auto-sending, focuses Send, and handles widget close', async () => {
    const { synth } = createMockSynth();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechRecognition', FakeSpeechRecognition);

    render(
      <MemoryRouter>
        <ChatWidget />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Trợ giảng Tom' }));
    const box = screen.getByRole('textbox', { name: 'Câu hỏi của bạn' });
    await userEvent.type(box, 'Hỏi Tom:');

    const langBtn = screen.getByRole('button', { name: 'Ngôn ngữ giọng nói: VI' });
    await userEvent.click(langBtn);
    expect(screen.getByRole('button', { name: 'Ngôn ngữ giọng nói: EN' })).toBeInTheDocument();
    expect(localStorage.getItem('englishup.tutorVoiceLang')).toBe('en-US');

    const micBtn = screen.getByRole('button', { name: 'Hỏi bằng giọng nói' });
    expect(micBtn).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(micBtn);
    expect(micBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Đang nghe…');

    const sr = FakeSpeechRecognition.instances[0];
    expect(sr.lang).toBe('en-US');
    expect(sr.interimResults).toBe(true);
    expect(sr.started).toBe(true);

    // Interim transcript updates the input live.
    act(() => {
      sr.emitResult('what is', false);
    });
    expect(box).toHaveValue('Hỏi Tom: what is');

    // Final transcript stays appended in the input, does not auto-send, and focuses Send on end.
    act(() => {
      sr.emitResult('what is routine?', true);
      sr.emitEnd();
    });

    expect(box).toHaveValue('Hỏi Tom: what is routine?');
    expect(micBtn).toHaveAttribute('aria-pressed', 'false');
    expect(fetchMock).not.toHaveBeenCalledWith('/api/assistant/ask', expect.anything());

    const sendBtn = screen.getByRole('button', { name: 'Gửi' });
    await waitFor(() => expect(sendBtn).toHaveFocus());

    // Starting the mic while Tom is speaking stops speech playback; closing widget stops speech too.
    await userEvent.click(sendBtn);
    await screen.findByText(/Routine là thói quen hằng ngày/);
    await userEvent.click(screen.getByRole('button', { name: 'Nghe' }));
    expect(synth.speak).toHaveBeenCalled();

    await userEvent.click(micBtn);
    expect(synth.cancel).toHaveBeenCalled();
    await userEvent.click(micBtn);
    expect(FakeSpeechRecognition.instances[1].stopped).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Thu nhỏ' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mediaRecorderSpy).not.toHaveBeenCalled();
    expect(getUserMediaSpy).not.toHaveBeenCalled();
  });

  it('shows plain error messages for recognition failures and disables the mic when unsupported', async () => {
    // 1. Recognition errors
    vi.stubGlobal('SpeechRecognition', FakeSpeechRecognition);
    const { unmount } = render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );

    const micBtn = screen.getByRole('button', { name: 'Hỏi bằng giọng nói' });
    await userEvent.click(micBtn);
    act(() => {
      FakeSpeechRecognition.instances[0].emitError('not-allowed');
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Chưa có quyền dùng micro/);
    expect(micBtn).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(micBtn);
    act(() => {
      FakeSpeechRecognition.instances[1].emitError('no-speech');
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Không nghe thấy giọng nói/);

    await userEvent.click(micBtn);
    act(() => {
      FakeSpeechRecognition.instances[2].emitError('network');
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Lỗi mạng/);
    unmount();

    // 2. Unsupported SpeechRecognition & unsupported speechSynthesis
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    vi.stubGlobal('speechSynthesis', undefined);

    render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );

    const unsupportedMic = screen.getByRole('button', { name: 'Hỏi bằng giọng nói' });
    expect(unsupportedMic).toBeDisabled();
    expect(unsupportedMic).toHaveAttribute(
      'title',
      'Trình duyệt chưa hỗ trợ nhận giọng nói (hãy dùng Chrome hoặc Edge)',
    );

    // Unsupported speechSynthesis reports in status when Listen is clicked.
    await userEvent.type(screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }), 'hello');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    await screen.findByText(/Routine là thói quen hằng ngày/);
    await userEvent.click(screen.getByRole('button', { name: 'Nghe' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Trình duyệt chưa hỗ trợ đọc văn bản/);
    expect(mediaRecorderSpy).not.toHaveBeenCalled();
    expect(getUserMediaSpy).not.toHaveBeenCalled();
  });

  it('shows Tom voice radiogroup defaulting to Hải Đăng (nam), saves Quỳnh Anh on click, supports keyboard navigation, and stops active speech on change', async () => {
    const { synth } = createMockSynth();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);

    class FakeAudioContext {
      currentTime = 0;
      destination = {};
      resume = vi.fn(() => Promise.resolve());
      createBuffer(_channels: number, length: number, rate: number) {
        const data = new Float32Array(length);
        return { duration: length / rate, data, getChannelData: () => data };
      }
      createBufferSource() {
        return {
          buffer: null,
          connect: () => {},
          start: () => {},
          stop: () => {},
          onended: null,
        };
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);

    const streamVoices: string[] = [];
    let statusCalls = 0;
    fetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/tts/status') {
        statusCalls += 1;
        return Promise.resolve(
          json({
            vi: true,
            mixed: true,
            voices: ['Hải Đăng', 'Quỳnh Anh'],
            voiceOptions: [
              { id: 'Hải Đăng', vi: 'Hải Đăng (nam)', en: 'Hai Dang (male)' },
              { id: 'Quỳnh Anh', vi: 'Quỳnh Anh (nữ)', en: 'Quynh Anh (female)' },
            ],
          }),
        );
      }
      if (path === '/api/tts/stream') {
        const payload = JSON.parse(String(init?.body)) as { voice: string };
        streamVoices.push(payload.voice);
        const samples = new Uint8Array(12000 * 2);
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(samples);
            controller.close();
          },
        });
        return Promise.resolve(new Response(body, { headers: { 'X-Sample-Rate': '24000' } }));
      }
      if (path === '/api/assistant/conversations') return Promise.resolve(json([]));
      if (path === '/api/assistant/ask') {
        return Promise.resolve(
          json({
            conversationId,
            answer: 'Routine là thói quen hằng ngày.',
            citations: [],
            questionsLeft: 19,
          }),
        );
      }
      return Promise.resolve(json({}, 404));
    });

    const { unmount } = render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );

    const group = await screen.findByRole('radiogroup', { name: 'Giọng đọc của Tom' });
    const haiDang = within(group).getByRole('radio', { name: 'Hải Đăng (nam)' });
    const quynhAnh = within(group).getByRole('radio', { name: 'Quỳnh Anh (nữ)' });

    expect(haiDang).toHaveAttribute('aria-checked', 'true');
    expect(quynhAnh).toHaveAttribute('aria-checked', 'false');
    expect(haiDang).toHaveAttribute('tabindex', '0');
    expect(quynhAnh).toHaveAttribute('tabindex', '-1');

    // Arrow key moves focus and roving tabIndex without changing selection; Space selects.
    haiDang.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(quynhAnh).toHaveFocus();
    expect(quynhAnh).toHaveAttribute('tabindex', '0');
    expect(haiDang).toHaveAttribute('tabindex', '-1');
    expect(haiDang).toHaveAttribute('aria-checked', 'true');

    await userEvent.keyboard(' ');
    expect(quynhAnh).toHaveAttribute('aria-checked', 'true');
    expect(haiDang).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('englishup.tutorVoice')).toBe('Quỳnh Anh');
    // Re-rendering Assistant must not re-request /api/tts/status.
    await userEvent.click(screen.getByRole('button', { name: 'Tự đọc câu trả lời' }));
    expect(statusCalls).toBe(1);

    // Also verifies widget view reflects the saved choice, stops active reading on change, and sends the picked voice.
    unmount();
    localStorage.removeItem('englishup.tutorVoice');
    localStorage.removeItem('englishup.tutorAutoRead');
    resetTutorVoiceCache();

    render(
      <MemoryRouter>
        <ChatWidget />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Trợ giảng Tom' }));
    const widgetGroup = await screen.findByRole('radiogroup', { name: 'Giọng đọc của Tom' });
    const widgetHaiDang = within(widgetGroup).getByRole('radio', { name: 'Hải Đăng (nam)' });
    const widgetQuynhAnh = within(widgetGroup).getByRole('radio', { name: 'Quỳnh Anh (nữ)' });
    expect(widgetHaiDang).toHaveAttribute('aria-checked', 'true');

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Câu hỏi của bạn' }),
      'routine{Enter}',
    );
    await screen.findByText('Routine là thói quen hằng ngày.');

    const listenBtn = screen.getByRole('button', { name: 'Nghe' });
    await userEvent.click(listenBtn);
    expect(listenBtn).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(widgetQuynhAnh);
    expect(widgetQuynhAnh).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('englishup.tutorVoice')).toBe('Quỳnh Anh');
    expect(listenBtn).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(listenBtn);
    await waitFor(() => expect(streamVoices).toContain('Quỳnh Anh'));
  });

  it('shows Gemini voice options (Charon / Kore), defaults to Giọng nam, and saves Kore when picking Giọng nữ', async () => {
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/tts/status') {
        return Promise.resolve(
          json({
            vi: true,
            mixed: true,
            voices: ['Charon', 'Kore'],
            voiceOptions: [
              { id: 'Charon', vi: 'Giọng nam', en: 'Male voice' },
              { id: 'Kore', vi: 'Giọng nữ', en: 'Female voice' },
            ],
          }),
        );
      }
      if (path === '/api/assistant/conversations') return Promise.resolve(json([]));
      return Promise.resolve(json({}, 404));
    });

    const { unmount } = render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );

    const group = await screen.findByRole('radiogroup', { name: 'Giọng đọc của Tom' });
    const male = within(group).getByRole('radio', { name: 'Giọng nam' });
    const female = within(group).getByRole('radio', { name: 'Giọng nữ' });
    expect(male).toHaveAttribute('aria-checked', 'true');
    expect(female).toHaveAttribute('aria-checked', 'false');

    await userEvent.click(female);
    expect(female).toHaveAttribute('aria-checked', 'true');
    expect(male).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('englishup.tutorVoice')).toBe('Kore');

    // A saved voice from another provider that is not offered here falls back to the first option.
    unmount();
    resetTutorVoiceCache();
    localStorage.setItem('englishup.tutorVoice', 'Quỳnh Anh');

    render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );
    const nextGroup = await screen.findByRole('radiogroup', { name: 'Giọng đọc của Tom' });
    expect(within(nextGroup).getByRole('radio', { name: 'Giọng nam' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(within(nextGroup).getByRole('radio', { name: 'Giọng nữ' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('hides the voice picker when mixed is false or fewer than 2 voices are offered', async () => {
    let statusResponse = json({ vi: true, mixed: false, voices: [] });
    let statusPromise!: Promise<Response>;
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/tts/status') {
        statusPromise = Promise.resolve(statusResponse);
        return statusPromise;
      }
      if (path === '/api/assistant/conversations') return Promise.resolve(json([]));
      return Promise.resolve(json({}, 404));
    });

    const { unmount } = render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );
    await waitFor(() => expect(statusPromise).toBeDefined());
    await act(async () => {
      await statusPromise;
    });
    expect(screen.getByRole('button', { name: 'Tự đọc câu trả lời' })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Giọng đọc của Tom' })).not.toBeInTheDocument();

    unmount();
    resetTutorVoiceCache();
    statusResponse = json({
      vi: true,
      mixed: true,
      voices: ['Hải Đăng'],
      voiceOptions: [{ id: 'Hải Đăng', vi: 'Hải Đăng (nam)', en: 'Hai Dang (male)' }],
    });

    render(
      <MemoryRouter>
        <Assistant />
      </MemoryRouter>,
    );
    await act(async () => {
      await statusPromise;
    });
    expect(screen.queryByRole('radiogroup', { name: 'Giọng đọc của Tom' })).not.toBeInTheDocument();
  });

  it('resumes a suspended AudioContext before scheduling streamed PCM and falls back on 503', async () => {
    const events: string[] = [];
    class SuspendedAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 0;
      destination = {};
      resume = vi.fn(async () => {
        this.state = 'running';
        events.push('resumed');
      });
      createBuffer(_channels: number, length: number, rate: number) {
        const data = new Float32Array(length);
        return { duration: length / rate, data, getChannelData: () => data };
      }
      createBufferSource() {
        const src = {
          buffer: null,
          connect: () => {},
          start: () => {
            events.push('started');
            queueMicrotask(() => src.onended?.());
          },
          stop: () => {},
          onended: null as (() => void) | null,
        };
        return src;
      }
    }
    vi.stubGlobal('AudioContext', SuspendedAudioContext);
    const { synth } = createMockSynth();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', synth);

    let failStream = false;
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/tts/status') {
        return Promise.resolve(
          json({ vi: true, mixed: true, english: true, voices: ['Charon', 'Kore'] }),
        );
      }
      if (path === '/api/tts/stream') {
        if (failStream) return Promise.resolve(json({ detail: 'busy' }, 503));
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array(15000 * 2));
            controller.close();
          },
        });
        return Promise.resolve(new Response(body, { headers: { 'X-Sample-Rate': '24000' } }));
      }
      return Promise.resolve(json({}, 404));
    });

    await new Promise<void>((resolve) => {
      speakTutor('Routine là thói quen.', { onEnd: resolve });
    });
    expect(events[0]).toBe('resumed');
    expect(events).toContain('started');

    failStream = true;
    const notices: string[] = [];
    speakTutor('Routine là thói quen.', { onNotice: (n) => notices.push(n) });
    await waitFor(() => expect(notices).toContain('voice-fallback'));
    await waitFor(() => expect(synth.speak).toHaveBeenCalled());
  });
});
