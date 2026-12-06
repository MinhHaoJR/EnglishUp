import { useApp } from '../../app/store';
import type { VstepSkill } from '../../services/vstep';

export const skillNames: Record<VstepSkill, [string, string]> = {
  listening: ['Nghe', 'Listening'],
  reading: ['Đọc', 'Reading'],
  writing: ['Viết', 'Writing'],
  speaking: ['Nói', 'Speaking'],
};

/** Minutes and seconds: 38:05, 0:42. */
export function clock(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** A mark out of 10 with one decimal, in the interface language: 6,5 or 6.5. */
export function useMark() {
  const language = useApp((s) => s.settings.language);
  return (score: number) =>
    score.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
}
