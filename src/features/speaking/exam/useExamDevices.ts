import { useCallback, useEffect, useRef, useState } from 'react';
import { rms } from '../../../services/examAudio';
import {
  PresenceTally,
  startFaceWatch,
  type FaceState,
  type FaceWatch,
} from '../../../services/faceWatch';

export type DeviceState = 'off' | 'asking' | 'on' | 'denied' | 'missing';

/**
 * The camera and microphone for the speaking test. The picture only feeds the on-device face check and the
 * learner's own preview; the microphone feeds the level meter here and the answer recordings.
 */
export function useExamDevices(counting: () => boolean) {
  const [camera, setCamera] = useState<DeviceState>('off');
  const [mic, setMic] = useState<DeviceState>('off');
  const [face, setFace] = useState<FaceState>('loading');
  const [level, setLevel] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const watch = useRef<FaceWatch | null>(null);
  const watched = useRef<HTMLVideoElement | null>(null);
  const tally = useRef(new PresenceTally());
  const meter = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  const countingRef = useRef(counting);
  countingRef.current = counting;

  const startFaces = useCallback(() => {
    const element = video.current;
    if (!element || watch.current || !stream.current?.getVideoTracks().length) return;
    setFace('loading');
    startFaceWatch(
      element,
      tally.current,
      () => countingRef.current(),
      (state) => {
        if (alive.current) setFace(state);
      },
    )
      .then((started) => {
        // The preview may have been replaced while the check was loading.
        if (!alive.current || !stream.current || video.current !== element) return started.stop();
        watch.current = started;
        watched.current = element;
      })
      .catch(() => {
        if (alive.current) setFace('unavailable');
      });
  }, []);

  /** Puts the camera picture into the preview; the preview element may appear after the camera is on. */
  const attach = useCallback(
    (element: HTMLVideoElement | null) => {
      video.current = element;
      if (!element || !stream.current) return;
      // The test moves the preview to the full screen: the face check follows the new element.
      if (watch.current && watched.current !== element) {
        watch.current.stop();
        watch.current = null;
      }
      if (element.srcObject !== stream.current) element.srcObject = stream.current;
      try {
        // Some environments (and older browsers) return no promise from play().
        void element.play()?.catch(() => undefined);
      } catch {
        /* Playback starts with autoPlay anyway. */
      }
      startFaces();
    },
    [startFaces],
  );

  /** A live microphone level for the check before the test (the recordings measure their own). */
  const startMeter = useCallback((media: MediaStream) => {
    meter.current?.();
    if (typeof AudioContext === 'undefined') return;
    const context = new AudioContext();
    void context.resume().catch(() => undefined);
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    const source = context.createMediaStreamSource(new MediaStream(media.getAudioTracks()));
    source.connect(analyser);
    const buffer = new Float32Array(analyser.fftSize);
    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buffer);
      if (alive.current) setLevel(rms(buffer));
    }, 80);
    meter.current = () => {
      window.clearInterval(timer);
      source.disconnect();
      void context.close().catch(() => undefined);
      meter.current = null;
    };
  }, []);

  const stopMeter = useCallback(() => meter.current?.(), []);

  const enable = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('missing');
      setMic('missing');
      return;
    }
    setCamera('asking');
    setMic('asking');
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let media: MediaStream | null = null;
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      setCamera('on');
    } catch (error) {
      // No camera, or the camera was refused: the test still runs with the microphone alone.
      setCamera(
        error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'missing',
      );
      setFace('unavailable');
      try {
        media = await navigator.mediaDevices.getUserMedia({ audio });
      } catch (micError) {
        setMic(
          micError instanceof DOMException && micError.name === 'NotAllowedError'
            ? 'denied'
            : 'missing',
        );
        return;
      }
    }
    if (!alive.current) {
      media.getTracks().forEach((track) => track.stop());
      return;
    }
    stream.current = media;
    setMic(media.getAudioTracks().length ? 'on' : 'missing');
    startMeter(media);
    if (video.current) attach(video.current);
  }, [attach, startMeter]);

  const release = useCallback(() => {
    meter.current?.();
    watch.current?.stop();
    watch.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      release();
    };
  }, [release]);

  return {
    camera,
    mic,
    face,
    level,
    stream,
    attach,
    enable,
    stopMeter,
    /** Restarts the level meter when the setup panel is shown again. */
    meterOn: () => {
      if (stream.current) startMeter(stream.current);
    },
    /** The share of the test time a face was in view, or null without a working face check. */
    presence: () => (watch.current ? tally.current.share() : null),
    /** Starts counting presence afresh for a new test. */
    resetPresence: () => tally.current.reset(),
  };
}
