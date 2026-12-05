import { LessonBrowser, byLevel, useLessonParam } from '../../components/LessonBrowser';
import { nextLesson } from '../../services/lessonNavigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { listenings, dictations } from '../../data/content';
import type { ListeningLesson } from '../../data/schema';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import { useT, useBi } from '../../i18n';
import { PageTitle, Notice, useFiltered } from '../../components/shared';
import {
  QuestionFoot,
  QuestionReview,
  QuestionStep,
  isCorrect,
  scoreOf,
  useQuestionRun,
} from '../../components/Questions';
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
import { DictionaryText } from '../../components/DictionaryText';
import { WordDiff } from '../../components/WordDiff';
import { alignWords } from '../../services/diff';
import { speakLines, stopSpeech } from '../../services/speech';
import { logAttempt } from '../../services/storage';
import '../../styles/listening.css';
function AudioPlayer({
  lines,
  reveal,
}: {
  lines: { speaker: string; text: string }[];
  reveal: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState('');
  const sentences = lines.flatMap((line) =>
    (line.text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [line.text]).map((text) => ({
      speaker: line.speaker,
      text: text.trim(),
    })),
  );
  useEffect(() => () => stopSpeech(), []);
  const play = (items: typeof lines) =>
    speakLines(
      items,
      { ...settings, rate: settings.rate * speed },
      () =>
        setError(
          bi(
            'Không phát được âm thanh. Kiểm tra giọng đọc hoặc thử trình duyệt khác.',
            'Audio unavailable. Check installed voices or try another browser.',
          ),
        ),
      [...new Set(lines.map((line) => line.speaker))],
    );
  return (
    <div className="audio-player">
      <div className="audio-main">
        <button className="primary audio-play" onClick={() => play(sentences)}>
          <SkillIcon skill="play" size={20} />
          {bi('Nghe cả bài', 'Play all')}
        </button>
        <button
          className="audio-stop"
          onClick={stopSpeech}
          aria-label={t('stop')}
          title={t('stop')}
        >
          <SkillIcon skill="stop" size={16} />
        </button>
        <div
          className="audio-speed"
          role="group"
          aria-label={bi('Tốc độ bài nghe', 'Playback speed')}
        >
          {[0.75, 1, 1.25].map((n) => (
            <button key={n} type="button" aria-pressed={speed === n} onClick={() => setSpeed(n)}>
              {n}×
            </button>
          ))}
        </div>
      </div>
      {sentences.length > 1 && (
        <div className="audio-lines">
          <p className="muted">{bi('Nghe lại từng câu', 'Replay a sentence')}</p>
          <div className="audio-line-buttons">
            {sentences.map((line, i) => (
              <button
                key={i}
                onClick={() => play([line])}
                aria-label={`${bi('Nghe câu', 'Play sentence')} ${i + 1}`}
              >
                {i + 1}
                {reveal ? ` · ${line.speaker}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <Notice error>{error}</Notice>}
    </div>
  );
}
/* Decorative sound wave behind the player card; the heights are fixed so it never changes between renders. */
const WAVE = Array.from({ length: 48 }, (_, i) =>
  Math.round(14 + 40 * Math.abs(Math.sin(i * 0.52) * Math.cos(i * 0.17 + 1)) + (i % 5) * 3),
);
function Waveform() {
  return (
    <svg
      className="listening-wave"
      viewBox="0 0 480 120"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {WAVE.map((h, i) => (
        <rect key={i} x={i * 10 + 2} y={60 - h / 2} width="5" height={h} rx="2.5" />
      ))}
    </svg>
  );
}
/**
 * A listening lesson on the full screen: the player stays on the left, the questions on the right.
 * The learner answers them all, then checks the whole set at once; the transcript opens with the
 * result (or at once, if the settings say so).
 */
function ListeningSession({
  lesson,
  onBack,
  onContinue,
  hasNext,
}: {
  lesson: ListeningLesson;
  onBack: () => void;
  onContinue: () => void;
  hasNext: boolean;
}) {
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const [saveFailed, setSaveFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const run = useQuestionRun(lesson.questions, {
    onLeave: onBack,
    onFinish: (answers, started) => {
      setSaveFailed(false);
      logAttempt('listening', scoreOf(lesson.questions, answers), started, lesson.title).catch(() =>
        setSaveFailed(true),
      );
    },
  });
  // The lesson opens on its player; the board on its result.
  useLayoutEffect(() => title.current?.focus(), []);
  useLayoutEffect(() => {
    if (run.done) resultHeading.current?.focus();
  }, [run.done]);

  const reveal = run.done || settings.transcript;
  const total = lesson.questions.length;
  const correct = lesson.questions.filter((q) => isCorrect(q, run.answers[q.id] ?? '')).length;
  return (
    <FocusLayer
      label={bi(`Bài nghe: ${lesson.title}`, `Listening: ${lesson.title}`)}
      skill="listening"
    >
      <FocusTop
        onBack={onBack}
        label={bi('Tiến độ bài nghe', 'Listening progress')}
        done={run.answered}
        total={total}
        valueText={bi(
          `Đã trả lời ${run.answered}/${total} câu`,
          `${run.answered} of ${total} answered`,
        )}
        count={`${Math.min(run.index + 1, total)}/${total}`}
      />
      <div className="focus-body is-split">
        <div className="focus-split">
          <div className="focus-pane">
            <section className="focus-sheet listening-card" aria-labelledby="listening-title">
              <Waveform />
              <div className="listening-card-head">
                <span className="listening-card-icon" aria-hidden="true">
                  <SkillIcon skill="listening" size={22} />
                </span>
                <div>
                  <h2 id="listening-title" ref={title} tabIndex={-1} lang="en">
                    {lesson.title}
                  </h2>
                  <small>
                    {lesson.level} · {lesson.topic} · {lesson.lines.length}{' '}
                    {bi('lượt nói', 'speaking turns')} · {settings.accent}
                  </small>
                </div>
              </div>
              <AudioPlayer lines={lesson.lines} reveal={reveal} />
              {!reveal && (
                <p className="listening-lock">
                  <SkillIcon skill="lock" size={18} />
                  {bi(
                    'Bản chép lời sẽ mở khi bạn làm xong các câu hỏi.',
                    'The transcript opens once you finish the questions.',
                  )}
                </p>
              )}
            </section>
            {reveal && (
              <section className="focus-sheet" aria-labelledby="listening-transcript">
                <h2 id="listening-transcript">{bi('Bản chép lời', 'Transcript')}</h2>
                {lesson.lines.map((line, i) => (
                  <div className="transcript-line" key={i}>
                    <strong>{line.speaker}</strong>
                    <DictionaryText text={line.text} />
                  </div>
                ))}
              </section>
            )}
          </div>
          <div className="focus-pane">
            {run.done ? (
              <section className="focus-col study-result" aria-labelledby="listening-result">
                <FocusResultHead
                  id="listening-result"
                  headingRef={resultHeading}
                  title={`${bi('Kết quả', 'Result')}: ${correct} / ${total}`}
                  meta={`${lesson.level} · ${lesson.topic}`}
                />
                <FocusStats
                  items={[
                    {
                      label: bi('Điểm', 'Score'),
                      value: `${scoreOf(lesson.questions, run.answers)}%`,
                      tone: 'primary',
                    },
                    { label: bi('Đúng', 'Right'), value: correct, tone: 'success' },
                    {
                      label: bi('Sai', 'Wrong'),
                      value: total - correct,
                      tone: total - correct ? 'danger' : undefined,
                    },
                  ]}
                />
                <QuestionReview questions={lesson.questions} answers={run.answers} />
                {saveFailed && (
                  <Notice error>
                    {bi(
                      'Không lưu được kết quả. Bài làm vẫn hiện ở đây; hãy thử làm lại.',
                      'Could not save the result. It stays here; try the lesson again.',
                    )}
                  </Notice>
                )}
              </section>
            ) : (
              <QuestionStep run={run} skill="listening" />
            )}
          </div>
        </div>
      </div>
      {run.done ? (
        <FocusFoot>
          <button
            type="button"
            className="focus-alt"
            onClick={() => {
              setSaveFailed(false);
              run.restart();
            }}
          >
            {bi('Làm lại', 'Try again')}
          </button>
          <button
            type="button"
            className="primary focus-go"
            onClick={hasNext ? onContinue : onBack}
          >
            {hasNext ? bi('Bài tiếp theo', 'Next lesson') : bi('Hoàn thành', 'Done')}
          </button>
        </FocusFoot>
      ) : (
        <QuestionFoot run={run} />
      )}
    </FocusLayer>
  );
}

/** Dictation: hear one sentence, write it down, then see each word marked against the original. */
function DictationSession({
  item,
  onBack,
  onContinue,
  hasNext,
}: {
  item: (typeof dictations)[number];
  onBack: () => void;
  onContinue: () => void;
  hasNext: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const [answer, setAnswer] = useState('');
  const [score, setScore] = useState<number>();
  const [saveFailed, setSaveFailed] = useState(false);
  const [start] = useState(Date.now);
  const heading = useRef<HTMLHeadingElement>(null);
  const reveal = useRef<HTMLDivElement>(null);
  const checked = score !== undefined;
  const words = item.text.split(/\s+/).length;
  const goOn = hasNext ? onContinue : onBack;

  /** Marks the sentence and saves the score once. */
  function check() {
    if (checked || !answer.trim()) return;
    const result = alignWords(item.text, answer).score;
    setScore(result);
    logAttempt('listening', result, start, `Dictation ${item.id}`).catch(() => setSaveFailed(true));
  }

  useLayoutEffect(() => {
    if (checked) reveal.current?.focus();
    else heading.current?.focus();
  }, [checked]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Keys typed into the sentence stay there, so Esc never throws a written answer away.
      if (event.isComposing || inField(event.target) || withModifier(event)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onBack();
      } else if (event.key === 'Enter' && checked && !onControl(event.target)) {
        event.preventDefault();
        goOn();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tone = !checked ? 'idle' : score >= 80 ? 'right' : 'wrong';
  return (
    <FocusLayer label={bi('Nghe và chép lại', 'Listen and write')} skill="listening">
      <FocusTop
        onBack={onBack}
        label={bi('Tiến độ câu chép', 'Dictation progress')}
        done={checked ? 1 : 0}
        total={1}
        valueText={checked ? bi('Đã chấm', 'Checked') : bi('Chưa chấm', 'Not checked yet')}
        count={checked ? '1/1' : '0/1'}
      />
      <div className="focus-body">
        <div className="focus-col">
          <p className="focus-eyebrow">
            <span className="focus-mode">
              <SkillIcon skill="listening" size={18} />
              {bi('Chép chính tả', 'Dictation')}
            </span>
            <span className="focus-meta">
              {item.level} · {item.topic} · {words} {bi('từ', 'words')}
            </span>
          </p>
          <h2 id="dictation-prompt" ref={heading} tabIndex={-1} className="focus-question">
            {bi('Nghe rồi chép lại đúng câu bạn nghe được', 'Listen, then write the sentence down')}
          </h2>
          <section className="focus-sheet listening-card" aria-label={bi('Bài nghe', 'Audio')}>
            <Waveform />
            <AudioPlayer
              lines={[{ speaker: 'Narrator', text: item.text }]}
              reveal={checked || settings.transcript}
            />
          </section>
          {settings.transcript && !checked && <DictionaryText text={item.text} />}
          <form
            className="focus-editor"
            onSubmit={(event) => {
              event.preventDefault();
              check();
            }}
          >
            <div className="focus-editor-head">
              <label htmlFor="dictation-answer">
                <strong>{t('answer')}</strong>
              </label>
              <span className="focus-meta">
                {bi(
                  'Enter để kiểm tra · Shift+Enter xuống dòng',
                  'Enter checks · Shift+Enter adds a line',
                )}
              </span>
            </div>
            <textarea
              id="dictation-answer"
              className="focus-textarea is-short"
              lang="en"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              maxLength={3000}
              aria-describedby="dictation-prompt"
              value={answer}
              disabled={checked}
              onChange={(event) => setAnswer(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  check();
                }
              }}
            />
          </form>
          {checked && (
            <div ref={reveal} tabIndex={-1} className="focus-reveal-group">
              <WordDiff target={item.text} actual={answer} />
              <div className={`focus-reveal is-${tone}`}>
                <p className="focus-reveal-label">{bi('Câu gốc', 'The sentence')}</p>
                <DictionaryText text={item.text} />
              </div>
            </div>
          )}
          {saveFailed && (
            <Notice error>
              {bi(
                'Không lưu được kết quả. Bài làm vẫn hiện ở đây.',
                'Could not save the result. It stays here.',
              )}
            </Notice>
          )}
        </div>
      </div>
      <FocusFoot tone={tone}>
        {!checked ? (
          <>
            <p className="focus-status">
              {bi(
                'Nghe bao nhiêu lần cũng được, rồi chép lại.',
                'Play it as often as you like, then write it down.',
              )}
            </p>
            <button
              type="button"
              className="primary focus-go"
              disabled={!answer.trim()}
              aria-keyshortcuts="Enter"
              onClick={check}
            >
              {t('check')}
            </button>
          </>
        ) : (
          <>
            <FocusVerdict
              tone={tone}
              title={
                score === 100 ? bi('Chính xác!', 'Correct!') : `${bi('Đúng', 'Accuracy')} ${score}%`
              }
              detail={
                score === 100
                  ? undefined
                  : bi(
                      'Xem các từ được đánh dấu rồi nghe lại.',
                      'Look at the marked words, then listen again.',
                    )
              }
            />
            <button
              type="button"
              className="primary focus-go"
              aria-keyshortcuts="Enter"
              onClick={goOn}
            >
              {hasNext ? bi('Câu tiếp theo', 'Next sentence') : bi('Hoàn thành', 'Done')}
            </button>
          </>
        )}
      </FocusFoot>
    </FocusLayer>
  );
}
export default function Listening() {
  const t = useT();
  const bi = useBi();
  const refresh = useApp((s) => s.refresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allLessons = useMemo(() => byLevel(listenings), [refresh]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allSentences = useMemo(() => byLevel(dictations), [refresh]);
  const lessons = useFiltered(allLessons);
  const sentences = useFiltered(allSentences);
  const dictationLessons = useMemo(
    () => allSentences.map((d, i) => ({ ...d, title: `${bi('Câu', 'Sentence')} ${i + 1}` })),
    [allSentences, bi],
  );
  const [tab, setTab] = useState('lessons');
  const [active, setActive] = useLessonParam(allLessons);
  const [dictation, setDictation] = useState<(typeof dictations)[number]>();
  if (active)
    return (
      <ListeningSession
        key={active.id}
        lesson={active}
        onBack={() => setActive(undefined)}
        onContinue={() => setActive(nextLesson(lessons, active))}
        hasNext={!!nextLesson(lessons, active)}
      />
    );
  if (dictation)
    return (
      <DictationSession
        key={dictation.id}
        item={dictation}
        onBack={() => setDictation(undefined)}
        onContinue={() => setDictation(nextLesson(sentences, dictation))}
        hasNext={!!nextLesson(sentences, dictation)}
      />
    );
  return (
    <>
      <PageTitle title={t('listening')} />
      <div className="tabs">
        <button aria-pressed={tab === 'lessons'} onClick={() => setTab('lessons')}>
          {bi('Hội thoại & bài nói', 'Dialogues & talks')}
        </button>
        <button aria-pressed={tab === 'dictation'} onClick={() => setTab('dictation')}>
          {bi('Chép chính tả', 'Dictation')}
        </button>
      </div>
      {tab === 'lessons' ? (
        <LessonBrowser
          skill="listening"
          all={allLessons}
          onOpen={setActive}
          describe={(l) => ({
            meta: `${l.lines.length} ${bi('lượt nói', 'speaking turns')} · ${l.questions.length} ${bi('câu hỏi', 'questions')}`,
          })}
        />
      ) : (
        <LessonBrowser
          skill="listening"
          all={dictationLessons}
          onOpen={(d) => setDictation(dictations.find((x) => x.id === d.id))}
          keyOf={(d) => `Dictation ${d.id}`}
          describe={(d) => ({ meta: `${d.text.split(/\s+/).length} ${bi('từ', 'words')}` })}
        />
      )}
    </>
  );
}
