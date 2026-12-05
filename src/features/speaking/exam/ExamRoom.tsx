/*
THESIS: a practice interview room. The examiner and the learner face each other as two equal tiles and the script of
  the conversation grows beneath them; it refuses the usual chat page with a record button.
OWN-WORLD: EnglishUp's own tokens (brand blue to teal, Be Vietnam Pro, 12px cards). The examiner tile is the brand
  gradient with the study robot; the learner tile is the real camera on deep ink; status lives in small chips.
STORY: check camera and microphone, choose the short or full test, hear each question, answer aloud, see every
  exchange written down, then read the bands, the sounds to fix, better answers and the skills to practise.
FIRST VIEWPORT: the two tiles side by side (examiner left, learner right); under them the setup panel before the test,
  the question or cue card and one control bar with the main action during it; the script below.
FORM: video-call room, as the brief specifies it (no concept roll for a precisely specified surface).
FINISH: one review pass at desktop and phone widths.
*/
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import SkillIcon from '../../../components/SkillIcon';
import { Notice } from '../../../components/shared';
import { FocusFoot, FocusLayer, FocusTop, inField } from '../../../components/StudyFocus';
import { useApp } from '../../../app/store';
import { useBi } from '../../../i18n';
import { useAuth } from '../../../services/auth';
import { recordAnswer, type AnswerRecording, type SilenceState } from '../../../services/examAudio';
import {
  examinerVoices,
  speakExaminer,
  stopExaminer,
  type ExaminerVoices,
} from '../../../services/examinerVoice';
import {
  bandScore,
  ExamError,
  examStatus,
  finishExam,
  reportText,
  sendAnswer,
  startExam,
  type ExamErrorKind,
  type ExamMode,
  type ExamPrompt,
  type ExamReport,
} from '../../../services/speakingExam';
import { download, logAttempt } from '../../../services/storage';
import { ExamReportView } from './ExamReportView';
import { ExamTranscript, type ScriptLine } from './ExamTranscript';
import { useExamDevices, type DeviceState } from './useExamDevices';
import '../../../styles/speaking-exam.css';

type Phase =
  | 'setup'
  | 'starting'
  | 'examiner'
  | 'prepare'
  | 'answer'
  | 'hearing'
  | 'failed'
  | 'closing'
  | 'marking'
  | 'report';

/** Quiet after speaking that ends an answer, and silence that gives up on one, in milliseconds. */
export const QUIET_MS = 4000;
export const NOTHING_MS = 15000;
const TALK_NOTHING_MS = 25000;
const START_TALK =
  'All right. Remember, you have one to two minutes for this. Please start speaking now.';
const IN_TEST: Phase[] = ['examiner', 'prepare', 'answer', 'hearing', 'failed', 'closing'];

const clock = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export default function ExamRoom() {
  const bi = useBi();
  const signedIn = useAuth((s) => !!s.email);
  const settings = useApp((s) => s.settings);
  const [phase, setPhase] = useState<Phase>('setup');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const devices = useExamDevices(() => IN_TEST.includes(phaseRef.current));
  const [mode, setMode] = useState<ExamMode>('short');
  const [autoEnd, setAutoEnd] = useState(true);
  const autoEndRef = useRef(autoEnd);
  autoEndRef.current = autoEnd;
  const [voices, setVoices] = useState<ExaminerVoices>({ server: false, options: [] });
  const [voice, setVoice] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [error, setError] = useState<ExamErrorKind | null>(null);
  const [lines, setLines] = useState<ScriptLine[]>([]);
  const [prompt, setPrompt] = useState<ExamPrompt | null>(null);
  const [progress, setProgress] = useState({ answered: 0, questions: 0 });
  const [report, setReport] = useState<ExamReport | null>(null);
  const [level, setLevel] = useState(0);
  const [listen, setListen] = useState<{ state: SilenceState; quiet: number }>({
    state: 'waiting',
    quiet: 0,
  });
  const [now, setNow] = useState(() => Date.now());
  const [deadline, setDeadline] = useState(0);
  const [notes, setNotes] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const question = useRef<HTMLParagraphElement>(null);
  const exam = useRef<{ id: string; mode: ExamMode; started: number } | null>(null);
  /** Bumped when a test ends or restarts, so the callbacks of the old one stop. */
  const run = useRef(0);
  const current = useRef<ExamPrompt | null>(null);
  const recording = useRef<AnswerRecording | null>(null);
  const submitting = useRef(false);
  const voiceHandle = useRef<{ stop: () => void } | null>(null);
  const afterVoice = useRef<(() => void) | null>(null);
  const retry = useRef<(() => void) | null>(null);
  const timers = useRef<number[]>([]);
  const logged = useRef(false);
  const voiceChoice = useRef({ voices, voice, accent: settings.accent });
  voiceChoice.current = { voices, voice, accent: settings.accent };

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    examStatus()
      .then((status) => live && setLeft(status.examsLeft))
      .catch(() => undefined);
    examinerVoices()
      .then((found) => {
        if (!live) return;
        setVoices(found);
        setVoice((chosen) => chosen || found.options[0]?.id || '');
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [signedIn]);

  // The countdowns tick only while one is shown.
  useEffect(() => {
    if (phase !== 'prepare' && phase !== 'answer') return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [phase]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  const later = (ms: number, action: () => void) => {
    const token = run.current;
    timers.current.push(
      window.setTimeout(() => {
        if (run.current === token) action();
      }, ms),
    );
  };
  const silenceAll = () => {
    clearTimers();
    recording.current?.cancel();
    recording.current = null;
    afterVoice.current = null;
    voiceHandle.current?.stop();
    voiceHandle.current = null;
    stopExaminer();
  };

  useEffect(
    () => () => {
      run.current++;
      silenceAll();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const add = (line: ScriptLine) => setLines((all) => [...all, line]);

  /** The examiner says a line, then the test goes on; "Answer now" skips to what comes next. */
  const say = (text: string, then: () => void) => {
    const token = run.current;
    const { voices: found, voice: chosen, accent } = voiceChoice.current;
    voiceHandle.current?.stop();
    const next = () => {
      if (run.current !== token || afterVoice.current !== next) return;
      afterVoice.current = null;
      then();
    };
    afterVoice.current = next;
    voiceHandle.current = speakExaminer(text, {
      server: found.server,
      voice: chosen || undefined,
      accent,
      onEnd: next,
    });
  };

  const skipVoice = () => {
    const next = afterVoice.current;
    voiceHandle.current?.stop();
    voiceHandle.current = null;
    next?.();
  };

  const ask = (next: ExamPrompt) => {
    current.current = next;
    setPrompt(next);
    setPhase('examiner');
    say(next.text, () => {
      if (next.prepSeconds > 0) {
        setNotes('');
        setDeadline(Date.now() + next.prepSeconds * 1000);
        setPhase('prepare');
        later(next.prepSeconds * 1000, () => beginTalk(next));
      } else listenTo(next);
    });
  };

  const beginTalk = (next: ExamPrompt) => {
    clearTimers();
    setPhase('examiner');
    say(START_TALK, () => listenTo(next));
  };

  const listenTo = (next: ExamPrompt) => {
    const media = devices.stream.current;
    if (!media) {
      setError('invalid');
      setPhase('failed');
      retry.current = () => listenTo(next);
      return;
    }
    const token = run.current;
    submitting.current = false;
    const automatic = autoEndRef.current && !next.card;
    try {
      recording.current = recordAnswer(media, {
        quietMs: automatic ? QUIET_MS : Number.POSITIVE_INFINITY,
        nothingMs: next.card ? TALK_NOTHING_MS : NOTHING_MS,
        onLevel: (value, state, quiet) => {
          if (run.current !== token) return;
          setLevel(value);
          setListen({ state, quiet });
          if (state === 'done' || state === 'nothing') void submit();
        },
      });
    } catch {
      setError('invalid');
      setPhase('failed');
      retry.current = () => listenTo(next);
      return;
    }
    setListen({ state: 'waiting', quiet: 0 });
    setLevel(0);
    setDeadline(Date.now() + next.answerSeconds * 1000);
    setPhase('answer');
    later(next.answerSeconds * 1000, () => void submit());
  };

  const submit = async () => {
    const answer = recording.current;
    if (submitting.current || !answer) return;
    submitting.current = true;
    recording.current = null;
    clearTimers();
    const token = run.current;
    setPhase('hearing');
    let wav: Blob;
    try {
      wav = (await answer.stop()).wav;
    } catch {
      if (run.current !== token) return;
      setError('invalid');
      setPhase('failed');
      retry.current = () => current.current && listenTo(current.current);
      return;
    }
    await send(wav, token);
  };

  const send = async (wav: Blob, token: number) => {
    const id = exam.current?.id;
    const part = current.current?.part ?? 1;
    if (!id) return;
    setError(null);
    setPhase('hearing');
    add({ who: 'learner', part, text: '', pending: true });
    try {
      const heard = await sendAnswer(id, wav);
      if (run.current !== token) return;
      setLines((all) =>
        all.map((line) =>
          line.pending
            ? { who: 'learner', part, text: heard.transcript, seconds: heard.seconds }
            : line,
        ),
      );
      setProgress({ answered: heard.answered, questions: heard.questions });
      if (heard.next) {
        add({ who: 'examiner', part: heard.next.part, text: heard.next.text });
        ask(heard.next);
      } else {
        const closing = heard.closing ?? 'Thank you. That is the end of the speaking test.';
        add({ who: 'examiner', part, text: closing });
        setPhase('closing');
        say(closing, () => void mark());
      }
    } catch (failure) {
      if (run.current !== token) return;
      setLines((all) => all.filter((line) => !line.pending));
      setError(failure instanceof ExamError ? failure.kind : 'unavailable');
      setPhase('failed');
      retry.current = () => void send(wav, run.current);
    }
  };

  const mark = async () => {
    const id = exam.current?.id;
    if (!id) return;
    const token = run.current;
    setError(null);
    setPhase('marking');
    try {
      const result = await finishExam(id, devices.presence());
      if (run.current !== token) return;
      setReport(result);
      setPhase('report');
      if (!logged.current && exam.current) {
        logged.current = true;
        const { mode: taken, started } = exam.current;
        void logAttempt(
          'speaking',
          bandScore(result.overall),
          started,
          `IELTS speaking test (${taken}) · band ${result.overall.toFixed(1)}`,
        ).catch(() => undefined);
      }
    } catch (failure) {
      if (run.current !== token) return;
      const kind = failure instanceof ExamError ? failure.kind : 'unavailable';
      setError(kind);
      if (kind === 'short' || kind === 'expired') {
        setPhase('setup');
        devices.meterOn();
      } else {
        setPhase('failed');
        retry.current = () => void mark();
      }
    }
  };

  const begin = async () => {
    run.current++;
    const token = run.current;
    silenceAll();
    setLines([]);
    setReport(null);
    setError(null);
    setConfirmEnd(false);
    setProgress({ answered: 0, questions: 0 });
    logged.current = false;
    devices.stopMeter();
    devices.resetPresence();
    setPhase('starting');
    try {
      const started = await startExam(mode, settings.language);
      if (run.current !== token) return;
      exam.current = { id: started.id, mode: started.mode, started: Date.now() };
      setLeft(started.examsLeft);
      setProgress({ answered: 0, questions: started.questions });
      add({ who: 'examiner', part: started.prompt.part, text: started.prompt.text });
      ask(started.prompt);
    } catch (failure) {
      if (run.current !== token) return;
      setError(failure instanceof ExamError ? failure.kind : 'unavailable');
      setPhase('setup');
      devices.meterOn();
    }
  };

  const heardAnswers = lines.filter(
    (line) => line.who === 'learner' && line.text.length > 0,
  ).length;

  const endEarly = () => {
    setConfirmEnd(false);
    run.current++;
    silenceAll();
    setLines((all) => all.filter((line) => !line.pending));
    if (heardAnswers >= 2) void mark();
    else {
      setError('short');
      setPhase('setup');
      devices.meterOn();
    }
  };

  const repeatQuestion = () => {
    const asked = current.current;
    if (!asked) return;
    recording.current?.cancel();
    recording.current = null;
    clearTimers();
    setPhase('examiner');
    say(
      asked.card ? `Your topic is: ${asked.question} Please start speaking now.` : asked.text,
      () => listenTo(asked),
    );
  };

  const restart = () => {
    run.current++;
    silenceAll();
    setReport(null);
    setLines([]);
    setPrompt(null);
    setError(null);
    setPhase('setup');
    devices.meterOn();
  };

  const saveReport = () => {
    if (!report || !exam.current) return;
    const day = new Date().toISOString().slice(0, 10);
    download(
      `englishup-ielts-speaking-${day}.txt`,
      reportText(report, lines, exam.current.mode, bi),
      'text/plain;charset=utf-8',
    );
  };

  const inTest = IN_TEST.includes(phase) || phase === 'starting' || phase === 'marking';
  const remaining = deadline - now;
  /** Ending is offered while the learner could still be asked or be answering. */
  const canEnd = phase !== 'closing' && phase !== 'marking' && phase !== 'hearing';

  // Each new question takes the focus, so keys and screen readers follow the test. Closing the
  // end-test confirmation gives the focus back to the question as well.
  const confirmOpen = useRef(false);
  useLayoutEffect(() => {
    if (prompt) question.current?.focus();
  }, [prompt]);
  useLayoutEffect(() => {
    if (confirmOpen.current && !confirmEnd) question.current?.focus();
    confirmOpen.current = confirmEnd;
  }, [confirmEnd]);
  useEffect(() => {
    if (phase === 'setup' || phase === 'starting' || report) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || inField(event.target)) return;
      event.preventDefault();
      if (confirmEnd) setConfirmEnd(false);
      else if (canEnd) setConfirmEnd(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The waiting room stays in the page; the test and its result fill the screen.
  if (phase === 'setup' || phase === 'starting')
    return (
      <div className={`exam-room phase-${phase}`}>
        <div className="exam-stage">
          <ExaminerTile phase={phase} />
          <LearnerTile devices={devices} phase={phase} />
        </div>
        <ExamSetup
          signedIn={signedIn}
          devices={devices}
          mode={mode}
          setMode={setMode}
          autoEnd={autoEnd}
          setAutoEnd={setAutoEnd}
          voices={voices}
          voice={voice}
          setVoice={setVoice}
          left={left}
          error={error}
          starting={phase === 'starting'}
          onStart={() => void begin()}
        />
      </div>
    );

  const answered = report ? progress.questions : Math.min(progress.answered, progress.questions);
  return (
    <FocusLayer label={bi('Thi nói IELTS với AI', 'IELTS speaking test with AI')} skill="speaking">
      <FocusTop
        onBack={report ? restart : () => setConfirmEnd(true)}
        backLabel={
          report
            ? bi('Đóng kết quả, về phòng chờ', 'Close the result and go back to the waiting room')
            : bi('Kết thúc bài thi', 'End the test')
        }
        disabled={!report && !canEnd}
        label={bi('Tiến độ bài thi', 'Test progress')}
        done={answered}
        total={progress.questions}
        valueText={bi(
          `Đã xong ${answered}/${progress.questions} câu`,
          `${answered} of ${progress.questions} questions done`,
        )}
        count={`${answered}/${progress.questions}`}
      />
      <div className="focus-body">
        <div className="focus-col is-wide">
          <div className={`exam-room phase-${phase}`}>
            <div className={report ? 'exam-stage compact' : 'exam-stage'}>
              <ExaminerTile phase={phase} />
              <LearnerTile devices={devices} phase={phase} />
            </div>

            {inTest && prompt && (
              <section className="panel exam-console" aria-label={bi('Câu hỏi', 'Question')}>
                <div className="exam-console-head">
                  <span className="exam-part-chip">
                    {bi(`Phần ${prompt.part}`, `Part ${prompt.part}`)}
                  </span>
                </div>
                {prompt.card ? (
                  <div className="exam-cue">
                    <p ref={question} tabIndex={-1} className="exam-cue-topic" lang="en">
                      {prompt.card.topic}
                    </p>
                    <p className="exam-cue-say" lang="en">
                      You should say:
                    </p>
                    <ul lang="en">
                      {prompt.card.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                    {phase === 'prepare' && (
                      <label className="exam-notes">
                        {bi(
                          'Ghi chú nhanh (chỉ bạn thấy, không gửi đi)',
                          'Quick notes (only you see them; not sent)',
                        )}
                        <textarea
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          rows={3}
                          maxLength={600}
                        />
                      </label>
                    )}
                  </div>
                ) : (
                  <p ref={question} tabIndex={-1} className="exam-question" lang="en">
                    {prompt.question}
                  </p>
                )}
              </section>
            )}

            {report && exam.current && (
              <ExamReportView report={report} mode={exam.current.mode} answers={heardAnswers} />
            )}

            <ExamTranscript lines={lines} report={report ?? undefined} live={!report} />
          </div>
        </div>
      </div>

      {report ? (
        <FocusFoot>
          <button type="button" className="focus-alt" onClick={saveReport}>
            {bi('Tải báo cáo', 'Download report')}
          </button>
          {left !== null && (
            <p className="focus-status">
              {left === 0
                ? bi('Bạn đã dùng hết lượt thi hôm nay.', 'You have used today’s tests.')
                : bi(`Còn ${left} lượt thi hôm nay.`, `${left} tests left today.`)}
            </p>
          )}
          <button
            type="button"
            className="primary focus-go"
            disabled={left === 0}
            onClick={restart}
          >
            {bi('Thi lần nữa', 'Take another test')}
          </button>
        </FocusFoot>
      ) : confirmEnd ? (
        <FocusFoot tone="wrong">
          <div className="focus-confirm" role="alertdialog" aria-labelledby="exam-confirm-text">
            <p id="exam-confirm-text" className="focus-status">
              {heardAnswers >= 2
                ? bi(
                    `Kết thúc bây giờ và chấm ${heardAnswers} câu đã trả lời?`,
                    `End now and mark the ${heardAnswers} answers you gave?`,
                  )
                : bi(
                    'Kết thúc bây giờ? Cần ít nhất 2 câu trả lời để được chấm, lượt thi này vẫn được tính.',
                    'End now? At least 2 answers are needed for a result, and this test still counts.',
                  )}
            </p>
            <button
              type="button"
              className="focus-alt"
              onClick={() => setConfirmEnd(false)}
              autoFocus
            >
              {bi('Thi tiếp', 'Keep going')}
            </button>
            <button type="button" className="primary focus-go is-danger" onClick={endEarly}>
              {bi('Kết thúc', 'End')}
            </button>
          </div>
        </FocusFoot>
      ) : (
        <FocusFoot tone={phase === 'failed' ? 'wrong' : 'idle'}>
          <p className="focus-status exam-status" role="status">
            {phase === 'examiner' && bi('Giám khảo đang hỏi…', 'The examiner is asking…')}
            {phase === 'prepare' &&
              bi(
                `Thời gian chuẩn bị: ${clock(remaining)}`,
                `Preparation time: ${clock(remaining)}`,
              )}
            {phase === 'answer' &&
              (listen.state === 'paused' && autoEnd && !prompt?.card
                ? bi(
                    `Tự gửi sau ${clock(QUIET_MS - listen.quiet)} nếu bạn không nói tiếp`,
                    `Sending in ${clock(QUIET_MS - listen.quiet)} unless you go on`,
                  )
                : bi(
                    `Đang nghe bạn trả lời · còn ${clock(remaining)}`,
                    `Listening · ${clock(remaining)} left`,
                  ))}
            {phase === 'hearing' && bi('Đang nghe lại câu trả lời…', 'Listening to your answer…')}
            {phase === 'closing' && bi('Bài thi đã kết thúc.', 'The test is over.')}
            {phase === 'marking' &&
              bi('Đang chấm bài, khoảng vài giây…', 'Marking your test, a few seconds…')}
            {phase === 'failed' && error && <ErrorText kind={error} />}
          </p>
          {phase === 'answer' && (
            <span className="exam-meter" aria-hidden="true">
              <span style={{ transform: `scaleX(${Math.min(1, level * 6)})` }} />
            </span>
          )}
          {phase === 'examiner' && (
            <button type="button" className="focus-alt" onClick={skipVoice}>
              {bi('Trả lời ngay', 'Answer now')}
            </button>
          )}
          {phase === 'prepare' && current.current && (
            <button
              type="button"
              className="primary focus-go"
              onClick={() => current.current && beginTalk(current.current)}
            >
              {bi('Tôi sẵn sàng nói', "I'm ready to speak")}
            </button>
          )}
          {phase === 'answer' && (
            <>
              {listen.state === 'waiting' && (
                <button type="button" className="focus-alt" onClick={repeatQuestion}>
                  {bi('Nghe lại câu hỏi', 'Hear the question again')}
                </button>
              )}
              <button type="button" className="primary focus-go" onClick={() => void submit()}>
                {bi('Trả lời xong', "I've finished")}
              </button>
            </>
          )}
          {phase === 'failed' && retry.current && (
            <button type="button" className="primary focus-go" onClick={() => retry.current?.()}>
              {bi('Thử lại', 'Try again')}
            </button>
          )}
        </FocusFoot>
      )}
    </FocusLayer>
  );
}

function ErrorText({ kind }: { kind: ExamErrorKind }) {
  const bi = useBi();
  const text: Record<ExamErrorKind, [string, string]> = {
    signin: [
      'Phiên đăng nhập đã hết. Hãy đăng nhập lại để thi.',
      'Your session has ended. Sign in again to take the test.',
    ],
    limit: [
      'Bạn đã dùng hết lượt thi nói hôm nay. Lượt mới có lại sau 0 giờ.',
      'You have used today’s speaking tests. New ones come at midnight.',
    ],
    unavailable: [
      'Giám khảo AI đang bận hoặc đã hết hạn mức chung hôm nay. Hãy thử lại sau ít phút.',
      'The AI examiner is busy or today’s shared quota is used up. Try again in a few minutes.',
    ],
    expired: [
      'Bài thi đã hết hạn (bỏ dở quá lâu hoặc máy chủ vừa khởi động lại). Hãy bắt đầu bài mới.',
      'The test has expired (left too long, or the server restarted). Start a new one.',
    ],
    short: [
      'Cần trả lời ít nhất 2 câu để được chấm.',
      'At least 2 answers are needed for a result.',
    ],
    busy: [
      'Câu trả lời trước vẫn đang được xử lý. Chờ một chút rồi thử lại.',
      'Your last answer is still being processed. Wait a moment and try again.',
    ],
    invalid: [
      'Không ghi được câu trả lời. Kiểm tra micro rồi thử lại.',
      'Your answer could not be recorded. Check the microphone and try again.',
    ],
    network: [
      'Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.',
      'The server cannot be reached. Check your connection and try again.',
    ],
  };
  return <>{bi(...text[kind])}</>;
}

function ExaminerTile({ phase }: { phase: Phase }) {
  const bi = useBi();
  const status: Record<Phase, [string, string]> = {
    setup: ['Chờ bạn bắt đầu', 'Waiting for you'],
    starting: ['Đang chuẩn bị đề…', 'Preparing your test…'],
    examiner: ['Đang hỏi', 'Asking'],
    prepare: ['Chờ bạn chuẩn bị', 'Waiting while you prepare'],
    answer: ['Đang lắng nghe', 'Listening'],
    hearing: ['Đang nghe lại', 'Reviewing your answer'],
    failed: ['Tạm dừng', 'Paused'],
    closing: ['Kết thúc bài thi', 'Ending the test'],
    marking: ['Đang chấm bài', 'Marking'],
    report: ['Đã chấm xong', 'Marked'],
  };
  return (
    <figure
      className={`exam-tile examiner${phase === 'examiner' || phase === 'closing' ? ' speaking' : ''}`}
    >
      <div className="exam-avatar">
        <img src="/art/study-robot.webp" alt="" width={220} height={274} draggable={false} />
      </div>
      <figcaption>
        <strong>{bi('Giám khảo AI', 'AI examiner')}</strong>
        <span className="exam-chip">{bi(...status[phase])}</span>
      </figcaption>
    </figure>
  );
}

function LearnerTile({
  devices,
  phase,
}: {
  devices: ReturnType<typeof useExamDevices>;
  phase: Phase;
}) {
  const bi = useBi();
  const showFace = devices.camera === 'on';
  const faceText: Record<string, [string, string]> = {
    loading: ['Đang bật nhận diện khuôn mặt…', 'Starting face check…'],
    present: ['Đã nhận diện khuôn mặt', 'Face in view'],
    many: ['Có nhiều khuôn mặt trong khung', 'More than one face in view'],
    absent: ['Hãy nhìn vào camera', 'Please face the camera'],
    unavailable: [
      'Máy này chưa chạy được nhận diện khuôn mặt',
      'Face check unavailable on this device',
    ],
  };
  return (
    <figure
      className={`exam-tile learner${devices.face === 'absent' && phase !== 'setup' ? ' away' : ''}`}
    >
      <video
        ref={devices.attach}
        className={showFace ? '' : 'hidden'}
        muted
        playsInline
        autoPlay
        aria-label={bi('Hình của bạn từ camera', 'Your camera picture')}
      />
      {!showFace && (
        <div className="exam-camera-off">
          <SkillIcon skill="video" size={36} />
          <p>
            {devices.camera === 'denied'
              ? bi('Camera đang bị chặn', 'The camera is blocked')
              : devices.camera === 'missing'
                ? bi('Không tìm thấy camera', 'No camera found')
                : bi('Camera chưa bật', 'The camera is off')}
          </p>
        </div>
      )}
      <figcaption>
        <strong>{bi('Bạn', 'You')}</strong>
        {showFace && (
          <span className={`exam-chip face-${devices.face}`} role="status">
            {bi(...faceText[devices.face])}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function deviceText(
  state: DeviceState,
  bi: (vi: string, en: string) => string,
  what: 'camera' | 'mic',
) {
  const name = what === 'camera' ? bi('Camera', 'Camera') : bi('Micro', 'Microphone');
  const states: Record<DeviceState, [string, string]> = {
    off: ['chưa bật', 'off'],
    asking: ['đang xin quyền…', 'asking…'],
    on: ['đã bật', 'on'],
    denied: ['bị chặn', 'blocked'],
    missing: ['không tìm thấy', 'not found'],
  };
  return `${name}: ${bi(...states[state])}`;
}

function ExamSetup({
  signedIn,
  devices,
  mode,
  setMode,
  autoEnd,
  setAutoEnd,
  voices,
  voice,
  setVoice,
  left,
  error,
  starting,
  onStart,
}: {
  signedIn: boolean;
  devices: ReturnType<typeof useExamDevices>;
  mode: ExamMode;
  setMode: (mode: ExamMode) => void;
  autoEnd: boolean;
  setAutoEnd: (on: boolean) => void;
  voices: ExaminerVoices;
  voice: string;
  setVoice: (voice: string) => void;
  left: number | null;
  error: ExamErrorKind | null;
  starting: boolean;
  onStart: () => void;
}) {
  const bi = useBi();
  if (!signedIn)
    return (
      <section className="panel exam-setup" aria-labelledby="exam-setup-title">
        <h2 id="exam-setup-title">
          {bi('Thi nói IELTS với giám khảo AI', 'IELTS speaking test with an AI examiner')}
        </h2>
        <p>
          {bi(
            'Giám khảo đọc câu hỏi, bạn trả lời bằng giọng nói như khi thi thật, rồi nhận band ước lượng, lỗi phát âm và kỹ năng cần luyện. Cần đăng nhập vì câu trả lời được chấm trên máy chủ.',
            'The examiner reads the questions, you answer aloud as in the real test, then get an estimated band, sound errors and skills to practise. Sign in first: answers are marked on the server.',
          )}
        </p>
        <Link className="button primary" to="/login">
          <SkillIcon skill="user" size={18} />
          {bi('Đăng nhập để thi', 'Sign in to take the test')}
        </Link>
      </section>
    );
  const ready = devices.mic === 'on';
  return (
    <section className="panel exam-setup" aria-labelledby="exam-setup-title">
      <h2 id="exam-setup-title">{bi('Chuẩn bị phòng thi', 'Get the room ready')}</h2>

      <div className="exam-devices">
        <p className="exam-device-line">
          <SkillIcon skill="video" size={18} />
          {deviceText(devices.camera, bi, 'camera')}
        </p>
        <p className="exam-device-line">
          <SkillIcon skill="speaking" size={18} />
          {deviceText(devices.mic, bi, 'mic')}
          {devices.mic === 'on' && (
            <span className="exam-meter small" aria-hidden="true">
              <span style={{ transform: `scaleX(${Math.min(1, devices.level * 6)})` }} />
            </span>
          )}
        </p>
        {devices.mic !== 'on' && (
          <button
            type="button"
            onClick={() => void devices.enable()}
            disabled={devices.mic === 'asking'}
          >
            <SkillIcon skill="video" size={18} />
            {bi('Bật camera và micro', 'Turn on camera and microphone')}
          </button>
        )}
        {devices.mic === 'denied' && (
          <Notice error>
            {bi(
              'Trình duyệt đang chặn micro. Bấm biểu tượng ổ khoá trên thanh địa chỉ, cho phép Micro, rồi bấm lại nút trên.',
              'The browser is blocking the microphone. Click the lock icon in the address bar, allow the microphone, then press the button again.',
            )}
          </Notice>
        )}
        {devices.mic === 'missing' && (
          <Notice error>
            {bi(
              'Không tìm thấy micro. Cắm micro hoặc tai nghe rồi thử lại.',
              'No microphone found. Connect one and try again.',
            )}
          </Notice>
        )}
        {devices.camera === 'denied' && devices.mic === 'on' && (
          <Notice>
            {bi(
              'Camera bị chặn: bạn vẫn thi được bằng micro, chỉ không có phần nhận diện khuôn mặt.',
              'The camera is blocked: you can still take the test with the microphone, without the face check.',
            )}
          </Notice>
        )}
        {devices.mic === 'on' && (
          <p className="muted exam-hint">
            {bi(
              'Nói thử một câu: thanh mức âm phải nhảy lên. Nên dùng tai nghe để giọng giám khảo không lọt vào micro.',
              'Say something: the level bar should move. Headphones keep the examiner’s voice out of the microphone.',
            )}
          </p>
        )}
      </div>

      <fieldset className="exam-modes">
        <legend>{bi('Chọn bài thi', 'Choose a test')}</legend>
        <label className={mode === 'short' ? 'exam-mode on' : 'exam-mode'}>
          <input
            type="radio"
            name="exam-mode"
            checked={mode === 'short'}
            onChange={() => setMode('short')}
          />
          <span>
            <strong>{bi('Bài ngắn', 'Short test')}</strong>
            <small>
              {bi('Phần 1 · 5 câu hỏi · khoảng 5 phút', 'Part 1 · 5 questions · about 5 minutes')}
            </small>
          </span>
        </label>
        <label className={mode === 'full' ? 'exam-mode on' : 'exam-mode'}>
          <input
            type="radio"
            name="exam-mode"
            checked={mode === 'full'}
            onChange={() => setMode('full')}
          />
          <span>
            <strong>{bi('Bài đầy đủ', 'Full test')}</strong>
            <small>
              {bi(
                'Phần 1–3 · 10 câu, có thẻ đề nói 2 phút · khoảng 12–14 phút',
                'Parts 1–3 · 10 questions with a 2-minute talk · about 12–14 minutes',
              )}
            </small>
          </span>
        </label>
      </fieldset>

      <div className="exam-options">
        {voices.server && voices.options.length > 1 && (
          <label>
            {bi('Giọng giám khảo', "Examiner's voice")}
            <select value={voice} onChange={(e) => setVoice(e.target.value)}>
              {voices.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {bi(option.vi, option.en)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={autoEnd} onChange={(e) => setAutoEnd(e.target.checked)} />
          {bi(
            'Tự gửi câu trả lời khi tôi im lặng 4 giây (Phần 1 và 3)',
            'Send my answer after 4 seconds of silence (Parts 1 and 3)',
          )}
        </label>
      </div>

      <p className="muted exam-privacy">
        {bi(
          'Mỗi câu trả lời được gửi tới Google Gemini để chép lời và chấm, không được lưu lại. Hình camera chỉ xử lý trên máy bạn.',
          'Each answer is sent to Google Gemini to be transcribed and marked, and is not stored. The camera picture stays on your device.',
        )}
      </p>

      {error && (
        <Notice error>
          <ErrorText kind={error} />
        </Notice>
      )}

      <div className="exam-actions">
        <button
          type="button"
          className="primary"
          onClick={onStart}
          disabled={!ready || starting || left === 0}
        >
          <SkillIcon skill="play" size={18} />
          {starting
            ? bi('Đang mở phòng thi…', 'Opening the room…')
            : bi('Bắt đầu thi', 'Start the test')}
        </button>
        {left !== null && (
          <small className="muted">
            {left === 0
              ? bi('Bạn đã dùng hết lượt thi hôm nay.', 'You have used today’s tests.')
              : bi(`Hôm nay còn ${left} lượt thi.`, `${left} tests left today.`)}
          </small>
        )}
      </div>
    </section>
  );
}
