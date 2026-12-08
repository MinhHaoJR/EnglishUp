import { useCallback, useEffect, useRef, useState } from 'react';
import { FocusFoot, FocusLayer, FocusTop } from '../../components/StudyFocus';
import SkillIcon from '../../components/SkillIcon';
import type { VstepExam } from '../../data/schema';
import { useBi } from '../../i18n';
import { countWords } from '../../services/feedback';
import { recognitionClass } from '../../services/transcriber';
import {
  logVstepAttempt,
  SECTION_MINUTES,
  VSTEP_SKILLS,
  type SpokenAnswer,
  type VstepSkill,
} from '../../services/vstep';
import { clock, skillNames } from './format';
import { objectiveResult } from './Results';
import { ListeningSection, ReadingSection, WritingSection, type WritingTexts } from './sections';
import SpeakingSection, {
  SpeakingTextSection,
  type Rail,
  type SkipReason,
} from './SpeakingSection';

/** When the countdown turns warm: the last five minutes of a section. */
const LOW_MS = 5 * 60_000;
const RESULTS = VSTEP_SKILLS.length;

export type SpeakingMode = 'voice' | 'text' | 'skipped';

export interface ExamSubmission {
  answers: Record<string, string>;
  writing: WritingTexts;
  spoken: SpokenAnswer[] | null;
  skipped: SkipReason | null;
  speakingMode: SpeakingMode;
  timing: Partial<Record<VstepSkill, { started: number; ended?: number }>>;
}

/** Enters native browser full-screen when initiated inside a user gesture, ignoring blocks. */
export function tryEnterFullscreen() {
  try {
    const el = document.documentElement;
    if (el?.requestFullscreen && !document.fullscreenElement) {
      void Promise.resolve(el.requestFullscreen()).catch(() => undefined);
    }
  } catch {
    // Fullscreen API may be blocked in embedded views or test runners.
  }
}

/** Exits native browser full-screen if active. */
export function tryExitFullscreen() {
  try {
    if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
      void Promise.resolve(document.exitFullscreen()).catch(() => undefined);
    }
  } catch {
    // Ignore errors if document is already leaving fullscreen.
  }
}

/**
 * Full-screen VSTEP test room: Listening (40'), Reading (60'), Writing (60'), Speaking (12') in official order.
 * Starts Section 1 right away with its official timer running; handing in a section advances immediately to the next.
 * After all four parts are handed in, displays a "Kết thúc bài thi" completion step that exits to the scoring screen.
 */
export default function ExamRoom({
  exam,
  onComplete,
  onFinishToResults,
  onExit,
}: {
  exam: VstepExam;
  onComplete: (submission: ExamSubmission) => void;
  onFinishToResults: () => void;
  onExit: () => void;
}) {
  const bi = useBi();
  const [startStamp] = useState(() => Date.now());
  /** 0–3: the skill currently being taken; 4: all 4 sections handed in (waiting for "Kết thúc bài thi"). */
  const [index, setIndex] = useState(0);
  const [deadline, setDeadline] = useState(
    () => startStamp + SECTION_MINUTES[VSTEP_SKILLS[0]] * 60_000,
  );
  const [now, setNow] = useState(startStamp);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [writing, setWriting] = useState<WritingTexts>({ task1: '', task2: '' });
  const [speakingTextMode, setSpeakingTextMode] = useState(() => !recognitionClass());
  const [timedOut, setTimedOut] = useState<VstepSkill | null>(null);
  const [confirm, setConfirm] = useState<'submit' | 'exit' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const skill: VstepSkill | undefined = VSTEP_SKILLS[index];

  // Timer callbacks read the latest answers cleanly without stale closures.
  const latest = useRef({ answers, writing });
  latest.current = { answers, writing };
  const timing = useRef<Partial<Record<VstepSkill, { started: number; ended?: number }>>>({
    [VSTEP_SKILLS[0]]: { started: startStamp },
  });
  const handedIn = useRef(-1);
  const speakingSubmitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  /** Hands in sections 0–2 and advances straight into the next timed section. */
  const handIn = (byTimer: boolean) => {
    if (!skill || skill === 'speaking' || handedIn.current === index) return;
    handedIn.current = index;
    const at = Date.now();
    const started = timing.current[skill]?.started ?? at;
    timing.current[skill] = { started, ended: at };
    if (skill === 'listening' || skill === 'reading') {
      const { score } = objectiveResult(exam[skill], latest.current.answers);
      void logVstepAttempt(skill, score, started, exam).catch(() => undefined);
    }
    const nextIndex = index + 1;
    const nextSkill = VSTEP_SKILLS[nextIndex];
    if (nextSkill) {
      timing.current[nextSkill] = { started: at };
      setDeadline(at + SECTION_MINUTES[nextSkill] * 60_000);
      setNow(at);
    }
    setTimedOut(byTimer ? skill : null);
    setConfirm(null);
    setIndex(nextIndex);
  };

  const finishSpeaking = (
    result: SpokenAnswer[] | null,
    reason: SkipReason | null,
    mode: SpeakingMode,
  ) => {
    if (handedIn.current === RESULTS - 1) return;
    handedIn.current = RESULTS - 1;
    const at = Date.now();
    timing.current.speaking = { started: timing.current.speaking?.started ?? at, ended: at };
    setConfirm(null);
    setIndex(RESULTS);
    onComplete({
      answers: latest.current.answers,
      writing: latest.current.writing,
      spoken: result,
      skipped: reason,
      speakingMode: mode,
      timing: timing.current,
    });
  };

  // Countdown tick for listening, reading, and writing (speaking manages its own 12-minute/part timer).
  const timed = !!skill && skill !== 'speaking';
  const tick = useRef(() => undefined as void);
  tick.current = () => {
    const at = Date.now();
    setNow(at);
    if (at >= deadline) handIn(true);
  };
  useEffect(() => {
    if (!timed) return;
    const timer = setInterval(() => tick.current(), 250);
    return () => clearInterval(timer);
  }, [timed]);

  // Warn before unloading tab while sections are still open.
  const inTest = index < RESULTS;
  useEffect(() => {
    if (!inTest) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [inTest]);

  const abortExam = useCallback(() => {
    tryExitFullscreen();
    onExit();
  }, [onExit]);

  const finishExamToScore = useCallback(() => {
    tryExitFullscreen();
    onFinishToResults();
  }, [onFinishToResults]);

  const back = useRef(() => undefined as void);
  back.current = () => {
    if (index >= RESULTS) finishExamToScore();
    else setConfirm((open) => (open === 'exit' ? null : 'exit'));
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      back.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onAnswer = useCallback(
    (id: string, option: string) => setAnswers((all) => ({ ...all, [id]: option })),
    [],
  );
  const onWrite = useCallback(
    (task: keyof WritingTexts, text: string) => setWriting((all) => ({ ...all, [task]: text })),
    [],
  );

  const name = (s: VstepSkill) => bi(...skillNames[s]);
  const head = (rail: Rail) => (
    <div className="vstep-head">
      <div className="vstep-head-bar">
        <FocusTop
          onBack={() => back.current()}
          backLabel={
            index >= RESULTS
              ? bi('Mở màn hình tính điểm', 'Open score report')
              : bi('Thoát bài thi', 'Leave the test')
          }
          {...rail}
        />
        <button
          type="button"
          className="vstep-fs-toggle"
          aria-label={
            isFullscreen ? bi('Thu nhỏ màn hình', 'Exit full screen') : bi('Toàn màn hình', 'Full screen')
          }
          title={
            isFullscreen ? bi('Thu nhỏ màn hình', 'Exit full screen') : bi('Toàn màn hình', 'Full screen')
          }
          onClick={() => (isFullscreen ? tryExitFullscreen() : tryEnterFullscreen())}
        >
          <SkillIcon skill="fullscreen" size={18} />
        </button>
      </div>
      <ol className="vstep-steps" aria-label={bi('Các kỹ năng của bài thi', 'Skills of the test')}>
        {VSTEP_SKILLS.map((s, i) => (
          <li
            key={s}
            data-skill={s}
            className={i < index ? 'is-done' : i === index ? 'is-current' : undefined}
            aria-current={i === index ? 'step' : undefined}
          >
            <span className="vstep-step-icon" aria-hidden="true">
              <SkillIcon skill={i < index ? 'check' : s} size={16} />
            </span>
            <span className="vstep-step-name">{name(s)}</span>
            <span className="vstep-step-time">
              {SECTION_MINUTES[s]}
              <span aria-hidden="true">′</span>
              <span className="sr-only">{bi(' phút', ' minutes')}</span>
            </span>
            {i < index && <span className="sr-only">{bi(', đã nộp', ', handed in')}</span>}
          </li>
        ))}
      </ol>
      {timedOut && (
        <div className="vstep-timeout-banner">
          <p className="notice" role="status">
            {bi(
              `Hết giờ phần ${skillNames[timedOut][0]}: bài đã được tự động nộp để sang phần ${name(VSTEP_SKILLS[index] ?? timedOut)}.`,
              `Time is up for ${skillNames[timedOut][1]}: it was handed in automatically.`,
            )}
          </p>
        </div>
      )}
    </div>
  );

  const exitFoot =
    confirm === 'exit' ? (
      <FocusFoot tone="wrong">
        <div className="focus-confirm" role="alertdialog" aria-labelledby="vstep-exit-text">
          <p id="vstep-exit-text" className="focus-status">
            {bi(
              'Thoát bài thi? Các phần chưa nộp sẽ không được chấm.',
              'Leave the test? Sections not handed in will not be marked.',
            )}
          </p>
          <button type="button" className="focus-alt" autoFocus onClick={() => setConfirm(null)}>
            {bi('Thi tiếp', 'Keep going')}
          </button>
          <button type="button" className="primary focus-go is-danger" onClick={abortExam}>
            {bi('Thoát', 'Leave')}
          </button>
        </div>
      </FocusFoot>
    ) : null;

  const submitSpeakingFoot =
    confirm === 'submit' ? (
      <FocusFoot tone="neutral">
        <div className="focus-confirm" role="alertdialog" aria-labelledby="vstep-submit-text">
          <p id="vstep-submit-text" className="focus-status">
            {bi(
              'Nộp phần Nói để hoàn thành cả 4 phần thi? Đã nộp thì không quay lại được.',
              'Hand in Speaking to finish all 4 sections? Once handed in, it cannot be reopened.',
            )}
          </p>
          <button type="button" className="focus-alt" autoFocus onClick={() => setConfirm(null)}>
            {bi('Làm tiếp', 'Keep working')}
          </button>
          <button
            type="button"
            className="primary focus-go"
            onClick={() => speakingSubmitRef.current?.()}
          >
            {bi('Xác nhận nộp', 'Confirm hand in')}
          </button>
        </div>
      </FocusFoot>
    ) : null;

  const label = bi('Thi thử VSTEP', 'VSTEP mock test');

  // ---------------------------------------------------------------- All 4 sections handed in -> "Kết thúc bài thi"
  if (!skill) {
    return (
      <FocusLayer label={label} skill="vstep">
        {head({
          label: bi('Bài thi', 'The test'),
          done: RESULTS,
          total: RESULTS,
          valueText: bi('Đã nộp đủ 4 kỹ năng', 'All four skills handed in'),
          count: `${RESULTS}/${RESULTS}`,
        })}
        <div className="focus-body">
          <div className="focus-col vstep-col">
            <section className="vstep-complete-card" aria-labelledby="vstep-complete-heading">
              <span className="vstep-complete-emblem" aria-hidden="true">
                <SkillIcon skill="check" size={34} />
              </span>
              <h2 id="vstep-complete-heading">
                {bi('Đã hoàn thành bài thi thử VSTEP', 'You have completed the VSTEP mock test')}
              </h2>
              <ul className="vstep-complete-pills" aria-label={bi('Các phần đã nộp', 'Submitted sections')}>
                {VSTEP_SKILLS.map((s) => (
                  <li key={s}>
                    <SkillIcon skill="check" size={14} />
                    {name(s)} · {bi('Đã nộp', 'Submitted')}
                  </li>
                ))}
              </ul>
              <p>
                {bi(
                  'Cả 4 phần Nghe, Đọc, Viết và Nói đã được ghi nhận. Bấm “Kết thúc bài thi” để thoát màn hình thi và chuyển sang màn hình tính điểm theo chuẩn VSTEP.',
                  'All four sections (Listening, Reading, Writing and Speaking) have been recorded. Click “Finish test” to exit full screen and view your VSTEP score report.',
                )}
              </p>
              <button
                type="button"
                className="primary vstep-end-exam-btn"
                autoFocus
                onClick={finishExamToScore}
              >
                {bi('Kết thúc bài thi', 'Finish test')}
              </button>
            </section>
          </div>
        </div>
      </FocusLayer>
    );
  }

  // ---------------------------------------------------------------- Speaking (Part 4 of 4)
  if (skill === 'speaking') {
    const canRecognise = !!recognitionClass();
    const useTextFallback = speakingTextMode || !canRecognise;
    return (
      <FocusLayer label={label} skill="vstep">
        {useTextFallback ? (
          <SpeakingTextSection
            exam={exam}
            head={head}
            foot={exitFoot ?? submitSpeakingFoot}
            submitRef={speakingSubmitRef}
            onRequestSubmit={() => setConfirm('submit')}
            onDone={(result) => finishSpeaking(result, null, 'text')}
          />
        ) : (
          <SpeakingSection
            exam={exam}
            head={head}
            foot={exitFoot ?? submitSpeakingFoot}
            submitRef={speakingSubmitRef}
            onRequestSubmit={() => setConfirm('submit')}
            onSwitchToText={() => setSpeakingTextMode(true)}
            onDone={(result) => finishSpeaking(result, null, 'voice')}
            onSkip={(reason) => finishSpeaking(null, reason, 'skipped')}
          />
        )}
      </FocusLayer>
    );
  }

  // ---------------------------------------------------------------- Listening / Reading / Writing (Sections 1–3)
  const total = SECTION_MINUTES[skill] * 60_000;
  const remaining = Math.max(0, deadline - now);
  const rail: Rail = {
    label: bi(`Thời gian còn lại phần ${name(skill)}`, `Time left for ${name(skill)}`),
    done: remaining / 1000,
    total: total / 1000,
    valueText: bi(`Còn ${clock(remaining)}`, `${clock(remaining)} left`),
    count: clock(remaining),
    timer: true,
    low: remaining <= LOW_MS,
  };

  const questions =
    skill === 'listening' || skill === 'reading'
      ? exam[skill].flatMap((group) => group.questions)
      : [];
  const blank = questions.filter((q) => !answers[q.id]).length;
  const short = (['task1', 'task2'] as const).filter(
    (task) => countWords(writing[task]) < exam.writing[task].minWords,
  );
  const status =
    skill === 'writing'
      ? bi(
          `Phần 3/4 · Bài 1: ${countWords(writing.task1)}/${exam.writing.task1.minWords} từ · Bài 2: ${countWords(writing.task2)}/${exam.writing.task2.minWords} từ`,
          `Section 3/4 · Task 1: ${countWords(writing.task1)}/${exam.writing.task1.minWords} words · Task 2: ${countWords(writing.task2)}/${exam.writing.task2.minWords} words`,
        )
      : bi(
          `Phần ${index + 1}/4 · Đã trả lời ${questions.length - blank}/${questions.length} câu`,
          `Section ${index + 1}/4 · ${questions.length - blank} of ${questions.length} answered`,
        );
  const nextSkill = VSTEP_SKILLS[index + 1];
  const warning =
    skill === 'writing'
      ? short.length
        ? bi(
            `${short.map((t) => (t === 'task1' ? 'Bài 1' : 'Bài 2')).join(' và ')} chưa đủ số từ tối thiểu.`,
            `${short.map((t) => (t === 'task1' ? 'Task 1' : 'Task 2')).join(' and ')} ${short.length > 1 ? 'are' : 'is'} below the minimum length.`,
          )
        : ''
      : blank
        ? bi(`Còn ${blank} câu chưa trả lời.`, `${blank} questions are still blank.`)
        : '';

  return (
    <FocusLayer label={label} skill="vstep">
      {head(rail)}
      {skill === 'listening' && (
        <ListeningSection exam={exam} answers={answers} onAnswer={onAnswer} />
      )}
      {skill === 'reading' && <ReadingSection exam={exam} answers={answers} onAnswer={onAnswer} />}
      {skill === 'writing' && <WritingSection exam={exam} texts={writing} onChange={onWrite} />}
      {exitFoot ??
        (confirm === 'submit' ? (
          <FocusFoot tone="neutral">
            <div className="focus-confirm" role="alertdialog" aria-labelledby="vstep-submit-text">
              <p id="vstep-submit-text" className="focus-status">
                {bi(
                  `Nộp phần ${name(skill)} để qua phần ${name(nextSkill)}?`,
                  `Hand in ${name(skill)} and continue to ${name(nextSkill)}?`,
                )}{' '}
                {warning}{' '}
                {bi('Đã nộp thì không quay lại được.', 'Once handed in, it cannot be reopened.')}
              </p>
              <button
                type="button"
                className="focus-alt"
                autoFocus
                onClick={() => setConfirm(null)}
              >
                {bi('Làm tiếp', 'Keep working')}
              </button>
              <button type="button" className="primary focus-go" onClick={() => handIn(false)}>
                {bi('Xác nhận nộp', 'Confirm hand in')}
              </button>
            </div>
          </FocusFoot>
        ) : (
          <FocusFoot>
            <p className="focus-status" aria-live="off">
              {status}
            </p>
            <button
              type="button"
              className="primary focus-go"
              aria-label={bi(`Nộp phần ${name(skill)}`, `Hand in ${name(skill)}`)}
              onClick={() => setConfirm('submit')}
            >
              {bi('Nộp bài', 'Hand in')}
            </button>
          </FocusFoot>
        ))}
    </FocusLayer>
  );
}
