import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

/**
 * Face detection for the AI speaking test, on the learner's own device: MediaPipe's BlazeFace short-range model
 * (Apache-2.0) looks at the camera picture a few times a second. No picture leaves the browser; only the share of
 * time a face was in view goes into the test report.
 */
export type FaceState = 'loading' | 'present' | 'absent' | 'many' | 'unavailable';

const MODEL = '/models/blaze_face_short_range.tflite';
const EVERY_MS = 300;
/** A face missing for less than this (a turn of the head, a blink of the detector) does not count as gone. */
export const ABSENT_AFTER_MS = 1500;

/** Adds up how long a face was in view while it counts (during the test), and calms short gaps. */
export class PresenceTally {
  private presentMs = 0;
  private totalMs = 0;
  private missingSince: number | null = null;
  private last: number | null = null;
  private lastCounting = false;
  private shown: Exclude<FaceState, 'loading' | 'unavailable'> = 'present';

  /**
   * The faces seen at `now`; returns the state to show, which turns 'absent' only after ABSENT_AFTER_MS. The time
   * since the last look counts with the state shown then, when both looks fell during the test.
   */
  push(faces: number, now: number, counting: boolean): FaceState {
    if (this.last !== null && counting && this.lastCounting) {
      const elapsed = now - this.last;
      this.totalMs += elapsed;
      if (this.shown !== 'absent') this.presentMs += elapsed;
    }
    this.last = now;
    this.lastCounting = counting;
    if (faces > 0) {
      this.missingSince = null;
      this.shown = faces > 1 ? 'many' : 'present';
    } else {
      this.missingSince ??= now;
      if (now - this.missingSince >= ABSENT_AFTER_MS) this.shown = 'absent';
    }
    return this.shown;
  }

  /** Starts counting afresh, for a new test. */
  reset() {
    this.presentMs = 0;
    this.totalMs = 0;
  }

  /** Percent of the counted time a face was in view, or null when nothing was counted. */
  share(): number | null {
    return this.totalMs > 0 ? Math.round((this.presentMs / this.totalMs) * 100) : null;
  }
}

export interface FaceWatch {
  stop: () => void;
}

/**
 * Starts watching the video for faces. `counting()` says whether the time counts toward the report (only during
 * the test). Resolves once the detector is loaded; rejects when the device cannot run it.
 */
export async function startFaceWatch(
  video: HTMLVideoElement,
  tally: PresenceTally,
  counting: () => boolean,
  onState: (state: FaceState) => void,
): Promise<FaceWatch> {
  const { FaceDetector } = await import('@mediapipe/tasks-vision');
  const detector = await FaceDetector.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    {
      baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.5,
    },
  );
  let stopped = false;
  let lastShown: FaceState = 'loading';
  const timer = setInterval(() => {
    if (stopped || video.readyState < 2 || video.videoWidth === 0) return;
    let faces = 0;
    try {
      faces = detector.detectForVideo(video, performance.now()).detections.length;
    } catch {
      return;
    }
    const state = tally.push(faces, performance.now(), counting());
    if (state !== lastShown) {
      lastShown = state;
      onState(state);
    }
  }, EVERY_MS);
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
      detector.close();
    },
  };
}
