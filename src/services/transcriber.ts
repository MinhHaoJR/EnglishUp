/**
 * Writes down a spoken answer with the browser's own speech recognizer (Web Speech `SpeechRecognition`: Chrome and
 * Edge send the sound to their own service; nothing is recorded or kept here). Recognizers stop by themselves after a
 * pause or a minute or so, so while an answer lasts the transcriber starts them again and joins what each heard.
 */
type ResultList = {
  length: number;
  [index: number]: { isFinal: boolean; 0: { transcript: string } };
};
export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type RecognitionClass = new () => RecognitionLike;

export function recognitionClass(): RecognitionClass | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionClass;
    webkitSpeechRecognition?: RecognitionClass;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** `denied`: no microphone or no permission; `network`: the recognition service cannot be reached. */
export type TranscriberError = 'denied' | 'network' | 'failed';

export interface Transcriber {
  /** Starts a new answer. */
  start(): void;
  /** Ends the answer; resolves with all of it once the recognizer has handed over its last words. */
  stop(): Promise<string>;
  /** Stops at once and drops what was heard. */
  dispose(): void;
}

/** How long a stop waits for the recognizer's last words. */
const STOP_WAIT_MS = 1500;
/** A recognizer that keeps ending without hearing anything is not started again forever. */
const MAX_EMPTY_RESTARTS = 30;

const join = (...parts: string[]) => parts.join(' ').replace(/\s+/g, ' ').trim();

export function createTranscriber({
  lang,
  onText,
  onError,
  Recognition = recognitionClass(),
}: {
  lang: string;
  /** Everything heard in this answer so far, the words still being recognized included. */
  onText?: (text: string) => void;
  onError?: (error: TranscriberError) => void;
  Recognition?: RecognitionClass;
}): Transcriber | null {
  if (!Recognition) return null;
  const Engine = Recognition;
  let engine: RecognitionLike | null = null;
  let active = false;
  /** Text from recognizer runs that have ended; `current` is the run going on. */
  let heard = '';
  let current = '';
  let empty = 0;
  let ended: (() => void) | null = null;

  const text = () => join(heard, current);
  function run() {
    const sr = new Engine();
    engine = sr;
    sr.lang = lang;
    sr.continuous = true;
    sr.interimResults = true;
    sr.onresult = (event) => {
      if (engine !== sr) return;
      let said = '';
      for (let i = 0; i < event.results.length; i++) said += ` ${event.results[i][0].transcript}`;
      current = join(said);
      onText?.(text());
    };
    sr.onerror = (event) => {
      if (engine !== sr || event.error === 'no-speech' || event.error === 'aborted') return;
      active = false;
      onError?.(
        event.error === 'not-allowed' ||
          event.error === 'service-not-allowed' ||
          event.error === 'audio-capture'
          ? 'denied'
          : event.error === 'network'
            ? 'network'
            : 'failed',
      );
    };
    sr.onend = () => {
      if (engine !== sr) return;
      empty = current ? 0 : empty + 1;
      heard = text();
      current = '';
      if (active && empty < MAX_EMPTY_RESTARTS) {
        try {
          run();
          return;
        } catch {
          active = false;
        }
      }
      engine = null;
      ended?.();
    };
    sr.start();
  }

  return {
    start() {
      if (active) return;
      heard = '';
      current = '';
      empty = 0;
      active = true;
      try {
        run();
      } catch {
        active = false;
        onError?.('failed');
      }
    },
    stop() {
      active = false;
      const sr = engine;
      if (!sr) return Promise.resolve(text());
      return new Promise((resolve) => {
        const timer = setTimeout(finish, STOP_WAIT_MS);
        function finish() {
          clearTimeout(timer);
          ended = null;
          engine = null;
          resolve(text());
        }
        ended = finish;
        try {
          sr.stop();
        } catch {
          finish();
        }
      });
    },
    dispose() {
      active = false;
      ended = null;
      const sr = engine;
      engine = null;
      try {
        sr?.abort();
      } catch {
        /* Already ended. */
      }
    },
  };
}
