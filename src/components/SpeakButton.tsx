import { useEffect, useState } from 'react';
import { useApp } from '../app/store';
import { useT } from '../i18n';
import { speak, stopSpeech } from '../services/speech';
import SkillIcon from './SkillIcon';
/** Plays the text aloud; `compact` shows a round icon button that keeps the "Listen" name. */
export function SpeakButton({ text, compact = false }: { text: string; compact?: boolean }) {
  const settings = useApp((s) => s.settings);
  const t = useT();
  const [error, setError] = useState(false);
  useEffect(() => () => stopSpeech(), []);
  return (
    <>
      <button
        type="button"
        className={compact ? 'speak-compact' : undefined}
        aria-label={compact ? t('listen') : undefined}
        title={compact ? t('listen') : undefined}
        onClick={() => setError(!speak(text, settings, 0, () => setError(true)))}
      >
        <SkillIcon skill="speaker" size={18} />
        {!compact && t('listen')}
      </button>
      {error && (
        <span role="status" className="muted">
          {t('unsupported')}
        </span>
      )}
    </>
  );
}
