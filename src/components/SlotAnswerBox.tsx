import { useMemo, type ReactNode, type RefObject } from 'react';
import { useBi } from '../i18n';
import { alignAnswerToSlots, buildTranslationSlots, slotMaskText } from '../services/translation';

/**
 * Shared live letter-slot answer box: shows reference word/character length as
 * underscore slots, fills letters live beside a custom caret, and triggers Check
 * on plain Enter (leaving Shift+Enter and IME composition untouched).
 */
export default function SlotAnswerBox({
  id,
  target,
  value,
  cursor,
  allSelected,
  checked,
  revealFirstLetter,
  language = 'en',
  label,
  placeholder,
  describedBy,
  maskId,
  disabled = false,
  inputRef,
  onChangeValue,
  onCursorChange,
  onEnter,
}: {
  id: string;
  target: string;
  value: string;
  cursor: number | null;
  allSelected: boolean;
  checked: boolean;
  revealFirstLetter: boolean;
  language?: string;
  label: ReactNode;
  placeholder: string;
  describedBy: string;
  maskId: string;
  disabled?: boolean;
  inputRef: RefObject<HTMLTextAreaElement>;
  onChangeValue: (next: string, nextCursor: number | null) => void;
  onCursorChange: (nextCursor: number | null, isAllSelected: boolean) => void;
  onEnter: () => void;
}) {
  const bi = useBi();
  const slots = useMemo(() => buildTranslationSlots(target), [target]);
  const aligned = useMemo(() => alignAnswerToSlots(value, cursor, slots), [value, cursor, slots]);
  const maskText = useMemo(
    () => slotMaskText(target, revealFirstLetter),
    [target, revealFirstLetter],
  );

  const syncSelection = (el: HTMLTextAreaElement) => {
    onCursorChange(
      el.selectionStart,
      el.selectionStart === 0 && el.selectionEnd > 0 && el.selectionEnd === el.value.length,
    );
  };

  return (
    <form
      className="focus-answer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!checked) onEnter();
      }}
    >
      <label htmlFor={id}>{label}</label>
      <div
        className={`translation-slot-box${checked ? ' is-checked' : ''}${revealFirstLetter ? ' has-hint' : ''}`}
        onClick={() => {
          if (!checked) inputRef.current?.focus();
        }}
      >
        <div className="translation-slot-head" aria-hidden="true">
          <span>
            {bi('Mẫu chữ', 'Letter pattern')} · {slots.letterCount}{' '}
            {bi('chữ cái', slots.letterCount === 1 ? 'letter' : 'letters')}
          </span>
          {revealFirstLetter && slots.firstLetter && (
            <span className="translation-slot-clue">
              {bi(`Chữ cái đầu: “${slots.firstLetter}”`, `Starts with “${slots.firstLetter}”`)}
            </span>
          )}
        </div>
        <div className="translation-slot-words" aria-hidden="true">
          {aligned.words.map((word, wIdx) => (
            <span className="translation-slot-word" key={wIdx}>
              {word.chars.map((char, cIdx) => {
                const hinted = char.isFirstLetter && revealFirstLetter && !char.typed;
                const display =
                  char.kind === 'punct'
                    ? char.target
                    : (char.typed ?? (hinted ? char.target : '_'));
                const stateClass =
                  char.kind === 'punct'
                    ? ' is-punct'
                    : char.typed
                      ? ' is-typed'
                      : hinted
                        ? ' is-hinted'
                        : ' is-blank';
                return (
                  <span
                    key={cIdx}
                    className={`translation-slot-char${stateClass}${!checked && char.caretBefore ? ' is-caret' : ''}${allSelected && char.typed ? ' is-selected' : ''}`}
                  >
                    {display}
                  </span>
                );
              })}
              {word.extraTyped.map((extra, eIdx) => (
                <span
                  key={`ex-${eIdx}`}
                  className={`translation-slot-char is-typed is-extra${!checked && word.extraCaretIndex === eIdx ? ' is-caret' : ''}${allSelected ? ' is-selected' : ''}`}
                >
                  {extra}
                </span>
              ))}
              {!checked && word.caretAtEnd && <span className="translation-slot-end-caret" />}
            </span>
          ))}
          {aligned.extraWords.map((ew, ewIdx) => (
            <span className="translation-slot-word is-extra-word" key={`ew-${ewIdx}`}>
              {ew.chars.map((ch, cIdx) => (
                <span
                  key={cIdx}
                  className={`translation-slot-char is-typed${!checked && ew.caretIndex === cIdx ? ' is-caret' : ''}${allSelected ? ' is-selected' : ''}`}
                >
                  {ch}
                </span>
              ))}
              {!checked && ew.caretIndex === ew.chars.length && (
                <span className="translation-slot-end-caret" />
              )}
            </span>
          ))}
        </div>
        <span className="sr-only" id={maskId}>
          {maskText}
        </span>
        <textarea
          id={id}
          ref={inputRef}
          className="translation-slot-input"
          rows={2}
          maxLength={2000}
          lang={language}
          readOnly={checked}
          disabled={disabled && !checked}
          value={value}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          aria-describedby={`${describedBy} ${maskId}`}
          onChange={(event) => {
            onChangeValue(event.target.value, event.target.selectionStart);
          }}
          onSelect={(event) => syncSelection(event.currentTarget)}
          onKeyUp={(event) => syncSelection(event.currentTarget)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.altKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              onEnter();
            }
          }}
        />
      </div>
    </form>
  );
}
