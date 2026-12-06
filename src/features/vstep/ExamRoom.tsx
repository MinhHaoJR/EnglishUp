import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/store';
import { FocusFoot, FocusLayer, FocusTop } from '../../components/StudyFocus';
import SkillIcon from '../../components/SkillIcon';
import type { VstepExam } from '../../data/schema';
import { useBi } from '../../i18n';
import { countWords } from '../../services/feedback';
import { recognitionClass } from '../../services/transcriber';
import {
  gradeProductive,
  logVstepAttempt,
  SECTION_MINUTES,
  speakingScore,
  taskScore,
  VSTEP_SKILLS,
  writingScore,
  type ProductiveGrade,
  type SpokenAnswer,
  type VstepSkill,
} from '../../services/vstep';
import { clock, skillNames } from './format';
import Results, { objectiveResult } from './Results';
import { ListeningSection, ReadingSection, WritingSection, type WritingTexts } from './sections';
import SpeakingSection, { type Rail, type SkipReason } from './SpeakingSection';

/** When the countdown turns warm: the last five minutes of a section. */
const LOW_MS = 5 * 60_000;
const RESULTS = VSTEP_SKILLS.length;

/**
 * The test room: listening, reading, writing and speaking in the official order, each on its own clock. A section
 * ends when the learner hands it in or its time is up, and there is no way back to it. Listening and reading are
 * marked at once; writing and speaking go to the AI marker together after the speaking test.
 */
export default function ExamRoom({
  exam,
  onExit,
  onRestart,
}: {
  exam: VstepExam;
  onExit: () => void;
  onRestart: () => void;
}) {
  const bi = useBi();
  const language = useApp((s) => s.settings.language);
  /** 0–3: the skill being taken; 4: the results. */
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [writing, setWriting] = useState<WritingTexts>({ task1: '', task2: '' });
  const [spoken, setSpoken] = useState<SpokenAnswer[] | null>(null);
  const [skipped, setSkipped] = useState<SkipReason | null>(null);
  const [timedOut, setTimedOut] = useState<VstepSkill | null>(null);
  const [confirm, setConfirm] = useState<'submit' | 'exit' | null>(null);
  const [grade, setGrade] = useState<ProductiveGrade | null>(null);
  const [grading, setGrading] = useState(false);
  const [kept, setKept] = useState(false);
  const skill: VstepSkill | undefined = VSTEP_SKILLS[index];

  // Timer callbacks and the grading promise read the latest answers from here, never a stale render.
  const latest = useRef({ answers, writing });
  latest.current = { answers, writing };
  /** When each section started and ended, for the attempt log. */
  const timing = useRef<Partial<Record<VstepSkill, { started: number; ended?: number }>>>({});
  /** The section already handed in; a late timer tick cannot hand it in twice. */
  const handedIn = useRef(-1);
  const recorded = useRef(false);
  const left = useRef(false);

  const begin = () => {
    if (!skill) return;
    const at = Date.now();
    timing.current[skill] = { started: at };
    setDeadline(at + SECTION_MINUTES[skill] * 60_000);
    setNow(at);
    setTimedOut(null);
    setRunning(true);
  };

  /** Hands in the section being taken. Listening and reading go to the attempt log at once, with their mark. */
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
    setTimedOut(byTimer ? skill : null);
    setConfirm(null);
    setRunning(false);
    setIndex(index + 1);
  };

  /** Writing and speaking go to the attempt log once their marks are final. */
  const record = (result: ProductiveGrade, speaking: SpokenAnswer[] | null) => {
    if (recorded.current) return;
    recorded.current = true;
    setKept(true);
    const since = (s: VstepSkill) => {
      const t = timing.current[s];
      return Date.now() - Math.max(1000, (t?.ended ?? 0) - (t?.started ?? 0));
    };
    const writingMark = writingScore(
      taskScore(result.task1.criteria),
      taskScore(result.task2.criteria),
    );
    void logVstepAttempt('writing', writingMark, since('writing'), exam).catch(() => undefined);
    if (speaking && result.speaking)
      void logVstepAttempt(
        'speaking',
        speakingScore(result.speaking.criteria),
        since('speaking'),
        exam,
      ).catch(() => undefined);
  };

  const grade_ = async (speaking: SpokenAnswer[] | null) => {
    setGrading(true);
    const { task1, task2 } = latest.current.writing;
    const result = await gradeProductive(exam, { task1, task2, speaking }, language);
    setGrade(result);
    setGrading(false);
    // An AI that could not be reached may be asked again; anything else is final.
    if (left.current || result.source === 'ai' || result.fallback !== 'unavailable')
      record(result, speaking);
  };

  const finishSpeaking = (result: SpokenAnswer[] | null, reason: SkipReason | null) => {
    if (handedIn.current === RESULTS - 1) return;
    handedIn.current = RESULTS - 1;
    const at = Date.now();
    timing.current.speaking = { started: timing.current.speaking?.started ?? at, ended: at };
    setSpoken(result);
    setSkipped(reason);
    setConfirm(null);
    setRunning(false);
    setIndex(RESULTS);
    void grade_(result);
  };

  const leave = (then: () => void) => {
    left.current = true;
    if (grade && !recorded.current) record(grade, spoken);
    then();
  };

  // The section clock: four ticks a second; at zero the section is handed in as it stands.
  const timed = running && !!skill && skill !== 'speaking';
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

  // Leaving the page mid-test loses the test, so the browser asks first.
  const inTest = index < RESULTS && (index > 0 || running);
  useEffect(() => {
    if (!inTest) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [inTest]);

  const back = useRef(() => undefined as void);
  back.current = () => {
    if (index >= RESULTS) leave(onExit);
    else if (!inTest) onExit();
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
      <FocusTop
        onBack={() => back.current()}
        backLabel={
          index >= RESULTS
            ? bi('Về trang VSTEP', 'Back to VSTEP')
            : bi('Thoát bài thi', 'Leave the test')
        }
        {...rail}
      />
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
          <button
            type="button"
            className="primary focus-go is-danger"
            onClick={() => leave(onExit)}
          >
            {bi('Thoát', 'Leave')}
          </button>
        </div>
      </FocusFoot>
    ) : null;

  const label = bi('Thi thử VSTEP', 'VSTEP mock test');

  // ---------------------------------------------------------------- results
  if (!skill)
    return (
      <FocusLayer label={label} skill="vstep">
        {head({
          label: bi('Bài thi', 'The test'),
          done: RESULTS,
          total: RESULTS,
          valueText: bi('Đã xong cả bốn kỹ năng', 'All four skills done'),
          count: `${RESULTS}/${RESULTS}`,
        })}
        <Results
          exam={exam}
          answers={answers}
          writing={writing}
          spoken={spoken}
          skipped={skipped}
          grade={grade}
          grading={grading}
          kept={kept}
          onRegrade={() => void grade_(spoken)}
          onKeep={() => grade && record(grade, spoken)}
        />
        <FocusFoot>
          <button type="button" className="focus-alt" onClick={() => leave(onExit)}>
            {bi('Về trang VSTEP', 'Back to VSTEP')}
          </button>
          <button
            type="button"
            className="primary focus-go"
            disabled={grading}
            onClick={() => leave(onRestart)}
          >
            {bi('Thi lại', 'Take the test again')}
          </button>
        </FocusFoot>
      </FocusLayer>
    );

  // ---------------------------------------------------------------- speaking, once started
  const canRecognise = !!recognitionClass();
  if (skill === 'speaking' && running)
    return (
      <FocusLayer label={label} skill="vstep">
        <SpeakingSection
          exam={exam}
          head={head}
          foot={exitFoot}
          onDone={(result) => finishSpeaking(result, null)}
          onSkip={(reason) => finishSpeaking(null, reason)}
        />
      </FocusLayer>
    );

  const total = SECTION_MINUTES[skill] * 60_000;
  const remaining = running ? Math.max(0, deadline - now) : total;
  const rail: Rail = running
    ? {
        label: bi(`Thời gian còn lại phần ${name(skill)}`, `Time left for ${name(skill)}`),
        done: remaining / 1000,
        total: total / 1000,
        valueText: bi(`Còn ${clock(remaining)}`, `${clock(remaining)} left`),
        count: clock(remaining),
        timer: true,
        low: remaining <= LOW_MS,
      }
    : {
        label: bi(`Thời gian phần ${name(skill)}`, `Time for ${name(skill)}`),
        done: total / 1000,
        total: total / 1000,
        valueText: bi(
          `${SECTION_MINUTES[skill]} phút, chưa bắt đầu`,
          `${SECTION_MINUTES[skill]} minutes, not started`,
        ),
        count: clock(total),
        timer: true,
      };

  // ---------------------------------------------------------------- before a section
  if (!running)
    return (
      <FocusLayer label={label} skill="vstep">
        {head(rail)}
        <Ready skill={skill} index={index} timedOut={timedOut} canRecognise={canRecognise} />
        {exitFoot ?? (
          <FocusFoot>
            <p className="focus-status">
              {skill === 'speaking' && !canRecognise
                ? bi(
                    'Trình duyệt này không ghi được lời nói, nên phần Nói được bỏ qua.',
                    'This browser cannot write down speech, so the speaking test is skipped.',
                  )
                : bi(
                    `Đồng hồ ${SECTION_MINUTES[skill]} phút chạy khi bạn bấm bắt đầu.`,
                    `The ${SECTION_MINUTES[skill]}-minute clock starts when you begin.`,
                  )}
            </p>
            {skill === 'speaking' && !canRecognise ? (
              <button
                type="button"
                className="primary focus-go"
                onClick={() => finishSpeaking(null, 'unsupported')}
              >
                {bi('Xem kết quả', 'See the results')}
              </button>
            ) : (
              <button type="button" className="primary focus-go" onClick={begin} autoFocus>
                {bi(`Bắt đầu phần ${name(skill)}`, `Start ${name(skill)}`)}
              </button>
            )}
          </FocusFoot>
        )}
      </FocusLayer>
    );

  // ---------------------------------------------------------------- a timed section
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
          `Bài 1: ${countWords(writing.task1)}/${exam.writing.task1.minWords} từ · Bài 2: ${countWords(writing.task2)}/${exam.writing.task2.minWords} từ`,
          `Task 1: ${countWords(writing.task1)}/${exam.writing.task1.minWords} words · Task 2: ${countWords(writing.task2)}/${exam.writing.task2.minWords} words`,
        )
      : bi(
          `Đã trả lời ${questions.length - blank}/${questions.length} câu`,
          `${questions.length - blank} of ${questions.length} answered`,
        );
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
                {bi(`Nộp phần ${name(skill)}?`, `Hand in ${name(skill)}?`)} {warning}{' '}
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
                {bi('Nộp bài', 'Hand in')}
              </button>
            </div>
          </FocusFoot>
        ) : (
          <FocusFoot>
            <p className="focus-status" aria-live="off">
              {status}
            </p>
            <button type="button" className="primary focus-go" onClick={() => setConfirm('submit')}>
              {bi(`Nộp phần ${name(skill)}`, `Hand in ${name(skill)}`)}
            </button>
          </FocusFoot>
        ))}
    </FocusLayer>
  );
}

/** What a section holds and how long it takes, before its clock starts. */
function Ready({
  skill,
  index,
  timedOut,
  canRecognise,
}: {
  skill: VstepSkill;
  index: number;
  timedOut: VstepSkill | null;
  canRecognise: boolean;
}) {
  const bi = useBi();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [skill]);
  const points: Record<VstepSkill, [string, string][]> = {
    listening: [
      [
        'Phần 1: tám thông báo, hướng dẫn hoặc trao đổi ngắn, mỗi đoạn một câu hỏi.',
        'Part 1: eight short announcements, instructions or exchanges, one question each.',
      ],
      [
        'Phần 2: ba hội thoại, mỗi đoạn bốn câu hỏi.',
        'Part 2: three conversations, four questions each.',
      ],
      [
        'Phần 3: ba bài nói hoặc bài giảng, mỗi bài năm câu hỏi.',
        'Part 3: three talks or lectures, five questions each.',
      ],
      [
        'Mỗi đoạn chỉ phát một lần: đọc trước câu hỏi rồi bấm Nghe. Dùng tai nghe nếu có.',
        'Each recording plays once: read its questions first, then press Play. Use headphones if you can.',
      ],
    ],
    reading: [
      [
        'Bốn bài đọc, mỗi bài khoảng 400–500 từ và mười câu hỏi.',
        'Four texts of about 400–500 words, ten questions each.',
      ],
      [
        'Chuyển bài bằng các nút Bài 1–4; câu trả lời được giữ khi chuyển.',
        'Move between texts with the Text 1–4 buttons; your answers are kept.',
      ],
    ],
    writing: [
      [
        'Bài 1: viết thư hoặc email, ít nhất 120 từ, nên dành khoảng 20 phút.',
        'Task 1: a letter or email of at least 120 words, about 20 minutes.',
      ],
      [
        'Bài 2: viết bài luận, ít nhất 250 từ, khoảng 40 phút; điểm Bài 2 nhân đôi.',
        'Task 2: an essay of at least 250 words, about 40 minutes; it counts double.',
      ],
      [
        'Chấm theo bốn tiêu chí: hoàn thành yêu cầu, tổ chức bài, từ vựng, ngữ pháp.',
        'Marked on four criteria: task fulfilment, organisation, vocabulary and grammar.',
      ],
    ],
    speaking: [
      [
        'Phần 1 (3 phút): sáu câu hỏi về hai chủ đề quen thuộc.',
        'Part 1 (3 minutes): six questions on two everyday topics.',
      ],
      [
        'Phần 2 (4 phút): một phút chuẩn bị, rồi chọn và bảo vệ một giải pháp.',
        'Part 2 (4 minutes): one minute to prepare, then choose a solution and defend it.',
      ],
      [
        'Phần 3 (5 phút): một phút chuẩn bị, nói về chủ đề tối đa hai phút, rồi trả lời câu hỏi mở rộng.',
        'Part 3 (5 minutes): one minute to prepare, up to two minutes on the topic, then follow-up questions.',
      ],
      [
        'Giám khảo đọc câu hỏi; máy nghe và chép lại lời bạn bằng nhận dạng giọng nói của trình duyệt (Chrome, Edge). Âm thanh không được lưu.',
        "The examiner reads each question; your words are written down by the browser's speech recognition (Chrome, Edge). No sound is kept.",
      ],
    ],
  };
  const meta: Record<VstepSkill, [string, string]> = {
    listening: ['40 phút · 3 phần · 35 câu', '40 minutes · 3 parts · 35 questions'],
    reading: ['60 phút · 4 bài · 40 câu', '60 minutes · 4 texts · 40 questions'],
    writing: ['60 phút · 2 bài viết', '60 minutes · 2 tasks'],
    speaking: ['12 phút · 3 phần', '12 minutes · 3 parts'],
  };
  return (
    <div className="focus-body">
      <div className="focus-col vstep-ready" data-skill={skill}>
        {timedOut && (
          <p className="notice" role="status">
            {bi(
              `Hết giờ phần ${skillNames[timedOut][0]}: bài đã được tự động nộp.`,
              `Time is up for ${skillNames[timedOut][1]}: it was handed in automatically.`,
            )}
          </p>
        )}
        <p className="focus-eyebrow">
          <span className="focus-mode">
            <SkillIcon skill={skill} size={18} />
            {bi(`Kỹ năng ${index + 1}/4`, `Skill ${index + 1} of 4`)}
          </span>
          <span className="focus-meta">{bi(...meta[skill])}</span>
        </p>
        <h2 className="focus-question" ref={heading} tabIndex={-1}>
          {bi(`Phần thi ${skillNames[skill][0]}`, `The ${skillNames[skill][1].toLowerCase()} test`)}
        </h2>
        <ul className="vstep-points">
          {points[skill].map(([vi, en]) => (
            <li key={en}>{bi(vi, en)}</li>
          ))}
        </ul>
        {skill === 'speaking' && !canRecognise && (
          <p className="notice error">
            {bi(
              'Trình duyệt này không có nhận dạng giọng nói. Hãy dùng Chrome hoặc Edge trên máy tính để thi phần Nói; kết quả lần này sẽ có Nghe, Đọc và Viết.',
              'This browser has no speech recognition. Use Chrome or Edge on a computer for the speaking test; this time the results cover listening, reading and writing.',
            )}
          </p>
        )}
      </div>
    </div>
  );
}
