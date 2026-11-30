import { examinerVoices, speakExaminer } from './examinerVoice';
import * as tutorVoice from './tutorVoice';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  tutorVoice.resetTutorVoiceCache();
});

const status = (english: boolean, mixed = true): tutorVoice.ServerVoiceStatus => ({
  vi: true,
  mixed,
  english,
  voices: ['Charon', 'Kore'],
  options: [
    { id: 'Charon', vi: 'Giọng nam', en: 'Male voice' },
    { id: 'Kore', vi: 'Giọng nữ', en: 'Female voice' },
  ],
});

test('only a native English server voice reads the examiner; VieNeu leaves it to the browser', async () => {
  vi.spyOn(tutorVoice, 'serverVoiceStatus').mockResolvedValueOnce(status(true));
  expect(await examinerVoices()).toEqual({ server: true, options: status(true).options });
  vi.spyOn(tutorVoice, 'serverVoiceStatus').mockResolvedValueOnce(status(false));
  expect(await examinerVoices()).toEqual({ server: false, options: [] });
});

test('the server voice reads with the chosen examiner voice and the test goes on when it ends', () => {
  const speak = vi.spyOn(tutorVoice, 'speakTutor').mockImplementation((_text, opts) => {
    opts?.onPreparing?.(false);
    opts?.onEnd?.();
    return { supported: true, stop: () => {} };
  });
  const onStart = vi.fn();
  const onEnd = vi.fn();
  speakExaminer('Where is your hometown?', {
    server: true,
    voice: 'Kore',
    accent: 'en-GB',
    onStart,
    onEnd,
  });
  expect(speak).toHaveBeenCalledWith(
    'Where is your hometown?',
    expect.objectContaining({ voice: 'Kore' }),
  );
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(onEnd).toHaveBeenCalledTimes(1);
});

test('the browser voice reads in the learner’s accent and a lost end event cannot stall the test', () => {
  vi.useFakeTimers();
  const spoken: SpeechSynthesisUtterance[] = [];
  const synth = {
    speak: vi.fn((u: SpeechSynthesisUtterance) => spoken.push(u)),
    cancel: vi.fn(),
    getVoices: () => [],
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      rate = 1;
      voice: unknown = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(readonly text: string) {}
    },
  );
  const onEnd = vi.fn();
  speakExaminer('Let us talk about music.', { server: false, accent: 'en-GB', onEnd });
  expect(spoken[0].lang).toBe('en-GB');
  expect(onEnd).not.toHaveBeenCalled();
  // The browser never fires onend: the watchdog moves the test on.
  vi.advanceTimersByTime(60_000);
  expect(onEnd).toHaveBeenCalledTimes(1);
  // A late end event does not move it on twice.
  spoken[0].onend?.(new Event('end') as SpeechSynthesisEvent);
  expect(onEnd).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});
