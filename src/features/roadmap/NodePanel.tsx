import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { vocabulary } from '../../data/content';
import { topicVi, useBi } from '../../i18n';
import {
  GATE_PASS,
  gateQuiz,
  type Activity,
  type GateNode,
  type Journey,
  type JourneyNode,
  type JourneyProgress,
  type LessonActivity,
  type WordsActivity,
} from '../../services/journey';
import { db, logAttempt } from '../../services/storage';
import { selectStudyGroup, studyScope } from '../../services/vocabularyStudy';
import { GateIcon, type World } from './worlds';

const kindIcon: Record<Activity['kind'], IconName> = {
  words: 'vocabulary',
  reading: 'reading',
  listening: 'listening',
  speaking: 'speaking',
  writing: 'writing',
  tense: 'grammar',
};
const kindName: Record<Exclude<Activity['kind'], 'words'>, [string, string]> = {
  reading: ['Đọc', 'Reading'],
  listening: ['Nghe', 'Listening'],
  speaking: ['Nói', 'Speaking'],
  writing: ['Viết', 'Writing'],
  tense: ['Thì', 'Tense'],
};
const CONFETTI = Array.from({ length: 16 }, (_, i) => ({
  x: Math.round(Math.sin(i * 2.3) * 150),
  y: -Math.round(60 + ((i * 41) % 70)),
  r: (i * 71) % 360,
  d: (i % 5) * 50,
}));

/** The selected stop on the map: a day's activities to open, or a gate to play. */
export function NodePanel({
  journey,
  progress,
  node,
  world,
  signedIn,
  onClose,
  onContinue,
}: {
  journey: Journey;
  progress: JourneyProgress;
  node: JourneyNode;
  world: World;
  signedIn: boolean;
  onClose: () => void;
  onContinue: () => void;
}) {
  const bi = useBi();
  // The parent keys this panel by node, so choosing another stop always starts on its summary.
  const [playing, setPlaying] = useState(false);
  const state = progress.state(node);
  const index = journey.nodes.indexOf(node);
  const previous = index > 0 ? journey.nodes[index - 1] : null;
  const guestLocked = !signedIn && index > 0;
  const stage = journey.path.stages[node.stage];
  const nodeName = (n: JourneyNode) =>
    n.type === 'day'
      ? bi(`Ngày ${n.number}`, `Day ${n.number}`)
      : n.final
        ? bi('Cửa ải cuối', 'Final gate')
        : bi(`Cửa ải ${n.week}`, `Gate ${n.week}`);

  const chip =
    state === 'done'
      ? bi('Đã xong', 'Done')
      : state === 'current' && !guestLocked
        ? node.type === 'gate'
          ? bi('Đang chờ bạn', 'Waiting for you')
          : bi('Đang học', 'In progress')
        : bi('Chưa mở', 'Locked');

  return (
    <section className="rm-panel" aria-labelledby="rm-panel-title" data-type={node.type}>
      <header className="rm-panel-head">
        <span className="rm-panel-badge" aria-hidden="true">
          {node.type === 'gate' ? <GateIcon theme={world.theme} size={26} /> : node.number}
        </span>
        <div>
          <h2 id="rm-panel-title" tabIndex={-1}>
            {nodeName(node)}
            {node.type === 'gate' && <span> · {bi(...world.gate)}</span>}
          </h2>
          <p>
            {bi(`Tuần ${node.week}`, `Week ${node.week}`)} ·{' '}
            {bi(`Chặng ${node.stage + 1}`, `Stage ${node.stage + 1}`)}:{' '}
            {bi(stage.title.vi, stage.title.en)}
          </p>
        </div>
        <span className="rm-chip" data-state={guestLocked && state !== 'done' ? 'locked' : state}>
          {chip}
        </span>
        <button type="button" className="rm-panel-close" onClick={onClose}>
          <SkillIcon skill="close" size={18} />
          <span className="rm-sr">{bi('Đóng', 'Close')}</span>
        </button>
      </header>

      {node.type === 'day' ? (
        <DayActivities
          node={node}
          progress={progress}
          open={!guestLocked && state !== 'locked'}
          signedIn={signedIn}
        />
      ) : playing ? (
        <GateQuiz
          gate={node}
          onExit={() => setPlaying(false)}
          onPassed={() => {
            setPlaying(false);
            onContinue();
          }}
        />
      ) : (
        <GateSummary
          gate={node}
          best={progress.best(node)}
          canPlay={!guestLocked && state !== 'locked'}
          state={state}
          onPlay={() => setPlaying(true)}
        />
      )}

      {guestLocked && state !== 'done' ? (
        <p className="rm-note">
          <SkillIcon skill="lock" size={16} />
          <span>
            {bi(
              'Khách học thử được Ngày 1. Đăng nhập để đi tiếp hành trình và lưu tiến độ.',
              'Guests can try Day 1. Sign in to continue the journey and keep your progress.',
            )}{' '}
            <Link to="/login?next=/roadmap">{bi('Đăng nhập', 'Sign in')}</Link>
          </span>
        </p>
      ) : (
        state === 'locked' &&
        previous && (
          <p className="rm-note">
            <SkillIcon skill="lock" size={16} />
            <span>
              {bi(
                `Hoàn thành ${nodeName(previous)} để mở.`,
                `Finish ${nodeName(previous)} to open this.`,
              )}
            </span>
          </p>
        )
      )}
    </section>
  );
}

function DayActivities({
  node,
  progress,
  open,
  signedIn,
}: {
  node: Extract<JourneyNode, { type: 'day' }>;
  progress: JourneyProgress;
  open: boolean;
  signedIn: boolean;
}) {
  const bi = useBi();
  const navigate = useNavigate();
  const filter = useApp((s) => s.filter);
  const [busy, setBusy] = useState(false);

  async function openWords(activity: WordsActivity) {
    setBusy(true);
    filter(activity.level, activity.topic);
    try {
      // Select the same group on the vocabulary page; the learner's own words of this topic come last there.
      const custom = await db.words.toArray();
      const words = [...vocabulary, ...custom].filter(
        (w) => w.level === activity.level && w.topic === activity.topic,
      );
      await selectStudyGroup(studyScope(activity.level, activity.topic), words, activity.groupId);
    } catch {
      // The library changed since the map was drawn: the page still opens on this level and topic.
    }
    navigate('/vocabulary');
  }

  function openLesson(activity: LessonActivity) {
    filter(activity.level, 'all');
    navigate(
      activity.kind === 'tense'
        ? `/grammar?part=tenses&tense=${activity.lessonId}`
        : `/${activity.kind}?lesson=${activity.lessonId}`,
    );
  }

  return (
    <ol className="rm-activities">
      {node.activities.map((activity) => {
        const done = progress.activityDone(activity);
        const words = activity.kind === 'words' ? progress.wordsDone(activity) : 0;
        // Guests practise vocabulary only; every other lesson page asks them to sign in.
        const needsAccount = !signedIn && activity.kind !== 'words';
        return (
          <li key={activity.id} data-done={done || undefined}>
            <span className="rm-activity-icon" aria-hidden="true">
              <SkillIcon skill={done ? 'check' : kindIcon[activity.kind]} size={18} />
            </span>
            <div className="rm-activity-text">
              {activity.kind === 'words' ? (
                <>
                  <strong>
                    {bi(
                      `${activity.words.length} từ: ${topicVi[activity.topic] ?? activity.topic}`,
                      `${activity.words.length} words: ${activity.topic}`,
                    )}
                  </strong>
                  <small>
                    {activity.level} · {bi(`Nhóm ${activity.group}`, `Group ${activity.group}`)} ·{' '}
                    {bi(
                      `${words}/${activity.words.length} từ đã học`,
                      `${words} of ${activity.words.length} words studied`,
                    )}
                  </small>
                  <span
                    className="rm-activity-meter"
                    aria-hidden="true"
                    style={{ '--share': words / activity.words.length } as CSSProperties}
                  />
                </>
              ) : (
                <>
                  <strong>
                    {bi(...kindName[activity.kind])}: {activity.title}
                  </strong>
                  <small>
                    {activity.level} ·{' '}
                    {done ? bi('Đã làm', 'Done') : bi('Chưa làm', 'Not done yet')}
                  </small>
                </>
              )}
            </div>
            {open &&
              (needsAccount ? (
                <Link className="rm-activity-go is-quiet" to="/login?next=/roadmap">
                  <SkillIcon skill="lock" size={14} />
                  {bi('Đăng nhập', 'Sign in')}
                </Link>
              ) : (
                <button
                  type="button"
                  className={done ? 'rm-activity-go is-quiet' : 'rm-activity-go'}
                  disabled={busy}
                  onClick={() =>
                    activity.kind === 'words' ? void openWords(activity) : openLesson(activity)
                  }
                >
                  {done
                    ? bi('Làm lại', 'Again')
                    : activity.kind === 'words'
                      ? bi('Học từ', 'Study')
                      : bi('Mở bài', 'Open')}
                </button>
              ))}
          </li>
        );
      })}
    </ol>
  );
}

function GateSummary({
  gate,
  best,
  canPlay,
  state,
  onPlay,
}: {
  gate: GateNode;
  best: number | null;
  canPlay: boolean;
  state: string;
  onPlay: () => void;
}) {
  const bi = useBi();
  return (
    <div className="rm-gate">
      <p>
        {gate.final
          ? bi(
              `${gate.questions} câu hỏi về nghĩa của các từ trong chặng cuối. Đạt từ ${GATE_PASS}% là hoàn thành lộ trình.`,
              `${gate.questions} questions on the meaning of the final stage's words. Score ${GATE_PASS}% or more to finish the path.`,
            )
          : bi(
              `${gate.questions} câu hỏi về nghĩa của các từ đã học trong tuần ${gate.week}. Đạt từ ${GATE_PASS}% để mở tuần ${gate.week + 1}.`,
              `${gate.questions} questions on the meaning of the words from week ${gate.week}. Score ${GATE_PASS}% or more to open week ${gate.week + 1}.`,
            )}
      </p>
      {best !== null && (
        <p className="rm-gate-best">
          {bi('Điểm cao nhất', 'Best score')}: <strong>{best}%</strong>
        </p>
      )}
      {canPlay && (
        <button type="button" className="rm-play" onClick={onPlay}>
          <SkillIcon skill="play" size={18} />
          {state === 'done'
            ? bi('Vượt lại cửa ải', 'Play it again')
            : bi('Vào cửa ải', 'Enter the gate')}
        </button>
      )}
    </div>
  );
}

function GateQuiz({
  gate,
  onExit,
  onPassed,
}: {
  gate: GateNode;
  onExit: () => void;
  onPassed: () => void;
}) {
  const bi = useBi();
  const [round, setRound] = useState(0);
  const [questions, setQuestions] = useState(() => gateQuiz(gate));
  const [started, setStarted] = useState(() => Date.now());
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [score, setScore] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);
  const question = questions[index];

  useEffect(() => {
    optionsRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [index, round]);

  if (!questions.length)
    return (
      <p className="rm-note">
        {bi('Tuần này chưa có từ nào để kiểm tra.', 'This week has no words to check yet.')}
      </p>
    );

  async function next() {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    const result = Math.round((correct / questions.length) * 100);
    setScore(result);
    try {
      await logAttempt('vocabulary', result, started, gate.label);
    } catch {
      setSaveFailed(true);
    }
  }

  function again() {
    setQuestions(gateQuiz(gate));
    setStarted(Date.now());
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setScore(null);
    setSaveFailed(false);
    setRound((r) => r + 1);
  }

  if (score !== null) {
    const passed = score >= GATE_PASS;
    return (
      <div className="rm-quiz-result" data-passed={passed || undefined} role="status">
        {passed && (
          <span className="rm-confetti" aria-hidden="true">
            {CONFETTI.map((piece, i) => (
              <i
                key={i}
                style={
                  {
                    '--x': `${piece.x}px`,
                    '--y': `${piece.y}px`,
                    '--r': `${piece.r}deg`,
                    '--delay': `${piece.d}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </span>
        )}
        <strong className="rm-quiz-score">{score}%</strong>
        <p>
          {passed
            ? gate.final
              ? bi(
                  'Bạn đã qua cửa ải cuối và hoàn thành lộ trình!',
                  'You passed the final gate and finished the path!',
                )
              : bi(
                  `Qua cửa ải! Tuần ${gate.week + 1} đã mở.`,
                  `Gate cleared! Week ${gate.week + 1} is open.`,
                )
            : bi(
                `Cần từ ${GATE_PASS}% để qua. Ôn lại các từ của tuần ${gate.week} rồi thử lại nhé.`,
                `You need ${GATE_PASS}% to pass. Review week ${gate.week}'s words and try again.`,
              )}
        </p>
        {saveFailed && (
          <p className="rm-note" role="alert">
            {bi(
              'Chưa lưu được kết quả. Thử lại cửa ải để lưu.',
              'The result was not saved. Play the gate again to save it.',
            )}
          </p>
        )}
        <div className="rm-quiz-actions">
          {passed ? (
            <button type="button" className="rm-play" onClick={onPassed}>
              {bi('Tiếp tục hành trình', 'Continue the journey')}
              <SkillIcon skill="arrow" size={18} />
            </button>
          ) : (
            <button type="button" className="rm-play" onClick={again}>
              <SkillIcon skill="sync" size={18} />
              {bi('Thử lại', 'Try again')}
            </button>
          )}
          <button type="button" className="rm-quiet" onClick={onExit}>
            {bi('Đóng', 'Close')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rm-quiz">
      <div className="rm-quiz-top">
        <span>
          {bi(
            `Câu ${index + 1}/${questions.length}`,
            `Question ${index + 1} of ${questions.length}`,
          )}
        </span>
        <progress
          value={index + (picked === null ? 0 : 1)}
          max={questions.length}
          aria-label={bi('Tiến độ cửa ải', 'Gate progress')}
        />
      </div>
      <p className="rm-quiz-word">
        <strong lang="en">{question.word.word}</strong>
        <small>
          {question.word.ipa} · {question.word.pos}
        </small>
      </p>
      <p className="rm-quiz-ask">{bi('Nghĩa của từ này là gì?', 'What does this word mean?')}</p>
      <div
        className="rm-quiz-options"
        ref={optionsRef}
        role="group"
        aria-label={bi('Các lựa chọn', 'Options')}
      >
        {question.options.map((option, i) => {
          const result =
            picked === null
              ? undefined
              : i === question.answer
                ? 'right'
                : i === picked
                  ? 'wrong'
                  : undefined;
          return (
            <button
              key={`${round}-${index}-${i}`}
              type="button"
              data-result={result}
              aria-pressed={picked === i}
              disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                if (i === question.answer) setCorrect((c) => c + 1);
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="rm-quiz-next">
          <p role="status">
            {picked === question.answer
              ? bi('Chính xác!', 'Correct!')
              : bi(
                  `Chưa đúng. Đáp án: ${question.options[question.answer]}`,
                  `Not quite. Answer: ${question.options[question.answer]}`,
                )}
          </p>
          <button type="button" className="rm-play" onClick={() => void next()}>
            {index + 1 < questions.length
              ? bi('Câu tiếp', 'Next')
              : bi('Xem kết quả', 'See the result')}
            <SkillIcon skill="arrow" size={18} />
          </button>
        </div>
      )}
      <button type="button" className="rm-quiet rm-quiz-exit" onClick={onExit}>
        {bi('Thoát cửa ải', 'Leave the gate')}
      </button>
    </div>
  );
}
