import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  appendTranscript,
  extractTranscript,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  readAutoRead,
  readTutorVoice,
  readVoiceLang,
  resetTutorVoiceCache,
  saveAutoRead,
  saveTutorVoice,
  saveVoiceLang,
  serverChunks,
  serverVoiceStatus,
  speakableText,
  speakTutor,
  stopTutor,
  voiceSegments,
} from './tutorVoice';
import { useAuth } from './auth';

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

function createFakeSynth(initialVoices: SpeechSynthesisVoice[] = []) {
  let voices = initialVoices;
  const listeners = new Map<string, Set<() => void>>();
  const queued: FakeUtterance[] = [];

  const synth = {
    getVoices: vi.fn(() => voices),
    speak: vi.fn((utterance: FakeUtterance) => {
      queued.push(utterance);
    }),
    cancel: vi.fn(),
    addEventListener: vi.fn((type: string, cb: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: () => void) => {
      listeners.get(type)?.delete(cb);
    }),
  };

  return {
    synth,
    queued,
    setVoices(next: SpeechSynthesisVoice[]) {
      voices = next;
      for (const cb of listeners.get('voiceschanged') ?? []) cb();
    },
  };
}

describe('speakableText', () => {
  it('strips markdown, code fences, link URLs while keeping link text, citations, emoji, and extra whitespace', () => {
    const input = [
      '# Tiêu đề bài học [1]',
      '',
      'Từ **routine** và _habit_ có nghĩa tương tự [1][2].',
      'Xem thêm tại [từ vựng hằng ngày](https://englishup.test/vocabulary "Vocab") 🎉✨!',
      '',
      '```ts',
      'const secret = "do not read code";',
      '```',
      '',
      '- Ví dụ: `She walks to school.`   😊',
      '> Ghi chú thêm tại https://englishup.test/note',
    ].join('\n');

    expect(speakableText(input)).toBe(
      [
        'Tiêu đề bài học',
        'Từ routine và habit có nghĩa tương tự.',
        'Xem thêm tại từ vựng hằng ngày!',
        'Ví dụ: She walks to school.',
        'Ghi chú thêm tại',
      ].join('\n'),
    );
  });

  it('preserves snake_case words, numbers, and clean punctuation spacing after citations', () => {
    expect(speakableText('Dùng `my_word` với 100% tập trung [1].   ')).toBe(
      'Dùng my_word với 100% tập trung.',
    );
    expect(speakableText('Routine là thói quen hằng ngày [1][2].')).toBe(
      'Routine là thói quen hằng ngày.',
    );
  });
});

describe('voiceSegments', () => {
  it('splits mixed Vietnamese and English sentences, quoted examples, and lines of English, merging neighbours', () => {
    const text = [
      'Routine là thói quen hằng ngày.',
      'Ví dụ: "She walks to school every day." Đây là thì hiện tại đơn.',
      'In English, we use the simple present.',
      'It describes a daily habit.',
    ].join('\n');

    expect(voiceSegments(text)).toEqual([
      { lang: 'en', text: 'Routine' },
      { lang: 'vi', text: 'là thói quen hằng ngày. Ví dụ:' },
      { lang: 'en', text: '"She walks to school every day."' },
      { lang: 'vi', text: 'Đây là thì hiện tại đơn.' },
      {
        lang: 'en',
        text: 'In English, we use the simple present. It describes a daily habit.',
      },
    ]);
  });

  it('keeps Vietnamese quotes as vi and merges them cleanly with surrounding Vietnamese', () => {
    const text = 'Bạn hãy nói "Chào buổi sáng!" rồi đọc tiếp "Good morning!".';
    expect(voiceSegments(text)).toEqual([
      { lang: 'vi', text: 'Bạn hãy nói "Chào buổi sáng!" rồi đọc tiếp' },
      { lang: 'en', text: '"Good morning!".' },
    ]);
  });

  it('keeps English abbreviations like a.m. or Dr. Smith whole', () => {
    const text = 'Tôi dậy lúc 6 a.m. mỗi ngày. Dr. Smith is a teacher.';
    expect(voiceSegments(text)).toEqual([
      { lang: 'vi', text: 'Tôi dậy lúc 6' },
      { lang: 'en', text: 'a.m.' },
      { lang: 'vi', text: 'mỗi ngày.' },
      { lang: 'en', text: 'Dr. Smith is a teacher.' },
    ]);
  });

  it('gives English words inside a Vietnamese sentence the English voice', () => {
    expect(voiceSegments('Từ routine hay habit đều chỉ thói quen trong tiếng Anh.')).toEqual([
      { lang: 'vi', text: 'Từ' },
      { lang: 'en', text: 'routine' },
      { lang: 'vi', text: 'hay' },
      { lang: 'en', text: 'habit' },
      { lang: 'vi', text: 'đều chỉ thói quen trong tiếng Anh.' },
    ]);
    // Plain Vietnamese syllables at the edge of the phrase stay Vietnamese; a leading "an" stays English.
    expect(voiceSegments('Hãy dùng make a decision khi chọn an option an toàn.')).toEqual([
      { lang: 'vi', text: 'Hãy dùng' },
      { lang: 'en', text: 'make a decision' },
      { lang: 'vi', text: 'khi chọn' },
      { lang: 'en', text: 'an option' },
      { lang: 'vi', text: 'an toàn.' },
    ]);
    // Acronyms and levels are read the English way; unaccented Vietnamese alone stays Vietnamese.
    expect(voiceSegments('Trình độ B1 trong VSTEP: nghe và xem nhanh.')).toEqual([
      { lang: 'vi', text: 'Trình độ' },
      { lang: 'en', text: 'B1' },
      { lang: 'vi', text: 'trong' },
      { lang: 'en', text: 'VSTEP:' },
      { lang: 'vi', text: 'nghe và xem nhanh.' },
    ]);
  });

  it('returns an empty array for empty or punctuation-only input', () => {
    expect(voiceSegments('')).toEqual([]);
    expect(voiceSegments('   ...  ')).toEqual([]);
  });
});

describe('speakTutor and stopTutor', () => {
  beforeEach(() => {
    resetTutorVoiceCache();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  });

  afterEach(() => {
    stopTutor();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('reports unsupported when speechSynthesis is missing', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    expect(isSpeechSynthesisSupported()).toBe(false);
    const handle = speakTutor('Xin chào.');
    expect(handle.supported).toBe(false);
    expect(() => handle.stop()).not.toThrow();
  });

  it('queues segments with matching vi-VN and en-US/en-GB voices, calls onEnd on the last segment, and cancels on stop', () => {
    const viVoice = { lang: 'vi-VN', name: 'Vietnamese' } as SpeechSynthesisVoice;
    const enVoice = { lang: 'en-US', name: 'English' } as SpeechSynthesisVoice;
    const { synth, queued } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);

    const onEnd = vi.fn();
    const handle = speakTutor('Routine là thói quen [1]. "She walks to school."', { onEnd });

    expect(handle.supported).toBe(true);
    expect(synth.speak).toHaveBeenCalledTimes(3);
    expect(queued.map((u) => [u.text, u.lang, u.voice])).toEqual([
      ['Routine', 'en-US', enVoice],
      ['là thói quen.', 'vi-VN', viVoice],
      ['"She walks to school."', 'en-US', enVoice],
    ]);
    expect(queued[0].rate).toBe(1);

    queued[0].onend?.();
    queued[1].onend?.();
    expect(onEnd).not.toHaveBeenCalled();

    queued[2].onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);

    // Stopping mid-speech cancels synthesis and prevents late onend from firing onEnd.
    const onEnd2 = vi.fn();
    const handle2 = speakTutor('Xin chào. Hello.', { onEnd: onEnd2 });
    const third = queued[3];
    const fourth = queued[4];
    handle2.stop();
    expect(synth.cancel).toHaveBeenCalled();
    third.onend?.();
    fourth.onend?.();
    expect(onEnd2).not.toHaveBeenCalled();
  });

  describe('without a Vietnamese voice on the device', () => {
    const david = { lang: 'en-US', name: 'Microsoft David' } as SpeechSynthesisVoice;
    const answer = 'Routine là thói quen. "She walks to school."';

    class FakeAudio {
      static played: FakeAudio[] = [];
      playbackRate = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      pause = vi.fn();
      constructor(readonly src: string) {}
      play = vi.fn(() => {
        FakeAudio.played.push(this);
        return Promise.resolve();
      });
    }

    // The server: its voice is on or off, and each clip succeeds unless its text is in `failing`.
    function serve(voiceOn: boolean, failing: string[] = []) {
      const calls: { text: string; auth: string | null }[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          if (String(input) === '/api/tts/status') return Response.json({ vi: voiceOn });
          const { text } = JSON.parse(String(init?.body)) as { text: string };
          calls.push({ text, auth: new Headers(init?.headers).get('Authorization') });
          return failing.includes(text)
            ? new Response(null, { status: 503 })
            : new Response(new Blob([text], { type: 'audio/wav' }));
        }),
      );
      return calls;
    }

    beforeEach(() => {
      FakeAudio.played = [];
      vi.stubGlobal('Audio', FakeAudio);
      URL.createObjectURL = vi.fn(() => `blob:clip-${FakeAudio.played.length}`);
      URL.revokeObjectURL = vi.fn();
      localStorage.setItem(
        'englishup.session',
        JSON.stringify({
          email: 'learner@example.test',
          accessToken: 'access-1',
          refreshToken: 'refresh-1',
          expiresAt: Date.now() + 3_600_000,
        }),
      );
    });

    it('reads the Vietnamese parts with the server voice, in turn with the English voice', async () => {
      const { synth, queued } = createFakeSynth([david]);
      vi.stubGlobal('speechSynthesis', synth);
      const calls = serve(true);
      const onEnd = vi.fn();
      const onNotice = vi.fn();

      speakTutor(answer, { onEnd, onNotice });

      // One part at a time: "Routine" in English first.
      await vi.waitFor(() => expect(queued).toHaveLength(1));
      expect([queued[0].text, queued[0].voice]).toEqual(['Routine', david]);
      expect(calls).toEqual([{ text: 'là thói quen.', auth: 'Bearer access-1' }]);
      queued[0].onend?.();

      await vi.waitFor(() => expect(FakeAudio.played).toHaveLength(1));
      expect(queued).toHaveLength(1);
      FakeAudio.played[0].onended?.();
      expect(URL.revokeObjectURL).toHaveBeenCalled();

      await vi.waitFor(() => expect(queued).toHaveLength(2));
      expect(queued[1].text).toBe('"She walks to school."');
      queued[1].onend?.();
      await vi.waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
      expect(onNotice).not.toHaveBeenCalled();
    });

    it('stops the server audio and the requests when the learner stops', async () => {
      const { synth, queued } = createFakeSynth([david]);
      vi.stubGlobal('speechSynthesis', synth);
      serve(true);
      const onEnd = vi.fn();
      const handle = speakTutor(answer, { onEnd });
      await vi.waitFor(() => expect(queued).toHaveLength(1));
      queued[0].onend?.();
      await vi.waitFor(() => expect(FakeAudio.played).toHaveLength(1));

      handle.stop();
      expect(FakeAudio.played[0].pause).toHaveBeenCalled();
      expect(synth.cancel).toHaveBeenCalled();
      FakeAudio.played[0].onended?.();
      await Promise.resolve();
      expect(queued).toHaveLength(1);
      expect(onEnd).not.toHaveBeenCalled();
    });

    it('skips a Vietnamese part the busy server could not read and says so', async () => {
      const { synth, queued } = createFakeSynth([david]);
      vi.stubGlobal('speechSynthesis', synth);
      serve(true, ['là thói quen.']);
      const onEnd = vi.fn();
      const onNotice = vi.fn();
      speakTutor(answer, { onEnd, onNotice });

      await vi.waitFor(() => expect(queued).toHaveLength(1));
      queued[0].onend?.();
      await vi.waitFor(() => expect(queued).toHaveLength(2));
      queued[1].onend?.();
      await vi.waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
      expect(FakeAudio.played).toHaveLength(0);
      expect(onNotice).toHaveBeenCalledWith('server-voice-failed');
    });

    it('skips the Vietnamese parts instead of spelling them with an English voice when the server voice is off', async () => {
      const { synth, queued } = createFakeSynth([david]);
      vi.stubGlobal('speechSynthesis', synth);
      const calls = serve(false);
      const onNotice = vi.fn();
      const onEnd = vi.fn();
      speakTutor(answer, { onNotice, onEnd });

      await vi.waitFor(() => expect(queued).toHaveLength(1));
      expect(onNotice).toHaveBeenCalledWith('no-vi-voice');
      queued[0].onend?.();
      await vi.waitFor(() => expect(queued).toHaveLength(2));
      queued[1].onend?.();
      await vi.waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
      expect(queued.map((u) => u.text)).toEqual(['Routine', '"She walks to school."']);
      expect(calls).toEqual([]);
    });
  });

  it('falls back to utterance.lang when voices are empty and updates unstarted utterances on voiceschanged', () => {
    const { synth, queued, setVoices } = createFakeSynth([]);
    vi.stubGlobal('speechSynthesis', synth);

    speakTutor('Xin chào. Hello world.');
    expect(queued[0].voice).toBeNull();
    expect(queued[0].lang).toBe('vi-VN');
    expect(queued[1].voice).toBeNull();
    expect(queued[1].lang).toBe('en-US');

    queued[0].onstart?.();
    const viVoice = { lang: 'vi-VN', name: 'Vietnamese' } as SpeechSynthesisVoice;
    const enVoice = { lang: 'en-GB', name: 'British' } as SpeechSynthesisVoice;
    setVoices([viVoice, enVoice]);

    // First utterance already started, second was still queued and receives the late-loaded voice.
    expect(queued[0].voice).toBeNull();
    expect(queued[1].voice).toBe(enVoice);
    expect(queued[1].lang).toBe('en-GB');
  });
});

describe('one server voice for the whole answer', () => {
  const viVoice = { lang: 'vi-VN', name: 'Vietnamese' } as SpeechSynthesisVoice;
  const enVoice = { lang: 'en-US', name: 'English' } as SpeechSynthesisVoice;
  const answer = 'Từ **routine** là thói quen. Ví dụ: "She follows a morning routine."';

  interface FakeSource {
    buffer: { duration: number; data: Float32Array } | null;
    at: number | null;
    stopped: boolean;
    onended: (() => void) | null;
  }
  let sources: FakeSource[];

  // The clock the page's audio runs on; tests move it to let queued audio play out.
  const audioCtx = { currentTime: 0 };
  class FakeAudioContext {
    get currentTime() {
      return audioCtx.currentTime;
    }
    destination = {};
    resume = vi.fn(() => Promise.resolve());
    createBuffer(_channels: number, length: number, rate: number) {
      const data = new Float32Array(length);
      return { duration: length / rate, data, getChannelData: () => data };
    }
    createBufferSource() {
      const source: FakeSource & {
        connect: () => void;
        start: (at: number) => void;
        stop: () => void;
      } = {
        buffer: null,
        at: null,
        stopped: false,
        onended: null,
        connect: () => {},
        start: (at: number) => {
          source.at = at;
        },
        stop: () => {
          source.stopped = true;
        },
      };
      sources.push(source);
      return source;
    }
  }

  // 16-bit little-endian PCM split into network chunks, one of them cut through the middle of a sample.
  function pcm(samples: number[], cuts: number[]): Uint8Array[] {
    const bytes = new Uint8Array(samples.length * 2);
    const view = new DataView(bytes.buffer);
    samples.forEach((sample, i) => view.setInt16(i * 2, sample, true));
    const pieces: Uint8Array[] = [];
    let from = 0;
    for (const cut of [...cuts, bytes.length]) {
      pieces.push(bytes.slice(from, cut));
      from = cut;
    }
    return pieces;
  }

  function serve(stream: 'ok' | 'down' | 'pending', pieces: Uint8Array[] = []) {
    const calls: { path: string; body?: unknown; signal?: AbortSignal | null }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = String(input);
        calls.push({
          path,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
          signal: init?.signal,
        });
        if (path === '/api/tts/status')
          return Response.json({ vi: true, mixed: true, voices: ['Hải Đăng', 'Quỳnh Anh'] });
        if (stream === 'down') return new Response(null, { status: 503 });
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            for (const piece of pieces) controller.enqueue(piece);
            if (stream === 'ok') controller.close();
          },
        });
        return new Response(body, { headers: { 'X-Sample-Rate': '24000' } });
      }),
    );
    return calls;
  }

  beforeEach(() => {
    resetTutorVoiceCache();
    sources = [];
    audioCtx.currentTime = 0;
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('AudioContext', FakeAudioContext);
    localStorage.setItem(
      'englishup.session',
      JSON.stringify({
        email: 'learner@example.test',
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        expiresAt: Date.now() + 3_600_000,
      }),
    );
    useAuth.setState({ email: 'learner@example.test' });
  });

  afterEach(() => {
    stopTutor();
    useAuth.setState({ email: null });
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('sends the whole answer, English included, with the chosen voice and plays the pieces back to back', async () => {
    const { synth } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    saveTutorVoice('Quỳnh Anh');
    // 1 s of audio: 15,000 samples, then 9,000, cut mid-sample at byte 7,201.
    const samples = Array.from({ length: 24000 }, (_, i) =>
      i === 0 ? 16384 : i === 3600 ? -32768 : 0,
    );
    const calls = serve('ok', pcm(samples, [7201, 30000]));
    const onEnd = vi.fn();

    speakTutor(answer, { onEnd });

    await vi.waitFor(() => expect(sources.length).toBeGreaterThanOrEqual(2));
    await vi.waitFor(() =>
      expect(sources.reduce((sum, s) => sum + (s.buffer?.data.length ?? 0), 0)).toBe(24000),
    );
    const stream = calls.find((call) => call.path === '/api/tts/stream');
    expect(stream?.body).toEqual({
      text: 'Từ routine là thói quen. Ví dụ: "She follows a morning routine."',
      voice: 'Quỳnh Anh',
    });
    expect(synth.speak).not.toHaveBeenCalled();
    // Each piece starts exactly where the previous one ends: no gap between languages or pieces.
    for (let i = 1; i < sources.length; i++) {
      expect(sources[i].at).toBeCloseTo(sources[i - 1].at! + sources[i - 1].buffer!.duration, 9);
    }
    // The odd byte is carried over, so samples decode exactly.
    const all = Float32Array.from(sources.flatMap((s) => Array.from(s.buffer!.data)));
    expect(all[0]).toBe(0.5);
    expect(all[3600]).toBe(-1);
    expect(all[3601]).toBe(0);

    expect(onEnd).not.toHaveBeenCalled();
    for (const source of sources) source.onended?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('falls back to the server first voice when nothing is saved or the saved voice is not offered', async () => {
    const { synth } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    saveTutorVoice('Quỳnh Anh');
    const calls: { path: string; body?: unknown }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = String(input);
        calls.push({
          path,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
        if (path === '/api/tts/status') {
          return Response.json({
            vi: true,
            mixed: true,
            voices: ['Charon', 'Kore'],
            voiceOptions: [
              { id: 'Charon', vi: 'Giọng nam', en: 'Male voice' },
              { id: 'Kore', vi: 'Giọng nữ', en: 'Female voice' },
            ],
          });
        }
        return new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              for (const piece of pcm(new Array(24000).fill(0), [])) controller.enqueue(piece);
              controller.close();
            },
          }),
          { headers: { 'X-Sample-Rate': '24000' } },
        );
      }),
    );

    const onEnd = vi.fn();
    speakTutor(answer, { onEnd });
    await vi.waitFor(() => expect(sources.length).toBeGreaterThanOrEqual(1));
    const stream = calls.find((call) => call.path === '/api/tts/stream');
    expect(stream?.body).toEqual({
      text: 'Từ routine là thói quen. Ví dụ: "She follows a morning routine."',
      voice: 'Charon',
    });
    for (const source of sources) source.onended?.();
  });

  it('stops the stream and the scheduled audio when the learner stops', async () => {
    const { synth } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    const calls = serve('pending', pcm(new Array(16000).fill(0), []));
    const onEnd = vi.fn();
    const handle = speakTutor(answer, { onEnd });
    await vi.waitFor(() => expect(sources).toHaveLength(1));

    handle.stop();
    expect(sources[0].stopped).toBe(true);
    expect(calls.find((call) => call.path === '/api/tts/stream')?.signal?.aborted).toBe(true);
    sources[0].onended?.();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('reads with the browser voices when the server voice cannot start', async () => {
    const { synth, queued } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    serve('down');
    const onEnd = vi.fn();
    const onNotice = vi.fn();
    speakTutor(answer, { onEnd, onNotice });

    await vi.waitFor(() => expect(queued.length).toBeGreaterThan(0));
    expect(sources).toHaveLength(0);
    // The learner is told the backup voice reads this time, instead of hearing two voices without a word.
    expect(onNotice).toHaveBeenCalledWith('voice-fallback');
    expect(queued.map((u) => u.lang)).toEqual(['vi-VN', 'en-US', 'vi-VN', 'en-US']);
  });

  it('reads at once with the browser voices once the server said it has no such voice', async () => {
    const { synth, queued } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ vi: false, mixed: false, voices: [] })),
    );
    speakTutor('Xin chào. Hello.');
    await vi.waitFor(() => expect(queued).toHaveLength(2));
    queued.length = 0;

    speakTutor('Xin chào. Hello.');
    expect(queued).toHaveLength(2);
  });

  it('asks again after a while, so a voice that was still loading reads the next answer', async () => {
    const { synth, queued } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    let loaded = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input) === '/api/tts/status')
          return Response.json(
            loaded
              ? { vi: true, mixed: true, voices: ['Hải Đăng'] }
              : { vi: true, mixed: false, voices: [] },
          );
        return new Response(new ReadableStream({ start: (c) => c.close() }), {
          headers: { 'X-Sample-Rate': '24000' },
        });
      }),
    );
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    speakTutor('Xin chào. Hello.');
    await vi.waitFor(() => expect(queued).toHaveLength(2));

    // Twenty seconds later the voice has loaded: the next reading asks again and streams.
    loaded = true;
    now.mockReturnValue(1_020_000);
    const onEnd = vi.fn();
    speakTutor('Xin chào. Hello.', { onEnd });
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(queued).toHaveLength(2);
    expect(vi.mocked(fetch).mock.calls.map(([path]) => String(path))).toContain('/api/tts/stream');
    now.mockRestore();
  });

  // A stream the test feeds piece by piece, like a voice that is slower than speech.
  function controlled() {
    let feed!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        feed = controller;
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input) === '/api/tts/status'
          ? Response.json({ vi: true, mixed: true, voices: ['Hải Đăng'] })
          : new Response(body, { headers: { 'X-Sample-Rate': '24000' } }),
      ),
    );
    const seconds = (s: number) => new Uint8Array(Math.round(s * 24000) * 2);
    return { send: (s: number) => feed.enqueue(seconds(s)), close: () => feed.close() };
  }

  it('says the voice is getting ready until the first sound', async () => {
    const { synth } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    const stream = controlled();
    const onPreparing = vi.fn();
    speakTutor(answer, { onPreparing });
    expect(onPreparing).toHaveBeenLastCalledWith(true);

    stream.send(0.4);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onPreparing).toHaveBeenCalledTimes(1);
    stream.send(0.4);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    expect(onPreparing).toHaveBeenLastCalledWith(false);
  });

  it('waits for more audio after running dry, instead of stuttering', async () => {
    const { synth } = createFakeSynth([viVoice, enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    const stream = controlled();
    speakTutor(answer);
    stream.send(0.7);
    await vi.waitFor(() => expect(sources).toHaveLength(1));

    // The first 0.7 s has played out and nothing is queued: 0.2 s more is not enough to go on…
    audioCtx.currentTime = 5;
    stream.send(0.2);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sources).toHaveLength(1);
    // …until twice the starting amount (1.2 s) has gathered.
    stream.send(1.05);
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(sources[1].buffer!.duration).toBeCloseTo(1.25, 5);
    // While audio is queued, small pieces follow at once.
    stream.send(0.15);
    await vi.waitFor(() => expect(sources).toHaveLength(3));
  });

  it('reads with the backup voices when the server voice stays silent too long', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const { synth, queued } = createFakeSynth([viVoice, enVoice]);
      vi.stubGlobal('speechSynthesis', synth);
      controlled();
      const onNotice = vi.fn();
      const onPreparing = vi.fn();
      speakTutor(answer, { onNotice, onPreparing });
      await vi.advanceTimersByTimeAsync(25_000);
      await vi.waitFor(() => expect(queued.length).toBeGreaterThan(0));
      expect(onNotice).toHaveBeenCalledWith('voice-fallback');
      expect(onPreparing).toHaveBeenLastCalledWith(false);
      expect(sources).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips /api/tts fallback requests when status reports piper false on a Gemini-only server', async () => {
    const { synth, queued } = createFakeSynth([enVoice]);
    vi.stubGlobal('speechSynthesis', synth);
    const paths: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input);
        paths.push(path);
        if (path === '/api/tts/status') {
          return Response.json({
            vi: true,
            piper: false,
            mixed: true,
            english: true,
            voices: ['Charon', 'Kore'],
          });
        }
        if (path === '/api/tts/stream') return new Response(null, { status: 503 });
        return new Response(null, { status: 404 });
      }),
    );

    const notices: string[] = [];
    const onEnd = vi.fn();
    speakTutor(answer, { onNotice: (n) => notices.push(n), onEnd });
    await vi.waitFor(() => expect(queued).toHaveLength(1));
    queued[0].onend?.();
    await vi.waitFor(() => expect(queued).toHaveLength(2));
    queued[1].onend?.();
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(paths).not.toContain('/api/tts');
    expect(notices).toEqual(['voice-fallback']);
  });
});

describe('serverChunks', () => {
  it('keeps short text whole and packs long text into sentence pieces the server accepts', () => {
    expect(serverChunks('Xin chào. Bạn khoẻ không?')).toEqual(['Xin chào. Bạn khoẻ không?']);
    const sentence = `${'Đây là một câu khá dài '.repeat(10).trim()}.`;
    const chunks = serverChunks(Array(6).fill(sentence).join(' '));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 600 && chunk.endsWith('.'))).toBe(true);
    expect(chunks.join(' ')).toBe(Array(6).fill(sentence).join(' '));
    expect(serverChunks('a'.repeat(700)).every((chunk) => chunk.length <= 600)).toBe(true);
  });
});

describe('preferences and recognition helpers', () => {
  afterEach(() => {
    resetTutorVoiceCache();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('parses voiceOptions keeping valid string triples and falls back to voices when missing', async () => {
    resetTutorVoiceCache();
    const fetchSpy = vi.fn(async () =>
      Response.json({
        vi: true,
        mixed: true,
        english: true,
        voices: ['Charon', 'Kore', 42],
        voiceOptions: [
          { id: 'Charon', vi: 'Giọng nam', en: 'Male voice', extra: 1 },
          { id: 'Kore', vi: 'Giọng nữ', en: 'Female voice' },
          { id: 'Broken', vi: 123, en: 'Broken' },
          { id: 'MissingEn', vi: 'Thiếu' },
          null,
          'Kore',
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const status = await serverVoiceStatus();
    expect(status).toEqual({
      vi: true,
      mixed: true,
      // Gemini's voices are native English: the speaking test's examiner reads with them.
      english: true,
      voices: ['Charon', 'Kore'],
      options: [
        { id: 'Charon', vi: 'Giọng nam', en: 'Male voice' },
        { id: 'Kore', vi: 'Giọng nữ', en: 'Female voice' },
      ],
    });
    // Cached: a second call reuses the promise without issuing another fetch.
    expect(await serverVoiceStatus()).toEqual(status);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resetTutorVoiceCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          vi: true,
          mixed: true,
          voices: ['Hải Đăng', 'Quỳnh Anh'],
        }),
      ),
    );
    expect(await serverVoiceStatus()).toEqual({
      vi: true,
      mixed: true,
      english: false,
      voices: ['Hải Đăng', 'Quỳnh Anh'],
      options: [
        { id: 'Hải Đăng', vi: 'Hải Đăng', en: 'Hải Đăng' },
        { id: 'Quỳnh Anh', vi: 'Quỳnh Anh', en: 'Quỳnh Anh' },
      ],
    });
  });

  it('reads and saves tutorVoice without restricting to a hard-coded list', () => {
    expect(readTutorVoice()).toBeNull();
    saveTutorVoice('Kore');
    expect(readTutorVoice()).toBe('Kore');
    saveTutorVoice('Quỳnh Anh');
    expect(readTutorVoice()).toBe('Quỳnh Anh');

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readTutorVoice()).toBeNull();
  });

  it('reads and saves autoRead and voiceLang safely even if localStorage throws', () => {
    expect(readAutoRead()).toBe(false);
    saveAutoRead(true);
    expect(readAutoRead()).toBe(true);

    expect(readVoiceLang()).toBe('vi-VN');
    saveVoiceLang('en-US');
    expect(readVoiceLang()).toBe('en-US');

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readAutoRead()).toBe(false);
    expect(readVoiceLang()).toBe('vi-VN');
    expect(() => saveAutoRead(true)).not.toThrow();
    expect(() => saveVoiceLang('en-US')).not.toThrow();
  });

  it('detects SpeechRecognition and appends/extracts transcripts cleanly', () => {
    expect(isSpeechRecognitionSupported()).toBe(false);
    vi.stubGlobal('webkitSpeechRecognition', function FakeSR() {});
    expect(isSpeechRecognitionSupported()).toBe(true);

    expect(appendTranscript('', 'hello')).toBe('hello');
    expect(appendTranscript('Hỏi Tom:', 'routine là gì')).toBe('Hỏi Tom: routine là gì');
    expect(appendTranscript('Hỏi Tom: ', 'routine là gì')).toBe('Hỏi Tom: routine là gì');

    expect(
      extractTranscript({
        length: 2,
        0: { isFinal: true, 0: { transcript: 'routine' } },
        1: { isFinal: false, 0: { transcript: ' là gì' } },
      }),
    ).toEqual({ text: 'routine là gì', isFinal: false });
  });
});
