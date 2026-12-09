import {
  LessonBrowser,
  byLevel,
  countDone,
  useBestScores,
  useLessonParam,
} from '../../components/LessonBrowser';
import { SkillBanner } from '../../components/SkillBanner';
import { nextLesson } from '../../services/lessonNavigation';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import SlotAnswerBox from '../../components/SlotAnswerBox';
import { WordDiff } from '../../components/WordDiff';
import { alignWords } from '../../services/diff';
import { evidenceSegments } from '../../services/evidence';
import {
  createListeningPlayer,
  splitSentences,
  type Casting,
  type CastMember,
  type ListeningPlayer,
  type PlayerState,
} from '../../services/listeningPlayer';
import { evidenceLine, type ListeningSpeaker } from '../../data/schema';
import { logAttempt } from '../../services/storage';
import '../../styles/listening.css';

/** Playback speeds on top of the reading speed in Settings. */
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

/** "Microsoft Zira - English (United States)" → "Zira"; "Microsoft Aria Online (Natural) - …" → "Aria (Natural)". */
const voiceLabel = (voice: SpeechSynthesisVoice) =>
  voice.name
    .replace(/^(Microsoft|Google)\s+/, '')
    .replace(/\s*-\s*English.*$/, '')
    .replace(/\s+Online \(Natural\)/, ' (Natural)')
    .trim();

/**
 * True once the device has listed its voices, or has had a moment to: Chrome lists them a beat after the first ask,
 * and a notice about missing voices must not flash while the list is on its way.
 */
function useVoicesReady() {
  const [ready, setReady] = useState(
    () => typeof window === 'undefined' || !('speechSynthesis' in window),
  );
  const [, setRevision] = useState(0);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const update = () => {
      setRevision((n) => n + 1);
      if (synth.getVoices().length) setReady(true);
    };
    update();
    synth.addEventListener?.('voiceschanged', update);
    const timer = setTimeout(() => setReady(true), 1500);
    return () => {
      synth.removeEventListener?.('voiceschanged', update);
      clearTimeout(timer);
    };
  }, []);
  return ready;
}

/**
 * The player for one lesson: play, pause and resume from the start of the sentence it stopped in; a speed that
 * applies at once; each sentence on its own key; every speaker in a voice of their gender where the device has one.
 */
function AudioPlayer({
  lines,
  speakers,
  reveal,
}: {
  lines: { speaker: string; text: string }[];
  speakers?: ListeningSpeaker[];
  reveal: boolean;
}) {
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const [speed, setSpeed] = useState(1);
  const rate = settings.rate * speed;
  const rateNow = useRef(rate);
  rateNow.current = rate;
  // The dictation passes a new array each render; the content decides when the lesson changed.
  const script = JSON.stringify([lines, speakers]);
  const { sentences, cast } = useMemo(() => {
    const [l, s] = JSON.parse(script) as [typeof lines, ListeningSpeaker[] | undefined];
    const named: CastMember[] =
      s ?? [...new Set(l.map((line) => line.speaker.trim()))].map((name) => ({ name }));
    return { sentences: splitSentences(l), cast: named };
  }, [script]);
  const [player, setPlayer] = useState<ListeningPlayer>();
  const [state, setState] = useState<PlayerState>({
    status: 'idle',
    index: 0,
    single: false,
    failed: false,
  });
  // Made in an effect, so a remount (Strict Mode, another lesson) never keeps talking.
  useEffect(() => {
    const made = createListeningPlayer({
      sentences,
      speakers: cast,
      accent: settings.accent,
      rate: rateNow.current,
      onChange: setState,
    });
    setPlayer(made);
    setState(made.state);
    return () => made.dispose();
  }, [sentences, cast, settings.accent]);
  useEffect(() => player?.setRate(rate), [player, rate]);
  const voicesReady = useVoicesReady();
  const whereId = useId();
  // Without speech at all there is nothing to cast: pressing play says so (state.failed) instead.
  const speechOn = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const casting: Map<string, Casting> = player?.cast() ?? new Map();
  const total = sentences.length;
  const at = Math.min(state.index, Math.max(total - 1, 0)) + 1;
  const { status } = state;

  const genderWord = (name: string) => {
    const gender = cast.find((c) => c.name === name)?.gender;
    return gender ? (gender === 'female' ? bi('nữ', 'female') : bi('nam', 'male')) : '';
  };
  // A fallback is said plainly: which voice the device lacks and what was done instead.
  const lacking = new Set(
    [...casting.entries()]
      .filter(([, c]) => c.match === 'pitch' || c.match === 'none')
      .map(([name]) => cast.find((c) => c.name === name)?.gender)
      .filter(Boolean),
  );
  const noEnglish = [...casting.values()].some((c) => c.match === 'none');
  const missing = [...lacking].map((g) =>
    g === 'female' ? bi('nữ', 'female') : bi('nam', 'male'),
  );

  const label =
    status === 'playing'
      ? bi('Tạm dừng', 'Pause')
      : status === 'paused'
        ? bi('Tiếp tục', 'Resume')
        : status === 'ended'
          ? bi('Nghe lại', 'Play again')
          : bi('Nghe cả bài', 'Play all');
  const icon = status === 'playing' ? 'pause' : status === 'ended' ? 'restart' : 'play';
  const where =
    status === 'playing'
      ? state.single
        ? bi(`Đang nghe lại câu ${at}`, `Replaying sentence ${at}`)
        : bi(`Đang đọc câu ${at}/${total}`, `Sentence ${at} of ${total}`)
      : status === 'paused'
        ? bi(
            `Đã dừng ở câu ${at}/${total}. Tiếp tục sẽ đọc lại từ đầu câu này.`,
            `Paused at sentence ${at} of ${total}. Resume reads it again from its start.`,
          )
        : status === 'ended'
          ? bi(`Đã nghe hết ${total} câu.`, `All ${total} sentences played.`)
          : bi(`${total} câu`, `${total} sentences`);
  const speedText = (n: number) =>
    `${n.toLocaleString(settings.language === 'vi' ? 'vi-VN' : 'en-US')}×`;

  return (
    <div className="audio-player">
      <div className="audio-main">
        <button
          type="button"
          className="primary audio-play"
          aria-describedby={whereId}
          onClick={() => player?.toggle()}
        >
          <SkillIcon skill={icon} size={20} />
          {label}
        </button>
        <button
          type="button"
          className="audio-restart"
          disabled={status === 'idle'}
          onClick={() => player?.restart()}
          aria-label={bi('Nghe lại từ đầu bài', 'Start again from the beginning')}
          title={bi('Nghe lại từ đầu bài', 'Start again from the beginning')}
        >
          <SkillIcon skill="restart" size={18} />
        </button>
        <div
          className="audio-speed"
          role="group"
          aria-label={bi('Tốc độ bài nghe', 'Playback speed')}
        >
          {SPEEDS.map((n) => (
            <button key={n} type="button" aria-pressed={speed === n} onClick={() => setSpeed(n)}>
              {speedText(n)}
            </button>
          ))}
        </div>
        <p className="audio-where" id={whereId}>
          {where}
        </p>
      </div>
      {total > 1 && (
        <div className="audio-lines">
          <p className="muted">{bi('Nghe lại từng câu', 'Replay a sentence')}</p>
          <div className="audio-line-buttons">
            {sentences.map((sentence, i) => (
              <button
                key={i}
                type="button"
                aria-current={status === 'playing' && state.index === i ? 'true' : undefined}
                onClick={() => player?.playSentence(i)}
                aria-label={`${bi('Nghe câu', 'Play sentence')} ${i + 1}${reveal ? ` · ${sentence.speaker}` : ''}`}
              >
                {i + 1}
                {reveal ? ` · ${sentence.speaker}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      {reveal && speechOn && voicesReady && casting.size > 0 && (
        <p className="audio-cast">
          <span>{bi('Giọng đọc', 'Voices')}:</span>{' '}
          {[...casting.entries()].map(([name, c], i) => (
            <span key={name}>
              {i > 0 && ' · '}
              <strong lang="en">{name}</strong>
              {genderWord(name) && ` (${genderWord(name)})`}
              {c.voice ? ` ${voiceLabel(c.voice)}` : ''}
              {c.match === 'shared' && ` ${bi('khác cao độ', 'other pitch')}`}
            </span>
          ))}
        </p>
      )}
      {speechOn && voicesReady && (noEnglish || missing.length > 0) && (
        <Notice>
          {noEnglish
            ? bi(
                'Máy này chưa có giọng đọc tiếng Anh, nên trình duyệt đọc bằng giọng mặc định; giọng nam được hạ cao độ, giọng nữ được nâng cao độ.',
                'This device has no English voice, so the browser reads with its default voice, pitched lower for men and higher for women.',
              )
            : bi(
                `Máy này chưa có giọng ${missing.join(' và ')} tiếng Anh, nên vai đó được đọc bằng giọng khác và đổi cao độ. Cài thêm giọng đọc tiếng Anh (Windows: Cài đặt › Thời gian và ngôn ngữ › Giọng nói) để nghe tự nhiên hơn.`,
                `This device has no ${missing.join(' or ')} English voice, so those speakers are read in another voice at a different pitch. Add English voices (Windows: Settings › Time & language › Speech) for a natural sound.`,
              )}
        </Notice>
      )}
      {state.failed && (
        <Notice error>
          {bi(
            'Không phát được âm thanh. Kiểm tra giọng đọc của máy hoặc thử trình duyệt khác.',
            'Audio unavailable. Check the voices installed on this device or try another browser.',
          )}
        </Notice>
      )}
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
  /** After the check, each line's own answers: the quote stored with the question, its number, right or wrong. */
  const marksOn = (line: number) =>
    run.done
      ? lesson.questions.flatMap((q, n) =>
          evidenceLine(lesson.lines, q.evidence) === line
            ? [
                {
                  text: q.evidence,
                  mark: { n: n + 1, right: isCorrect(q, run.answers[q.id] ?? '') },
                },
              ]
            : [],
        )
      : [];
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
              <AudioPlayer lines={lesson.lines} speakers={lesson.speakers} reveal={reveal} />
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
                {lesson.lines.map((line, i) => {
                  const marks = marksOn(i);
                  return (
                    <div className="transcript-line" key={i}>
                      <strong>{line.speaker}</strong>
                      <DictionaryText
                        text={line.text}
                        segments={
                          marks.length
                            ? evidenceSegments(line.text, marks, { whole: false })
                            : undefined
                        }
                      />
                    </div>
                  );
                })}
                {run.done && (
                  <p className="evidence-legend muted">
                    {bi(
                      'Chữ in đậm là chỗ bài nghe nói ra đáp án đúng; số đi kèm là câu hỏi (xanh: bạn trả lời đúng, cam: chưa đúng).',
                      'Bold text is where the recording gives the right answer; the number is the question (green: you got it, amber: not yet).',
                    )}
                  </p>
                )}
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
  const [cursor, setCursor] = useState<number | null>(null);
  const [allSelected, setAllSelected] = useState(false);
  const [hint, setHint] = useState(false);
  const [score, setScore] = useState<number>();
  const [saveFailed, setSaveFailed] = useState(false);
  const [start] = useState(Date.now);
  const heading = useRef<HTMLHeadingElement>(null);
  const slotInput = useRef<HTMLTextAreaElement>(null);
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
      } else if (event.key === 'Enter' && !onControl(event.target)) {
        if (!checked && !event.shiftKey && answer.trim()) {
          event.preventDefault();
          check();
        } else if (checked) {
          event.preventDefault();
          goOn();
        }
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
          {!checked && (
            <div className="focus-sound">
              <button
                type="button"
                className="focus-hint-toggle"
                aria-expanded={hint}
                aria-controls="dictation-answer"
                onClick={() => setHint((open) => !open)}
              >
                <SkillIcon skill="bulb" size={18} />
                {hint ? bi('Ẩn gợi ý', 'Hide hint') : bi('Gợi ý', 'Hint')}
              </button>
              <span className="focus-meta">
                {bi(
                  'Enter để kiểm tra · Shift+Enter xuống dòng',
                  'Enter checks · Shift+Enter adds a line',
                )}
              </span>
            </div>
          )}
          {hint ? (
            <SlotAnswerBox
              id="dictation-answer"
              target={item.text}
              value={answer}
              cursor={cursor}
              allSelected={allSelected}
              checked={checked}
              revealFirstLetter={false}
              language="en"
              label={<strong>{t('answer')}</strong>}
              placeholder={bi('Gõ lại câu bạn nghe được…', 'Type what you hear…')}
              describedBy="dictation-prompt"
              maskId="dictation-slot-mask"
              disabled={checked}
              inputRef={slotInput}
              onChangeValue={(next, nextCursor) => {
                setAnswer(next);
                setCursor(nextCursor);
                setAllSelected(false);
              }}
              onCursorChange={(nextCursor, selectedAll) => {
                setCursor(nextCursor);
                setAllSelected(selectedAll);
              }}
              onEnter={check}
            />
          ) : (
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
          )}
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
  const best = useBestScores('listening');
  const lessonDone = useMemo(() => countDone(allLessons, best, (l) => l.title), [allLessons, best]);
  const dictationDone = useMemo(
    () => countDone(dictationLessons, best, (d) => `Dictation ${d.id}`),
    [dictationLessons, best],
  );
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
  const activeTotal = tab === 'lessons' ? allLessons.length : dictationLessons.length;
  const activeDone = tab === 'lessons' ? lessonDone : dictationDone;
  return (
    <>
      <PageTitle title={t('listening')} />
      <SkillBanner
        skill="listening"
        icon="listening"
        eyebrow={bi('Phòng luyện nghe đa giọng đọc', 'Audio & Dictation Studio')}
        title={bi(
          'Nghe hội thoại tự nhiên theo tốc độ riêng và chép chính tả từng câu',
          'Train listening with adjustable-speed dialogues and sentence dictation',
        )}
        description={bi(
          'Nghe lại từng câu, xem gợi ý mặt chữ hoặc đối chiếu từng từ chính xác theo ngữ điệu Anh–Mỹ.',
          'Replay individual turns, reveal letter-slot hints, and compare transcripts word by word.',
        )}
        totalLabel={
          tab === 'lessons' ? bi('Bài nghe', 'Audio lessons') : bi('Câu chép', 'Sentences')
        }
        total={activeTotal}
        done={activeDone}
      />
      <div className="tabs">
        <button aria-pressed={tab === 'lessons'} onClick={() => setTab('lessons')}>
          <SkillIcon skill="listening" size={18} />
          {bi('Hội thoại & bài nói', 'Dialogues & talks')}
        </button>
        <button aria-pressed={tab === 'dictation'} onClick={() => setTab('dictation')}>
          <SkillIcon skill="writing" size={18} />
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
