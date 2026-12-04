import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Word } from '../../data/schema';
import { useBi, useT, topicVi } from '../../i18n';
import { Notice, useLive } from '../../components/shared';
import { SpeakButton } from '../../components/SpeakButton';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { db } from '../../services/storage';
import { stopSpeech } from '../../services/speech';
import type { Rating } from '../../services/srs';
import {
  advanceStudyWord,
  beginStudyGroup,
  selectStudyGroup,
  selectedStudyGroup,
  studyGroups,
  visitedWords,
} from '../../services/vocabularyStudy';
import '../../styles/vocabulary-study.css';
import '../../styles/study-focus.css';

type Mode = 'flashcards' | 'choice' | 'type' | 'spell';
const modes: [Mode, IconName, string, string][] = [
  ['flashcards', 'cards', 'Thẻ ghi nhớ', 'Flashcards'],
  ['choice', 'choice', 'Chọn nghĩa đúng', 'Multiple choice'],
  ['type', 'keyboard', 'Gõ từ tiếng Anh', 'Type the word'],
  ['spell', 'speaker', 'Nghe và viết từ', 'Listen and spell'],
];
const ratings: readonly Rating[] = ['again', 'hard', 'good', 'easy'];
/** Lets keyboard shortcuts ignore keys typed into a field. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input, textarea, select');
/** Space and Enter already press a focused button or link, so the page shortcut leaves them alone. */
const onControl = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('button, a[href], summary, [role="button"]');

/**
 * The full-screen study layer. It sits above the app shell, which goes inert and stops
 * scrolling until the learner leaves the session.
 */
function FocusLayer({ label, children }: { label: string; children: ReactNode }) {
  useLayoutEffect(() => {
    const shell = document.getElementById('root');
    shell?.setAttribute('inert', '');
    document.documentElement.classList.add('study-focus-open');
    return () => {
      shell?.removeAttribute('inert');
      document.documentElement.classList.remove('study-focus-open');
    };
  }, []);
  return createPortal(
    <div className="study-focus" role="dialog" aria-modal="true" aria-label={label}>
      {children}
    </div>,
    document.body,
  );
}

export default function VocabularyPractice({
  words,
  all,
  scope,
  ready,
  onActiveChange,
}: {
  words: Word[];
  all: Word[];
  scope: string;
  ready: boolean;
  onActiveChange: (active: boolean) => void;
}) {
  const bi = useBi();
  const t = useT();
  const { value: saved, error: readError } = useLive(
    async () => ({
      progress: await db.vocabularyStudy.get(scope),
      reviews: await db.reviews.toArray(),
    }),
    [scope],
  );
  const [mode, setMode] = useState<Mode>('flashcards');
  const [queue, setQueue] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [sessionGroup, setSessionGroup] = useState('');
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  /** In "listen and spell", the Vietnamese meaning shows only after the learner asks for a hint. */
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [finished, setFinished] = useState(false);
  // What happened to each card this session, for the results board.
  const [results, setResults] = useState<{ word: Word; rating?: Rating }[]>([]);
  const saving = useRef(false);
  const started = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const answerInput = useRef<HTMLInputElement>(null);
  const answerBox = useRef<HTMLDivElement>(null);
  const chooser = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const groups = useMemo(() => studyGroups(words), [words]);
  const reviews = saved?.reviews;
  const progress = saved?.progress;
  const visited = useMemo(
    () => visitedWords(words, progress, reviews ?? []),
    [words, progress, reviews],
  );
  const selected = useMemo(
    () => selectedStudyGroup(words, progress, reviews ?? [], groups, visited),
    [words, progress, reviews, groups, visited],
  );
  const remaining = useMemo(
    () => selected?.words.filter((word) => !visited.has(word.id)) ?? [],
    [selected, visited],
  );
  const nextGroup = useMemo(
    () =>
      groups.find(
        (group) => group.id !== selected?.id && group.words.some((word) => !visited.has(word.id)),
      ),
    [groups, selected, visited],
  );
  const remembered = useMemo(
    () =>
      new Set(
        (reviews ?? []).filter((review) => review.repetitions > 0).map((review) => review.id),
      ),
    [reviews],
  );
  const groupSeenCounts = useMemo(
    () =>
      new Map(
        groups.map((group) => [
          group.id,
          group.words.reduce((n, word) => n + (visited.has(word.id) ? 1 : 0), 0),
        ]),
      ),
    [groups, visited],
  );
  const card = queue[index];
  const activeGroup = groups.find((group) => group.id === sessionGroup);
  const [, modeIcon, modeVi, modeEn] = modes.find(([value]) => value === mode) ?? modes[0];
  const matched =
    card &&
    (mode === 'choice'
      ? answer === card.id
      : answer.trim().toLowerCase() === card.word.toLowerCase());
  const options = card
    ? [
        card,
        ...all
          .filter((word) => word.id !== card.id && word.meaning !== card.meaning)
          .slice(index % 20, (index % 20) + 3),
      ].sort((a, b) => a.meaning.localeCompare(b.meaning))
    : [];
  useLayoutEffect(() => {
    // A session owns the screen from the first card to its results board.
    onActiveChange(!!card || finished);
    // Typing modes start in the answer box; the others start on the word so it is read out.
    if (answerInput.current) answerInput.current.focus();
    else heading.current?.focus();
    if (!card && finished) resultHeading.current?.focus();
    stopSpeech();
  }, [card, finished, onActiveChange]);
  useLayoutEffect(() => {
    // Once checked, the verdict and the answer are read out before the rating buttons.
    if (revealed) answerBox.current?.focus();
  }, [revealed]);
  useEffect(
    () => () => {
      onActiveChange(false);
      stopSpeech();
    },
    [onActiveChange],
  );

  async function run(action: () => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function start(groupId = selected?.id, replay = remaining.length === 0) {
    if (!groupId) return;
    void run(async () => {
      const next = await beginStudyGroup(scope, words, groupId, replay);
      if (!next.length) return;
      setQueue(next);
      setSessionGroup(groupId);
      setIndex(0);
      setAnswer('');
      setRevealed(false);
      setHint(false);
      setFinished(false);
      setResults([]);
      started.current = Date.now();
    });
  }
  function advance(rating?: Rating) {
    if (!card) return;
    void run(async () => {
      await advanceStudyWord(scope, sessionGroup, card, started.current, rating);
      setResults((list) => [...list, { word: card, rating }]);
      setIndex((value) => value + 1);
      setAnswer('');
      setRevealed(false);
      setHint(false);
      started.current = Date.now();
      if (index + 1 === queue.length) setFinished(true);
    });
  }
  /** Leaves the full screen for the group chooser; progress is already saved word by word. */
  function exit() {
    setQueue([]);
    setFinished(false);
    requestAnimationFrame(() => chooser.current?.focus());
  }
  useEffect(() => {
    if (!card && !finished) return;
    const onKey = (event: KeyboardEvent) => {
      if (busy) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        exit();
        return;
      }
      if (!card || typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
        // Space or Enter shows the answer, or checks a picked meaning.
        if (onControl(event.target)) return;
        if (mode === 'flashcards' || (mode === 'choice' && answer)) {
          event.preventDefault();
          setRevealed(true);
        }
      } else if (/^[1-4]$/.test(event.key)) {
        const slot = Number(event.key) - 1;
        if (!revealed) {
          // Before checking, 1–4 pick a meaning; after it, they rate the word.
          if (mode === 'choice' && options[slot]) setAnswer(options[slot].id);
          return;
        }
        const rating = ratings[slot];
        if (mode === 'flashcards' || matched || rating === 'again') advance(rating);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const notices = (
    <>
      {readError && <Notice error>{readError}</Notice>}
      {error && (
        <Notice error>
          {bi(
            'Chưa lưu được tiến độ. Hãy thử lại; thẻ hiện tại vẫn được giữ nguyên.',
            'Could not save progress. Please retry; your current card is unchanged.',
          )}
        </Notice>
      )}
    </>
  );
  /** The only control at the top: the way back, beside the group's progress. */
  const topBar = (done: number, total: number, count: string) => (
    <div className="focus-top">
      <button
        type="button"
        className="focus-back"
        disabled={busy}
        aria-label={bi('Quay lại, giữ tiến độ', 'Back, keep progress')}
        onClick={exit}
      >
        <SkillIcon skill="arrow" size={24} />
      </button>
      <div
        className="focus-track"
        role="progressbar"
        aria-label={bi('Tiến độ cụm từ', 'Group progress')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={bi(`${done}/${total} từ`, `${done} of ${total} words`)}
      >
        <span
          className="focus-fill"
          style={{ transform: `translateX(${(total ? done / total : 0) * 100 - 100}%)` }}
        />
      </div>
      <span className="focus-count" aria-hidden="true">
        {count}
      </span>
    </div>
  );

  const piles = (group: (typeof groups)[number]) => {
    const todo = group.words.filter((word) => !remembered.has(word.id));
    const done = group.words.filter((word) => remembered.has(word.id));
    return { todo, done };
  };

  if (card) {
    const total = activeGroup?.words.length ?? queue.length;
    const done = activeGroup?.words.filter((word) => visited.has(word.id)).length ?? index;
    const position = (activeGroup?.words.findIndex((word) => word.id === card.id) ?? index) + 1;
    const typed = mode === 'type' || mode === 'spell';
    const answered = mode === 'choice' ? !!answer : !!answer.trim();
    const wrong = revealed && mode !== 'flashcards' && !matched;
    const tone = !revealed
      ? 'idle'
      : mode === 'flashcards'
        ? 'neutral'
        : matched
          ? 'right'
          : 'wrong';
    const check = () => {
      if (answered) setRevealed(true);
    };
    const offered: readonly Rating[] = wrong ? ['again'] : ratings;
    return (
      <FocusLayer label={bi(`Luyện từ vựng: ${modeVi}`, `Vocabulary practice: ${modeEn}`)}>
        {topBar(done, total, `${position}/${total}`)}
        <div className="focus-body">
          <div className="focus-col" key={card.id}>
            {notices}
            <p className="focus-eyebrow">
              <span className="focus-mode">
                <SkillIcon skill={modeIcon} size={18} />
                {bi(modeVi, modeEn)}
              </span>
              <span className="focus-meta">
                {card.level} · {bi(topicVi[card.topic] ?? card.topic, card.topic)}
                {activeGroup && ` · ${bi('Cụm', 'Group')} ${activeGroup.number}`}
              </span>
            </p>
            <h2
              id="study-prompt"
              ref={heading}
              tabIndex={-1}
              className={mode === 'type' ? 'focus-prompt is-meaning' : 'focus-prompt'}
              lang={typed ? undefined : 'en'}
            >
              {mode === 'spell'
                ? bi('Gõ lại từ bạn nghe được', 'Type the word you hear')
                : mode === 'type'
                  ? card.meaning
                  : card.word}
            </h2>
            {mode === 'type' ? (
              <p className="focus-sub" id="study-definition" lang="en">
                {card.definition}
              </p>
            ) : mode === 'spell' ? (
              <div className="focus-listen">
                <SpeakButton text={card.word} compact />
                {!revealed && (
                  <button
                    type="button"
                    className="focus-hint-toggle"
                    aria-expanded={hint}
                    aria-controls="study-hint-meaning"
                    onClick={() => setHint((open) => !open)}
                  >
                    <SkillIcon skill="bulb" size={18} />
                    {hint ? bi('Ẩn gợi ý', 'Hide hint') : bi('Gợi ý', 'Hint')}
                  </button>
                )}
              </div>
            ) : (
              <div className="focus-sound">
                <span className="focus-ipa">{`${card.ipa ? `${card.ipa} · ` : ''}${card.pos}`}</span>
                <SpeakButton text={card.word} />
              </div>
            )}
            {mode === 'spell' && !revealed && hint && (
              <p className="focus-hint" id="study-hint-meaning">
                {bi('Nghĩa', 'Meaning')}: <strong>{card.meaning}</strong>
              </p>
            )}
            {mode === 'choice' && (
              <fieldset className="focus-choices" disabled={busy || revealed}>
                <legend className="sr-only">
                  {bi('Chọn nghĩa đúng của từ', 'Choose the meaning of the word')}
                </legend>
                {options.map((option, slot) => {
                  const state = !revealed
                    ? ''
                    : option.id === card.id
                      ? 'is-right'
                      : option.id === answer
                        ? 'is-wrong'
                        : 'is-dim';
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`focus-choice ${state}`}
                      aria-pressed={answer === option.id}
                      aria-keyshortcuts={String(slot + 1)}
                      onClick={() => setAnswer(option.id)}
                    >
                      <kbd className="focus-key" aria-hidden="true">
                        {slot + 1}
                      </kbd>
                      <span className="focus-choice-text">{option.meaning}</span>
                      {state === 'is-right' && (
                        <>
                          <SkillIcon skill="check" size={22} />
                          <span className="sr-only">{bi('Đáp án đúng', 'Correct answer')}</span>
                        </>
                      )}
                      {state === 'is-wrong' && (
                        <>
                          <SkillIcon skill="close" size={20} />
                          <span className="sr-only">{bi('Bạn đã chọn', 'Your choice')}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </fieldset>
            )}
            {typed && !revealed && (
              <form
                className="focus-answer"
                onSubmit={(event) => {
                  event.preventDefault();
                  check();
                }}
              >
                <label htmlFor="study-answer-input">{t('answer')}</label>
                <input
                  id="study-answer-input"
                  ref={answerInput}
                  className="focus-input"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  lang="en"
                  placeholder={bi('Gõ bằng tiếng Anh', 'Type in English')}
                  aria-describedby={
                    mode === 'type' ? 'study-prompt study-definition' : 'study-prompt'
                  }
                  disabled={busy}
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                />
              </form>
            )}
            {revealed && (
              <div ref={answerBox} tabIndex={-1} className={`focus-reveal is-${tone}`}>
                {mode !== 'flashcards' && (
                  <p className="sr-only">
                    {matched
                      ? t('correct')
                      : `${bi('Chưa đúng. Đáp án đúng', 'Not quite. Correct answer')}: ${
                          mode === 'choice' ? card.meaning : card.word
                        }`}
                  </p>
                )}
                {typed && !matched && (
                  <p className="focus-typed">
                    {bi('Bạn đã gõ', 'You typed')}: <span lang="en">{answer.trim()}</span>
                  </p>
                )}
                {/* In multiple choice the tiles already show the meaning in green. */}
                {mode !== 'choice' && (
                  <h3>
                    <span lang="en">{card.word}</span> — {card.meaning}
                  </h3>
                )}
                {mode !== 'type' && <p lang="en">{card.definition}</p>}
                {card.examples.map((example) => (
                  <p key={example} lang="en" className="focus-example">
                    <em>{example}</em>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className={`focus-foot is-${tone}`}>
          <div className="focus-foot-inner">
            {!revealed ? (
              <>
                <button
                  type="button"
                  className="focus-skip"
                  disabled={busy}
                  onClick={() => advance()}
                >
                  {bi('Bỏ qua', 'Skip')}
                </button>
                {mode === 'flashcards' ? (
                  <button
                    type="button"
                    className="primary focus-go"
                    disabled={busy}
                    aria-keyshortcuts="Space"
                    onClick={() => setRevealed(true)}
                  >
                    {t('reveal')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary focus-go"
                    disabled={busy || !answered}
                    aria-keyshortcuts="Enter"
                    onClick={check}
                  >
                    {t('check')}
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="focus-verdict" id="study-verdict">
                  {mode !== 'flashcards' && (
                    <span className="focus-verdict-icon" aria-hidden="true">
                      <SkillIcon skill={matched ? 'check' : 'close'} size={26} />
                    </span>
                  )}
                  <span className="focus-verdict-copy">
                    {mode === 'flashcards' ? (
                      <strong>
                        {bi('Bạn nhớ từ này tốt đến đâu?', 'How well did you remember?')}
                      </strong>
                    ) : matched ? (
                      <>
                        <strong>{t('correct')}</strong>
                        <span>
                          {bi('Bạn nhớ từ này tốt đến đâu?', 'How well did you remember?')}
                        </span>
                      </>
                    ) : (
                      <>
                        <strong>{bi('Chưa đúng', 'Not quite')}</strong>
                        <span>
                          {bi('Đáp án đúng', 'Correct answer')}:{' '}
                          {mode === 'choice' ? card.meaning : <span lang="en">{card.word}</span>}
                        </span>
                      </>
                    )}
                  </span>
                </p>
                <div
                  className={wrong ? 'focus-ratings single' : 'focus-ratings'}
                  role="group"
                  aria-labelledby="study-verdict"
                >
                  {offered.map((rating) => {
                    const slot = ratings.indexOf(rating);
                    return (
                      <button
                        key={rating}
                        type="button"
                        className={`rating ${rating}`}
                        aria-keyshortcuts={String(slot + 1)}
                        disabled={busy}
                        onClick={() => advance(rating)}
                      >
                        <kbd aria-hidden="true">{slot + 1}</kbd>
                        {t(rating)}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </FocusLayer>
    );
  }

  if (finished) {
    const strong = results.filter((r) => r.rating === 'good' || r.rating === 'easy').length;
    const weak = results.filter((r) => r.rating === 'again' || r.rating === 'hard').length;
    const skippedCount = results.filter((r) => !r.rating).length;
    const stats: [string, number, string][] = [
      [bi('Đã học', 'Studied'), results.length - skippedCount, 'studied'],
      [bi('Nhớ tốt', 'Remembered well'), strong, 'strong'],
      [bi('Cần ôn lại', 'Needs review'), weak, 'weak'],
      [bi('Bỏ qua', 'Skipped'), skippedCount, 'skipped'],
    ];
    const total = activeGroup?.words.length ?? results.length;
    return (
      <FocusLayer label={t('result')}>
        {topBar(total, total, `${total}/${total}`)}
        <div className="focus-body">
          <section className="focus-col study-result" aria-labelledby="study-result-title">
            {notices}
            <div className="study-result-head">
              <span className="study-result-emblem" aria-hidden="true">
                <SkillIcon skill="achievements" size={30} />
              </span>
              <div className="study-result-title">
                <h2 id="study-result-title" ref={resultHeading} tabIndex={-1}>
                  {t('result')}
                </h2>
                <p className="focus-meta">
                  {activeGroup && `${bi('Cụm', 'Group')} ${activeGroup.number} · `}
                  {bi(modeVi, modeEn)}
                </p>
              </div>
            </div>
            <dl className="study-result-stats">
              {stats.map(([label, value, tone]) => (
                <div key={tone} data-tone={tone}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {results.length > 0 && (
              <ul className="study-result-words" aria-label={bi('Từng từ', 'Each word')}>
                {results.map(({ word, rating }) => (
                  <li key={word.id} data-rating={rating ?? 'skipped'}>
                    <span lang="en">{word.word}</span>
                    <small>{rating ? t(rating) : bi('Bỏ qua', 'Skipped')}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="focus-foot">
          <div className="focus-foot-inner">
            <button type="button" className="primary focus-go" onClick={exit}>
              {bi('Hoàn thành', 'Done')}
            </button>
          </div>
        </div>
      </FocusLayer>
    );
  }

  const selectedPiles = selected ? piles(selected) : { todo: [], done: [] };
  return (
    <div className="vocabulary-study">
      {notices}
      <section className="panel study-chooser" aria-labelledby="study-title">
        <div className="panel-head">
          <h2 id="study-title" ref={chooser} tabIndex={-1}>
            <SkillIcon skill="cap" size={28} />
            <span>{bi('Chọn cụm từ để học', 'Choose a word group')}</span>
          </h2>
          {selected && (
            <span className="study-count">
              <SkillIcon skill="chart" size={18} />
              {bi(
                `${groups.length} cụm · tối đa 20 từ`,
                `${groups.length} groups · up to 20 words`,
              )}
            </span>
          )}
        </div>
        {selected ? (
          <>
            <div
              className="station-line"
              role="radiogroup"
              aria-label={bi('Cụm từ vựng', 'Word group')}
            >
              {groups.map((group) => {
                const seen = groupSeenCounts.get(group.id) ?? 0;
                const state = seen === group.words.length ? 'done' : seen > 0 ? 'started' : 'fresh';
                return (
                  <button
                    key={group.id}
                    role="radio"
                    aria-checked={group.id === selected.id}
                    aria-label={bi(
                      `Cụm ${group.number}, ${seen}/${group.words.length} đã đi qua`,
                      `Group ${group.number}, ${seen}/${group.words.length} visited`,
                    )}
                    className={`station ${state}`}
                    disabled={busy || !ready || !saved}
                    onClick={() =>
                      void run(async () => {
                        await selectStudyGroup(scope, words, group.id);
                        setFinished(false);
                      })
                    }
                  >
                    <span className="station-dot" aria-hidden="true" />
                    <span className="station-name">
                      {bi('Cụm', 'Group')} {group.number}
                    </span>
                    <small>
                      {seen}/{group.words.length}
                    </small>
                  </button>
                );
              })}
            </div>

            <div className="diptych">
              <section className="pile todo" aria-labelledby="pile-todo">
                <h3 id="pile-todo">
                  <SkillIcon skill="reading" size={22} />
                  {bi('Cần học', 'To learn')} <span>{selectedPiles.todo.length}</span>
                </h3>
                {selectedPiles.todo.length ? (
                  <ul>
                    {selectedPiles.todo.map((word) => (
                      <li
                        key={word.id}
                        lang="en"
                        className={visited.has(word.id) ? 'seen' : undefined}
                      >
                        {word.word}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">
                    {bi('Bạn đã nhớ hết cụm này.', 'You remember this whole group.')}
                  </p>
                )}
              </section>
              <section className="pile done" aria-labelledby="pile-done">
                <h3 id="pile-done">
                  <span className="pile-tick" aria-hidden="true">
                    <SkillIcon skill="check" size={16} />
                  </span>
                  {bi('Đã nhớ', 'Remembered')} <span>{selectedPiles.done.length}</span>
                </h3>
                {selectedPiles.done.length ? (
                  <ul>
                    {selectedPiles.done.map((word) => (
                      <li key={word.id} lang="en">
                        {word.word}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">
                    {bi(
                      'Từ chọn “Nhớ được” hoặc “Dễ” sẽ chuyển sang đây.',
                      'Words you rate Good or Easy move here.',
                    )}
                  </p>
                )}
              </section>
            </div>

            <div
              className="mode-tiles"
              role="radiogroup"
              aria-label={bi('Cách luyện tập', 'Practice mode')}
            >
              {modes.map(([value, icon, vi, en]) => (
                <button
                  key={value}
                  role="radio"
                  aria-checked={mode === value}
                  disabled={busy}
                  onClick={() => setMode(value)}
                >
                  <SkillIcon skill={icon} size={22} />
                  {bi(vi, en)}
                </button>
              ))}
            </div>

            <div className="study-start">
              <button
                className="primary"
                disabled={busy || !ready || !saved || !!readError}
                onClick={() => start()}
              >
                <SkillIcon skill="check" size={20} />
                {remaining.length
                  ? bi(
                      `Bắt đầu luyện tập · còn ${remaining.length} từ →`,
                      `Start practice · ${remaining.length} left →`,
                    )
                  : bi('Ôn lại cụm này →', 'Review this group →')}
              </button>
              {nextGroup && (
                <button
                  disabled={busy || !ready || !saved}
                  onClick={() => start(nextGroup.id, false)}
                >
                  <SkillIcon skill="cap" size={20} />
                  {bi('Học cụm tiếp theo →', 'Study next group →')}
                </button>
              )}
            </div>
          </>
        ) : (
          <p>
            {bi(
              'Chưa có từ trong bộ lọc này. Hãy chọn chủ đề hoặc trình độ khác.',
              'No words match these filters. Choose another topic or level.',
            )}
          </p>
        )}
      </section>
    </div>
  );
}
