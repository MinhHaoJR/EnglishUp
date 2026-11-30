/**
 * Recording answers for the AI speaking test. The browser records in its own format (WebM/Opus, MP4/AAC or Ogg);
 * the finished answer is decoded at 16 kHz and sent as 16-bit mono WAV, the format the server and Gemini read.
 * Audio stays in memory: it is sent once to be heard and never stored.
 */
export const EXAM_RATE = 16000;

/** Float samples in -1..1 as 16-bit PCM. */
export function toPcm16(samples: Float32Array): Int16Array {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return pcm;
}

/** A WAV file of 16-bit mono PCM. */
export function wavFile(pcm: Int16Array, rate = EXAM_RATE): Blob {
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  const bytes = pcm.length * 2;
  text(0, 'RIFF');
  header.setUint32(4, 36 + bytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  text(36, 'data');
  header.setUint32(40, bytes, true);
  const body = new Int16Array(pcm);
  return new Blob([header.buffer, body.buffer], { type: 'audio/wav' });
}

/** Mixes the channels of decoded audio into one. */
export function mixDown(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const mono = new Float32Array(channels[0]?.length ?? 0);
  for (const channel of channels)
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / channels.length;
  return mono;
}

/** Root mean square of a block of samples: 0 for silence, about 0.05–0.3 for speech. */
export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

export type SilenceState = 'waiting' | 'speaking' | 'paused' | 'done' | 'nothing';

/**
 * Decides when an answer is over from the microphone level: after some speech, `quietMs` of quiet ends it, as an
 * examiner waits a moment before the next question; `nothingMs` without any speech gives up. The room's noise is
 * learned as the lowest level heard, so a fan or traffic is not taken for speech.
 */
export class SilenceWatch {
  private floor = 0;
  private spokeMs = 0;
  private quietSince: number | null = null;
  private last: number | null = null;
  private readonly started: number;

  constructor(
    private readonly options: { quietMs: number; nothingMs: number; minSpeechMs?: number },
    now: number,
  ) {
    this.started = now;
  }

  /** Speech is at least three times the room's noise and above a small absolute level. */
  threshold() {
    return Math.max(0.015, this.floor * 3);
  }

  push(level: number, now: number): SilenceState {
    const elapsed = this.last === null ? 0 : now - this.last;
    this.last = now;
    // The floor follows quiet moments at once and rises only very slowly, so speech never becomes the floor.
    this.floor =
      this.floor === 0
        ? level
        : level < this.floor
          ? level
          : this.floor + (level - this.floor) * 0.002;
    const speaking = level > this.threshold();
    if (speaking) {
      this.spokeMs += elapsed;
      this.quietSince = null;
      return 'speaking';
    }
    const minSpeech = this.options.minSpeechMs ?? 400;
    if (this.spokeMs < minSpeech) {
      return now - this.started >= this.options.nothingMs ? 'nothing' : 'waiting';
    }
    this.quietSince ??= now;
    return now - this.quietSince >= this.options.quietMs ? 'done' : 'paused';
  }

  /** How long the learner has been quiet after speaking, in ms; 0 while speaking or before any speech. */
  quietFor(now: number) {
    return this.quietSince === null ? 0 : now - this.quietSince;
  }

  get spoke() {
    return this.spokeMs >= (this.options.minSpeechMs ?? 400);
  }
}

/** A finished recording decoded and resampled to 16 kHz mono WAV. */
export async function toExamWav(recording: Blob): Promise<{ wav: Blob; seconds: number }> {
  const data = await recording.arrayBuffer();
  // decodeAudioData resamples to the context's rate.
  const context = new OfflineAudioContext(1, EXAM_RATE, EXAM_RATE);
  const decoded = await context.decodeAudioData(data);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
    decoded.getChannelData(i),
  );
  const mono = mixDown(channels);
  return { wav: wavFile(toPcm16(mono)), seconds: mono.length / EXAM_RATE };
}

export interface AnswerRecording {
  /** Ends the answer and returns it as WAV. */
  stop: () => Promise<{ wav: Blob; seconds: number }>;
  /** Throws the answer away. */
  cancel: () => void;
}

/**
 * Records one answer from the microphone in `stream` (camera tracks are left out). `onLevel` gets the level about
 * twenty times a second with the silence state; the caller stops the recording when it says 'done' or 'nothing'.
 */
export function recordAnswer(
  stream: MediaStream,
  options: {
    quietMs: number;
    nothingMs: number;
    onLevel: (level: number, state: SilenceState, quietMs: number) => void;
  },
): AnswerRecording {
  const audioOnly = new MediaStream(stream.getAudioTracks());
  const recorder = new MediaRecorder(audioOnly);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const ended = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
  });
  const context = new AudioContext();
  // The learner pressed Start earlier on this page, so the browser lets the level meter run.
  void context.resume().catch(() => undefined);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  const source = context.createMediaStreamSource(audioOnly);
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const watch = new SilenceWatch(
    { quietMs: options.quietMs, nothingMs: options.nothingMs },
    performance.now(),
  );
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    const level = rms(buffer);
    const now = performance.now();
    options.onLevel(level, watch.push(level, now), watch.quietFor(now));
  }, 50);
  recorder.start(1000);
  let finished = false;
  const close = () => {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    source.disconnect();
    void context.close().catch(() => undefined);
    if (recorder.state !== 'inactive') recorder.stop();
  };
  return {
    stop: async () => {
      close();
      return toExamWav(await ended);
    },
    cancel: close,
  };
}
