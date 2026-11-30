import { EXAM_RATE, mixDown, rms, SilenceWatch, toPcm16, wavFile } from './examAudio';

test('float samples become clamped 16-bit PCM', () => {
  expect([...toPcm16(new Float32Array([0, 1, -1, 0.5, 2, -3]))]).toEqual([
    0, 32767, -32768, 16384, 32767, -32768,
  ]);
});

test('the WAV file is 16 kHz, 16-bit mono PCM with the data after a 44-byte header', async () => {
  const wav = wavFile(new Int16Array([1, -1, 300]));
  expect(wav.type).toBe('audio/wav');
  // jsdom's Blob has no arrayBuffer(); FileReader reads it.
  const buffer = await new Promise<ArrayBuffer>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.readAsArrayBuffer(wav);
  });
  const bytes = new DataView(buffer);
  const text = (at: number) =>
    String.fromCharCode(...[0, 1, 2, 3].map((i) => bytes.getUint8(at + i)));
  expect(bytes.byteLength).toBe(44 + 6);
  expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
  expect(bytes.getUint16(20, true)).toBe(1);
  expect(bytes.getUint16(22, true)).toBe(1);
  expect(bytes.getUint32(24, true)).toBe(EXAM_RATE);
  expect(bytes.getUint16(34, true)).toBe(16);
  expect(bytes.getUint32(40, true)).toBe(6);
  expect(bytes.getInt16(48, true)).toBe(300);
});

test('stereo is mixed into one channel and the level of silence is zero', () => {
  expect([...mixDown([new Float32Array([0.5, 1]), new Float32Array([-0.5, 0])])]).toEqual([0, 0.5]);
  expect(rms(new Float32Array(8))).toBe(0);
  expect(rms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
});

test('an answer ends after four quiet seconds that follow speech, not before', () => {
  const watch = new SilenceWatch({ quietMs: 4000, nothingMs: 15000 }, 0);
  let t = 0;
  const feed = (level: number, ms: number) => {
    let state = watch.push(level, t);
    for (const end = t + ms; t < end;) {
      t += 50;
      state = watch.push(level, t);
    }
    return state;
  };
  // A quiet room first: the noise floor is learned, nothing is speech yet.
  expect(feed(0.004, 1000)).toBe('waiting');
  expect(feed(0.12, 1500)).toBe('speaking');
  expect(watch.spoke).toBe(true);
  // A thinking pause shorter than four seconds keeps the answer open.
  expect(feed(0.004, 2500)).toBe('paused');
  expect(watch.quietFor(t)).toBeGreaterThanOrEqual(2500);
  expect(feed(0.1, 500)).toBe('speaking');
  expect(watch.quietFor(t)).toBe(0);
  expect(feed(0.004, 4000)).toBe('done');
});

test('a steady noise is never taken for speech, and nothing said gives up', () => {
  const watch = new SilenceWatch({ quietMs: 4000, nothingMs: 15000 }, 0);
  let state = watch.push(0.03, 0);
  for (let t = 50; t <= 15000; t += 50) state = watch.push(0.03, t);
  expect(watch.spoke).toBe(false);
  expect(state).toBe('nothing');
});
