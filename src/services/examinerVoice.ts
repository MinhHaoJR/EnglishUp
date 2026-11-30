import {
  isSpeechSynthesisSupported,
  serverVoiceStatus,
  speakTutor,
  stopTutor,
  type TutorVoiceOption,
} from './tutorVoice';

/**
 * The AI examiner's voice. A server voice that speaks English natively (Gemini online) reads the questions;
 * otherwise the browser's English voice does, because the computer's own voices (VieNeu) are Vietnamese.
 */
export interface ExaminerVoices {
  server: boolean;
  options: TutorVoiceOption[];
}

export async function examinerVoices(): Promise<ExaminerVoices> {
  const status = await serverVoiceStatus();
  return status.english && status.mixed
    ? { server: true, options: status.options }
    : { server: false, options: [] };
}

/** The browser voice for the accent, a natural-sounding one first. */
function browserVoice(accent: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.replace('_', '-') === accent);
  return voices.find((v) => /natural|online|neural/i.test(v.name)) ?? voices[0];
}

/**
 * Reads one examiner line. `onStart` fires when the voice is heard (or at once when nothing can be heard), `onEnd`
 * when it has finished or failed, so the test always moves on; the line is on screen either way.
 */
export function speakExaminer(
  text: string,
  options: {
    server: boolean;
    voice?: string;
    accent: 'en-US' | 'en-GB';
    onStart?: () => void;
    onEnd: () => void;
  },
): { stop: () => void } {
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    options.onEnd();
  };
  if (options.server) {
    let started = false;
    const begin = () => {
      if (started) return;
      started = true;
      options.onStart?.();
    };
    const handle = speakTutor(text, {
      voice: options.voice,
      onPreparing: (preparing) => {
        if (!preparing) begin();
      },
      onEnd: () => {
        begin();
        end();
      },
      onError: () => {
        begin();
        end();
      },
    });
    if (!handle.supported) {
      begin();
      end();
    }
    return {
      stop: () => {
        done = true;
        handle.stop();
      },
    };
  }
  if (!isSpeechSynthesisSupported()) {
    options.onStart?.();
    window.setTimeout(end, 0);
    return { stop: () => (done = true) };
  }
  stopTutor();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = options.accent;
  utterance.rate = 0.95;
  const voice = browserVoice(options.accent);
  if (voice) utterance.voice = voice;
  // Some browsers drop the end event of a long utterance; the test must not wait for it forever.
  const words = text.split(/\s+/).length;
  const watchdog = window.setTimeout(
    () => {
      window.speechSynthesis.cancel();
      options.onStart?.();
      end();
    },
    (words / 2.2) * 1000 + 8000,
  );
  const finish = () => {
    window.clearTimeout(watchdog);
    end();
  };
  utterance.onstart = () => options.onStart?.();
  utterance.onend = finish;
  utterance.onerror = () => {
    options.onStart?.();
    finish();
  };
  window.speechSynthesis.speak(utterance);
  return {
    stop: () => {
      done = true;
      window.clearTimeout(watchdog);
      window.speechSynthesis.cancel();
    },
  };
}

export function stopExaminer(): void {
  stopTutor();
}
