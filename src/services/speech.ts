export function stopSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
export function speak(
  text: string,
  settings: { accent: string; rate: number },
  speaker = 0,
  onError?: () => void,
) {
  if (!('speechSynthesis' in window)) return false;
  stopSpeech();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = settings.accent;
  utterance.rate = settings.rate;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang === settings.accent);
  if (voices.length) utterance.voice = voices[speaker % voices.length];
  utterance.pitch = voices.length < 2 ? (speaker % 2 ? 1.12 : 0.94) : 1;
  utterance.onerror = (e) => {
    if (e.error !== 'canceled' && e.error !== 'interrupted') onError?.();
  };
  speechSynthesis.speak(utterance);
  return true;
}
