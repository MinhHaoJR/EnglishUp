import { useMemo, useRef, useState } from 'react';
import type { Word } from '../../data/schema';
import SkillIcon from '../../components/SkillIcon';
import { translations } from '../../data/content';
import { useBi, useT } from '../../i18n';
import { Empty, Notice, useFiltered } from '../../components/shared';
import { SpeakButton } from '../../components/SpeakButton';
import { db } from '../../services/storage';
import {
  matchesTranslation,
  translationSession,
  translationSides,
  wordTranslation,
  type TranslationDirection,
  type TranslationItem,
  scrambledPieces,
  maskedWord,
  blankedExample,
} from '../../services/translation';

export default function TranslationPractice({ words }: { words: Word[] }) {
  const bi = useBi();
  const t = useT();
  const sentences = useFiltered(translations);
  const [kind, setKind] = useState<'word' | 'sentence'>('word');
  const [direction, setDirection] = useState<TranslationDirection>('vi-en');
  const [queue, setQueue] = useState<TranslationItem[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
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
  const card = queue[index];
  const sides = card ? translationSides(card, direction) : undefined;
  const matched = sides ? matchesTranslation(answer, sides.answers) : false;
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
      setChecked(false);
      setEquivalent(false);
      resetHint();
      started.current = Date.now();
      input.current?.focus();
    } catch {
      setError(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      className="panel space-y-4"
      aria-label={bi('Luyện viết và dịch', 'Translation practice')}
    >
      {/* The tab already names this practice; the heading stays for screen readers. */}
      <h2 className="sr-only">{bi('Luyện viết và dịch', 'Translation practice')}</h2>
      {error && <Notice error>{t('error')}</Notice>}
      {card && sides ? (
        <>
          <div className="translation-session-head">
            <span className="badge">
              {direction === 'vi-en' ? 'Tiếng Việt → English' : 'English → Tiếng Việt'}
            </span>
            <span className="translation-step">
              {bi('Câu', 'Item')} {index + 1} / {queue.length}
            </span>
            <button
              className="quiet translation-end"
              disabled={busy}
              onClick={() => {
                setQueue([]);
                setError(false);
                resetHint();
              }}
            >
              {bi('Kết thúc (giữ kết quả đã lưu)', 'End session (keep saved results)')}
            </button>
          </div>
          <progress value={index} max={queue.length} aria-label={t('progress')} />
          <div className="translation-prompt">
            <span>
              {bi('Dịch sang', 'Translate into')} {direction === 'vi-en' ? 'English' : 'Tiếng Việt'}
            </span>
            <p lang={direction === 'vi-en' ? 'vi' : 'en'}>{sides.prompt}</p>
          </div>
          <form
            className="translation-answer"
            onSubmit={(event) => {
              event.preventDefault();
              if (answer.trim()) setChecked(true);
            }}
          >
            <label>
              {direction === 'vi-en'
                ? bi('Bản dịch tiếng Anh', 'English translation')
                : bi('Bản dịch tiếng Việt', 'Vietnamese translation')}
              <textarea
                ref={input}
                rows={3}
                maxLength={2000}
                lang={sides.language}
                value={answer}
                readOnly={checked}
                autoComplete="off"
                spellCheck={false}
                placeholder={bi('Gõ bản dịch của bạn…', 'Type your translation…')}
                onChange={(event) => setAnswer(event.target.value)}
              />
            </label>
            {hintOpen && hintWord && !checked && (
              <div className="translation-hint translation-word-hint">
                <p>{bi('Gợi ý cho từ này', 'Clues for this word')}</p>
                <dl>
                  <div>
                    <dt>{bi('Loại từ', 'Part of speech')}</dt>
                    <dd lang="en">{hintWord.pos}</dd>
                  </div>
                  {direction === 'vi-en' ? (
                    <div>
                      <dt>
                        {bi('Mẫu chữ', 'Letter pattern')} ·{' '}
                        {hintWord.word.replace(/\s/g, '').length} {bi('chữ cái', 'letters')}
                      </dt>
                      <dd className="translation-mask" lang="en">
                        {maskedWord(hintWord.word)}
                      </dd>
                    </div>
                  ) : (
                    hintWord.ipa && (
                      <div>
                        <dt>{bi('Phiên âm', 'Pronunciation')}</dt>
                        <dd lang="en">{hintWord.ipa}</dd>
                      </div>
                    )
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
              <div className="translation-hint">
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
                    input.current?.focus();
                  }}
                >
                  {bi('Ghép lại từ đầu', 'Start over')}
                </button>
              </div>
            )}
            {!checked && (
              <div className="translation-actions">
                <button
                  type="button"
                  aria-expanded={hintOpen}
                  onClick={() => {
                    setHintOpen((open) => !open);
                    setHintUsed(true);
                  }}
                >
                  <SkillIcon skill="bulb" size={18} />
                  {hintOpen ? bi('Ẩn gợi ý', 'Hide hint') : bi('Gợi ý', 'Hint')}
                </button>
                <button
                  type="button"
                  className="translation-reveal"
                  onClick={() => {
                    setRevealed(true);
                    setChecked(true);
                  }}
                >
                  <SkillIcon skill="eye" size={18} />
                  {bi('Xem đáp án', 'Show answer')}
                </button>
                <button className="primary" disabled={!answer.trim()}>
                  {t('check')}
                </button>
              </div>
            )}
          </form>
          {checked && (
            <div
              className={`answer-box translation-result ${matched && !revealed ? 'right' : 'wrong'}`}
            >
              <Notice>
                {revealed
                  ? bi(
                      'Bạn đã xem đáp án. Lượt này được lưu là chưa đúng; hãy đọc kỹ để nhớ cho lần sau.',
                      'You looked at the answer. This item is saved as not yet right; read it to remember next time.',
                    )
                  : matched
                    ? bi('Khớp đáp án tham khảo!', 'Matches a reference answer!')
                    : bi(
                        'Chưa khớp đáp án tham khảo. Hãy đối chiếu cách dịch bên dưới.',
                        'Not a reference match. Compare your translation below.',
                      )}
              </Notice>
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
                <p className="muted">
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
              <button className="primary" disabled={busy} onClick={() => void save()}>
                {bi('Lưu kết quả và tiếp tục', 'Save result and continue')}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {queue.length > 0 && <h3>{t('result')}</h3>}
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
              <div
                className="translation-choices"
                role="radiogroup"
                aria-labelledby="translation-kind"
              >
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
              className="primary"
              disabled={!available.length}
              onClick={() => {
                setQueue(translationSession(available));
                setIndex(0);
                setAnswer('');
                setChecked(false);
                setEquivalent(false);
                setSaved(0);
                setCorrect(0);
                setError(false);
                resetHint();
                started.current = Date.now();
              }}
            >
              {bi('Bắt đầu luyện dịch', 'Start translating')} <span aria-hidden="true">→</span>
            </button>
          </div>
          {!available.length && <Empty />}
        </>
      )}
    </section>
  );
}
