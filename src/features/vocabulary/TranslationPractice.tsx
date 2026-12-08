import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Word } from '../../data/schema';
import SkillIcon from '../../components/SkillIcon';
import {
  FocusFoot,
  FocusLayer,
  FocusResultHead,
  FocusStats,
  FocusTop,
  FocusVerdict,
  inField,
  onControl,
  withModifier,
} from '../../components/StudyFocus';
import { translations } from '../../data/content';
import { useBi, useT } from '../../i18n';
import { Empty, Notice, useFiltered } from '../../components/shared';
import { SpeakButton } from '../../components/SpeakButton';
import { db } from '../../services/storage';
import {
  alignAnswerToSlots,
  blankedExample,
  buildTranslationSlots,
  matchesTranslation,
  scrambledPieces,
  slotMaskText,
  translationSession,
  translationSides,
  wordTranslation,
  type TranslationDirection,
  type TranslationItem,
} from '../../services/translation';

export default function TranslationPractice({
  words,
  onActiveChange,
}: {
  words: Word[];
  onActiveChange?: (active: boolean) => void;
}) {
  const bi = useBi();
  const t = useT();
  const sentences = useFiltered(translations);
  const [kind, setKind] = useState<'word' | 'sentence'>('word');
  const [direction, setDirection] = useState<TranslationDirection>('vi-en');
  const [queue, setQueue] = useState<TranslationItem[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [cursor, setCursor] = useState<number | null>(null);
  const [allSelected, setAllSelected] = useState(false);
  const [checked, setChecked] = useState(false);
  const [equivalent, setEquivalent] = useState(false);
  const [saved, setSaved] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  // Hint: the reference answer's pieces, shuffled; tapped pieces are added to the answer in order.
  const [hintOpen, setHintOpen] = useState(false);
  const [usedPieces, setUsedPieces] = useState<number[]>([]);
  const [hintUsed, setHintUsed] = useState(false);
  // "Show answer": the learner gave up on this item, so it is saved as not passed.
  const [revealed, setRevealed] = useState(false);
  const saving = useRef(false);
  const started = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const hintBox = useRef<HTMLDivElement>(null);
  const revealBox = useRef<HTMLDivElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const card = queue[index];
  const sides = card ? translationSides(card, direction) : undefined;
  const targetAnswer = sides?.answers[0] ?? '';
  const slots = useMemo(() => buildTranslationSlots(targetAnswer), [targetAnswer]);
  const aligned = useMemo(() => alignAnswerToSlots(answer, cursor, slots), [answer, cursor, slots]);
  const maskText = useMemo(() => slotMaskText(targetAnswer, hintOpen), [targetAnswer, hintOpen]);
  const matched = sides ? matchesTranslation(answer, sides.answers) : false;
  const sessionDone = queue.length > 0 && !card;
  const active = (!!card && !!sides) || sessionDone;
  const available = kind === 'word' ? words.map(wordTranslation) : sentences;
  // A word card gets a detailed hint from its dictionary entry; a sentence gets its words to rebuild.
  const hintWord = card ? words.find((word) => word.id === card.id) : undefined;
  const hint = useMemo(
    () => (card ? scrambledPieces(translationSides(card, direction).answers[0]) : undefined),
    [card, direction],
  );
  function resetHint() {
    setHintOpen(false);
    setUsedPieces([]);
    setHintUsed(false);
    setRevealed(false);
  }
  const leave = useCallback(() => {
    if (saving.current) return;
    setQueue([]);
    setError(false);
    resetHint();
    requestAnimationFrame(() => startButton.current?.focus());
  }, []);

  function startSession() {
    if (!available.length) return;
    setQueue(translationSession(available));
    setIndex(0);
    setAnswer('');
    setCursor(null);
    setAllSelected(false);
    setChecked(false);
    setEquivalent(false);
    setSaved(0);
    setCorrect(0);
    setError(false);
    resetHint();
    started.current = Date.now();
  }

  useLayoutEffect(() => {
    onActiveChange?.(active);
    if (card && sides && !checked) input.current?.focus();
    if (sessionDone) resultHeading.current?.focus();
  }, [active, card, sides, checked, sessionDone, onActiveChange]);

  useLayoutEffect(() => {
    if (checked) revealBox.current?.focus();
    else if (hintOpen) hintBox.current?.scrollIntoView?.({ block: 'nearest' });
  }, [checked, hintOpen]);

  useEffect(
    () => () => {
      onActiveChange?.(false);
    },
    [onActiveChange],
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (busy || event.isComposing || withModifier(event)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        leave();
        return;
      }
      if (
        event.key === 'Enter' &&
        !event.shiftKey &&
        card &&
        !inField(event.target) &&
        !onControl(event.target)
      ) {
        if (!checked && answer.trim()) {
          event.preventDefault();
          submitCheck();
        } else if (checked) {
          event.preventDefault();
          void save();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function save() {
    if (!card || !checked || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(false);
    try {
      const now = Date.now();
      const passed = !revealed && (matched || equivalent);
      await db.attempts.add({
        id: crypto.randomUUID(),
        skill: 'vocabulary',
        score: passed ? 100 : 0,
        duration: Math.max(1, Math.round((now - started.current) / 1000)),
        timestamp: now,
        label: `Translation ${direction}: ${card.en[0]}${equivalent && !matched ? ' (self-assessed)' : ''}${hintUsed ? ' (hint)' : ''}${revealed ? ' (answer shown)' : ''}`,
      });
      setSaved((n) => n + 1);
      setCorrect((n) => n + Number(passed));
      setIndex((n) => n + 1);
      setAnswer('');
      setCursor(null);
      setAllSelected(false);
      setChecked(false);
      setEquivalent(false);
      resetHint();
      started.current = Date.now();
    } catch {
      setError(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function submitCheck() {
    if (answer.trim() && !busy) setChecked(true);
  }

  if (card && sides) {
    const tone = !checked
      ? 'idle'
      : revealed
        ? 'wrong'
        : matched || equivalent
          ? 'right'
          : 'neutral';
    return (
      <FocusLayer label={bi('Luyện viết và dịch', 'Translation practice')} skill="vocabulary">
        <FocusTop
          onBack={leave}
          backLabel={bi('Quay lại, giữ kết quả đã lưu', 'Back, keep saved results')}
          disabled={busy}
          label={t('progress')}
          done={index + Number(checked)}
          total={queue.length}
          valueText={bi(
            `${index + Number(checked)}/${queue.length} câu`,
            `${index + Number(checked)} of ${queue.length} items`,
          )}
          count={`${index + 1}/${queue.length}`}
        />
        <div className="focus-body">
          <div className="focus-col" key={card.id}>
            {error && <Notice error>{t('error')}</Notice>}
            <p className="focus-eyebrow">
              <span className="focus-mode">
                <SkillIcon skill="writing" size={18} />
                {bi('Luyện viết và dịch', 'Translation practice')}
              </span>
              <span className="focus-meta">
                {direction === 'vi-en' ? 'Tiếng Việt → English' : 'English → Tiếng Việt'}
                {hintWord ? ` · ${hintWord.level}` : ''}
              </span>
            </p>
            <h2
              id="translation-prompt"
              className={
                direction === 'vi-en' || kind === 'sentence'
                  ? 'focus-prompt is-meaning'
                  : 'focus-prompt'
              }
              lang={direction === 'vi-en' ? 'vi' : 'en'}
            >
              {sides.prompt}
            </h2>
            <div className="focus-sound">
              <span className="focus-ipa">
                {bi('Dịch sang', 'Translate into')}{' '}
                {direction === 'vi-en' ? 'English' : 'Tiếng Việt'}
              </span>
              {direction === 'en-vi' && <SpeakButton text={sides.prompt} />}
              {!checked && (
                <button
                  type="button"
                  className="focus-hint-toggle"
                  aria-expanded={hintOpen}
                  onClick={() => {
                    setHintOpen((open) => !open);
                    setHintUsed(true);
                  }}
                >
                  <SkillIcon skill="bulb" size={18} />
                  {hintOpen ? bi('Ẩn gợi ý', 'Hide hint') : bi('Gợi ý', 'Hint')}
                </button>
              )}
            </div>
            <form
              className="focus-answer"
              onSubmit={(event) => {
                event.preventDefault();
                submitCheck();
              }}
            >
              <label htmlFor="translation-answer-input">
                {direction === 'vi-en'
                  ? bi('Bản dịch tiếng Anh', 'English translation')
                  : bi('Bản dịch tiếng Việt', 'Vietnamese translation')}
              </label>
              <div
                className={`translation-slot-box${checked ? ' is-checked' : ''}${hintOpen ? ' has-hint' : ''}`}
                onClick={() => input.current?.focus()}
              >
                <div className="translation-slot-head" aria-hidden="true">
                  <span>
                    {bi('Mẫu chữ', 'Letter pattern')} · {slots.letterCount}{' '}
                    {bi('chữ cái', slots.letterCount === 1 ? 'letter' : 'letters')}
                  </span>
                  {hintOpen && slots.firstLetter && (
                    <span className="translation-slot-clue">
                      {bi(
                        `Chữ cái đầu: “${slots.firstLetter}”`,
                        `Starts with “${slots.firstLetter}”`,
                      )}
                    </span>
                  )}
                </div>
                <div className="translation-slot-words" aria-hidden="true">
                  {aligned.words.map((word, wIdx) => (
                    <span className="translation-slot-word" key={wIdx}>
                      {word.chars.map((char, cIdx) => {
                        const hinted = char.isFirstLetter && hintOpen && !char.typed;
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
                      {!checked && word.caretAtEnd && (
                        <span className="translation-slot-end-caret" />
                      )}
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
                <span className="sr-only" id="translation-slot-mask">
                  {maskText}
                </span>
                <textarea
                  id="translation-answer-input"
                  ref={input}
                  className="translation-slot-input"
                  rows={2}
                  maxLength={2000}
                  lang={sides.language}
                  value={answer}
                  readOnly={checked}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={bi('Gõ bản dịch của bạn…', 'Type your translation…')}
                  aria-describedby="translation-prompt translation-slot-mask"
                  onChange={(event) => {
                    setAnswer(event.target.value);
                    setCursor(event.target.selectionStart);
                    setAllSelected(false);
                  }}
                  onSelect={(event) => {
                    const el = event.currentTarget;
                    setCursor(el.selectionStart);
                    setAllSelected(
                      el.selectionStart === 0 &&
                        el.selectionEnd > 0 &&
                        el.selectionEnd === el.value.length,
                    );
                  }}
                  onKeyUp={(event) => {
                    const el = event.currentTarget;
                    setCursor(el.selectionStart);
                    setAllSelected(
                      el.selectionStart === 0 &&
                        el.selectionEnd > 0 &&
                        el.selectionEnd === el.value.length,
                    );
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.altKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      if (!checked) submitCheck();
                      else void save();
                    }
                  }}
                />
              </div>
            </form>
            {hintOpen && hintWord && !checked && (
              <div ref={hintBox} className="focus-hint-box">
                <p>{bi('Gợi ý cho từ này', 'Clues for this word')}</p>
                <dl className="focus-word-clues">
                  <div>
                    <dt>{bi('Loại từ', 'Part of speech')}</dt>
                    <dd lang="en">{hintWord.pos}</dd>
                  </div>
                  {direction === 'en-vi' && hintWord.ipa && (
                    <div>
                      <dt>{bi('Phiên âm', 'Pronunciation')}</dt>
                      <dd lang="en">{hintWord.ipa}</dd>
                    </div>
                  )}
                  <div>
                    <dt>{bi('Định nghĩa tiếng Anh', 'English definition')}</dt>
                    <dd lang="en">{hintWord.definition}</dd>
                  </div>
                  <div>
                    <dt>{bi('Câu ví dụ', 'Example')}</dt>
                    <dd lang="en">
                      <em>
                        {direction === 'vi-en'
                          ? blankedExample(hintWord.examples[0], hintWord.word)
                          : hintWord.examples[0]}
                      </em>
                    </dd>
                  </div>
                </dl>
              </div>
            )}
            {hintOpen && !hintWord && hint && !checked && (
              <div ref={hintBox} className="focus-hint-box">
                <p id="translation-hint-title">
                  {bi(
                    'Bấm các từ theo đúng thứ tự để ghép câu',
                    'Tap the words in order to build the answer',
                  )}
                </p>
                <div
                  className="translation-pieces"
                  role="group"
                  aria-labelledby="translation-hint-title"
                >
                  {hint.pieces.map((piece, i) => (
                    <button
                      key={`${piece}-${i}`}
                      type="button"
                      className="translation-piece"
                      lang={sides.language}
                      disabled={usedPieces.includes(i)}
                      onClick={() => {
                        setUsedPieces((list) => [...list, i]);
                        setAnswer((text) => {
                          const base = hint.joiner ? text.trimEnd() : text;
                          return base ? `${base}${hint.joiner}${piece}` : piece;
                        });
                        setCursor(null);
                        setAllSelected(false);
                      }}
                    >
                      {piece}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="quiet"
                  disabled={!answer && !usedPieces.length}
                  onClick={() => {
                    setAnswer('');
                    setUsedPieces([]);
                    setCursor(null);
                    setAllSelected(false);
                    input.current?.focus();
                  }}
                >
                  {bi('Ghép lại từ đầu', 'Start over')}
                </button>
              </div>
            )}
            {checked && (
              <div ref={revealBox} tabIndex={-1} className={`focus-reveal is-${tone}`}>
                <h3>{bi('Đáp án tham khảo', 'Reference answers')}</h3>
                <ul>
                  {sides.answers.map((text) => (
                    <li key={text} lang={sides.language}>
                      {text}
                    </li>
                  ))}
                </ul>
                <SpeakButton text={card.en[0]} />
                {!revealed && (
                  <p className="focus-reveal-note">
                    {bi(
                      'Bỏ qua chữ hoa, dấu câu; có thể tự xác nhận nếu bản dịch tương đương.',
                      'Ignores case and punctuation; self-assess if your translation is equivalent.',
                    )}
                  </p>
                )}
                {!matched && !revealed && (
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={equivalent}
                      onChange={(event) => setEquivalent(event.target.checked)}
                    />
                    {bi(
                      'Tôi đã đối chiếu: bản dịch của tôi tương đương (tự đánh giá)',
                      'I compared the answers: my translation is equivalent (self-assessed)',
                    )}
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
        <FocusFoot tone={tone}>
          {!checked ? (
            <>
              <button
                type="button"
                className="focus-skip"
                disabled={busy}
                onClick={() => {
                  setRevealed(true);
                  setChecked(true);
                }}
              >
                {bi('Xem đáp án', 'Show answer')}
              </button>
              <button
                type="button"
                className="primary focus-go"
                disabled={!answer.trim() || busy}
                aria-keyshortcuts="Enter"
                onClick={submitCheck}
              >
                {t('check')}
              </button>
            </>
          ) : (
            <>
              <FocusVerdict
                tone={tone}
                title={
                  revealed
                    ? bi('Đã xem đáp án', 'Answer shown')
                    : matched
                      ? bi('Khớp đáp án tham khảo!', 'Matches a reference answer!')
                      : equivalent
                        ? bi('Đã tự xác nhận tương đương', 'Self-assessed as equivalent')
                        : bi('Chưa khớp đáp án tham khảo', 'Not a reference match')
                }
                detail={
                  revealed
                    ? bi(
                        'Bạn đã xem đáp án. Lượt này được lưu là chưa đúng; hãy đọc kỹ để nhớ cho lần sau.',
                        'You looked at the answer. This item is saved as not yet right; read it to remember next time.',
                      )
                    : !matched && !equivalent
                      ? bi(
                          'Hãy đối chiếu cách dịch ở trên rồi tự đánh dấu nếu tương đương.',
                          'Compare your translation above or mark it equivalent.',
                        )
                      : undefined
                }
              />
              <button
                type="button"
                className="primary focus-go"
                disabled={busy}
                aria-keyshortcuts="Enter"
                onClick={() => void save()}
              >
                {bi('Lưu kết quả và tiếp tục', 'Save result and continue')}
              </button>
            </>
          )}
        </FocusFoot>
      </FocusLayer>
    );
  }

  if (sessionDone) {
    const missed = Math.max(0, saved - correct);
    return (
      <FocusLayer label={t('result')} skill="vocabulary">
        <FocusTop
          onBack={leave}
          backLabel={bi('Quay lại', 'Back')}
          label={t('progress')}
          done={queue.length}
          total={queue.length}
          valueText={bi(
            `${queue.length}/${queue.length} câu`,
            `${queue.length} of ${queue.length} items`,
          )}
          count={`${queue.length}/${queue.length}`}
        />
        <div className="focus-body">
          <section className="focus-col study-result" aria-labelledby="translation-result-title">
            {error && <Notice error>{t('error')}</Notice>}
            <FocusResultHead
              id="translation-result-title"
              headingRef={resultHeading}
              title={t('result')}
              meta={`${bi('Luyện viết và dịch', 'Translation practice')} · ${
                direction === 'vi-en' ? 'Tiếng Việt → English' : 'English → Tiếng Việt'
              }`}
            />
            <FocusStats
              items={[
                { label: bi('Đã lưu', 'Saved'), value: saved, tone: 'primary' },
                {
                  label: bi('Khớp / Tương đương', 'Matched / Equivalent'),
                  value: correct,
                  tone: 'success',
                },
                {
                  label: bi('Cần xem lại', 'Needs review'),
                  value: missed,
                  tone: missed ? 'weak' : undefined,
                },
              ]}
            />
          </section>
        </div>
        <FocusFoot>
          <button
            type="button"
            className="focus-alt"
            disabled={!available.length}
            onClick={startSession}
          >
            {bi('Luyện thêm lượt mới', 'Practice again')}
          </button>
          <button type="button" className="primary focus-go" onClick={leave}>
            {bi('Hoàn thành', 'Done')}
          </button>
        </FocusFoot>
      </FocusLayer>
    );
  }

  return (
    <section
      className="panel space-y-4"
      aria-label={bi('Luyện viết và dịch', 'Translation practice')}
    >
      {/* The tab already names this practice; the heading stays for screen readers. */}
      <h2 className="sr-only">{bi('Luyện viết và dịch', 'Translation practice')}</h2>
      {error && <Notice error>{t('error')}</Notice>}
      {saved > 0 && (
        <Notice>
          {bi(
            `Đã lưu ${saved} lượt · ${correct}/${saved} khớp đáp án hoặc tự xác nhận.`,
            `Saved ${saved} attempts · ${correct}/${saved} matched or self-assessed as equivalent.`,
          )}
        </Notice>
      )}
      <div className="translation-setup">
        <div className="translation-option">
          <p className="translation-option-label" id="translation-kind">
            {bi('Nội dung luyện dịch', 'Translation content')}
          </p>
          <div className="translation-choices" role="radiogroup" aria-labelledby="translation-kind">
            {(
              [
                ['word', 'vocabulary', bi('Dịch từ', 'Words'), words.length],
                ['sentence', 'writing', bi('Dịch câu', 'Sentences'), sentences.length],
              ] as const
            ).map(([value, icon, label, count]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={kind === value}
                className="translation-choice"
                onClick={() => setKind(value)}
              >
                <SkillIcon skill={icon} size={20} />
                <span>
                  <strong>{label}</strong>
                  <small>
                    {count} {bi('mục', 'items')}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="translation-option">
          <p className="translation-option-label" id="translation-direction">
            {bi('Chiều dịch', 'Translation direction')}
          </p>
          <div
            className="translation-choices"
            role="radiogroup"
            aria-labelledby="translation-direction"
          >
            {(
              [
                ['vi-en', 'Tiếng Việt', 'English'],
                ['en-vi', 'English', 'Tiếng Việt'],
              ] as const
            ).map(([value, from, to]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={direction === value}
                className="translation-choice"
                onClick={() => setDirection(value)}
              >
                <SkillIcon skill="swap" size={20} />
                <span>
                  <strong>
                    {from} → {to}
                  </strong>
                  <small>{bi(`Đọc ${from}, viết ${to}`, `Read ${from}, write ${to}`)}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="translation-start">
        <button
          ref={startButton}
          type="button"
          className="primary"
          disabled={!available.length}
          onClick={startSession}
        >
          {bi('Bắt đầu luyện dịch', 'Start translating')} <span aria-hidden="true">→</span>
        </button>
      </div>
      {!available.length && <Empty />}
    </section>
  );
}
