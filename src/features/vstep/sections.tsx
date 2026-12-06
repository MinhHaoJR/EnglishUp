import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import {
  VSTEP_LISTENING_PARTS,
  type Question,
  type VstepExam,
  type VstepRecording,
} from '../../data/schema';
import { useBi } from '../../i18n';
import { countWords } from '../../services/feedback';
import {
  createListeningPlayer,
  splitSentences,
  type ListeningPlayer,
  type PlayerState,
} from '../../services/listeningPlayer';
import { WRITING_MINUTES } from '../../services/vstep';

type Answers = Record<string, string>;
type OnAnswer = (id: string, option: string) => void;
const LETTERS = 'ABCD';

/** The number each question has in its skill: 1–35 in listening, 1–40 in reading. */
export function questionNumbers(groups: { questions: Question[] }[]) {
  const numbers = new Map<string, number>();
  for (const q of groups.flatMap((g) => g.questions)) numbers.set(q.id, numbers.size + 1);
  return numbers;
}
const answered = (questions: Question[], answers: Answers) =>
  questions.filter((q) => answers[q.id]).length;

/** One multiple-choice question: four options A–D as radio buttons, so arrow keys move between them. */
export function ChoiceQuestion({
  number,
  question,
  answer,
  onAnswer,
}: {
  number: number;
  question: Question;
  answer: string | undefined;
  onAnswer: OnAnswer;
}) {
  const bi = useBi();
  return (
    <fieldset className="vstep-q">
      <legend>
        <span className="vstep-q-no">
          <span className="sr-only">{bi('Câu', 'Question')} </span>
          {number}
        </span>
        <span className="vstep-q-text" lang="en">
          {question.prompt}
        </span>
      </legend>
      <div className="vstep-options">
        {question.options!.map((option, i) => (
          <label key={option} className="vstep-option">
            <input
              type="radio"
              name={question.id}
              value={option}
              checked={answer === option}
              onChange={() => onAnswer(question.id, option)}
            />
            <span className="vstep-letter" aria-hidden="true">
              {LETTERS[i]}
            </span>
            <span lang="en">{option}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Buttons that switch between the parts of a section, with how much of each is done. */
function Switch({
  label,
  items,
  current,
  onPick,
}: {
  label: string;
  items: { key: string; name: string; meta: string; complete?: boolean }[];
  current: string;
  onPick: (key: string) => void;
}) {
  return (
    <div className="vstep-switch" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.key === current}
          className={item.complete ? 'is-complete' : undefined}
          onClick={() => onPick(item.key)}
        >
          <span>{item.name}</span>
          <small>{item.meta}</small>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- listening

const speechOn = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/**
 * One recording: heard once, as in the test. Play is the only control; if the voice stops by itself (an error, or
 * another page's speech), the learner carries on from the sentence it stopped in. Without speech the script is shown.
 */
function RecordingCard({
  recording,
  title,
  numbers,
  busy,
  onPlaying,
  answers,
  onAnswer,
}: {
  recording: VstepRecording;
  title: string;
  numbers: Map<string, number>;
  busy: boolean;
  onPlaying: (id: string, on: boolean) => void;
  answers: Answers;
  onAnswer: OnAnswer;
}) {
  const bi = useBi();
  const accent = useApp((s) => s.settings.accent);
  const sentences = useMemo(() => splitSentences(recording.lines), [recording]);
  const [player, setPlayer] = useState<ListeningPlayer>();
  const [state, setState] = useState<PlayerState>({
    status: 'idle',
    index: 0,
    single: false,
    failed: false,
  });
  // Made in an effect, so a remount never keeps talking; the test plays at the normal speed.
  useEffect(() => {
    const made = createListeningPlayer({
      sentences,
      speakers: recording.speakers,
      accent,
      rate: 1,
      onChange: setState,
    });
    setPlayer(made);
    setState(made.state);
    return () => made.dispose();
  }, [sentences, recording.speakers, accent]);
  const playing = state.status === 'playing';
  useEffect(() => onPlaying(recording.id, playing), [onPlaying, recording.id, playing]);
  const statusId = useId();
  const canSpeak = speechOn();
  const first = numbers.get(recording.questions[0].id)!;
  const last = first + recording.questions.length - 1;
  const { status } = state;
  const at = Math.min(state.index + 1, sentences.length);

  return (
    <section className="focus-sheet vstep-record" aria-label={title}>
      <header className="vstep-record-head">
        <h3>{title}</h3>
        <span className="focus-meta">
          {first === last
            ? bi(`Câu ${first}`, `Question ${first}`)
            : bi(`Câu ${first}–${last}`, `Questions ${first}–${last}`)}
        </span>
      </header>
      {canSpeak ? (
        <div className="vstep-play">
          <button
            type="button"
            className={status === 'ended' ? 'vstep-play-button is-heard' : 'vstep-play-button'}
            disabled={playing || status === 'ended' || busy}
            aria-describedby={statusId}
            onClick={() => player?.play()}
          >
            <SkillIcon
              skill={status === 'ended' ? 'check' : playing ? 'speaker' : 'play'}
              size={20}
            />
            {status === 'ended'
              ? bi('Đã nghe', 'Heard')
              : playing
                ? bi('Đang phát', 'Playing')
                : status === 'paused'
                  ? bi('Nghe tiếp', 'Continue')
                  : bi('Nghe', 'Play')}
          </button>
          <p id={statusId} className="vstep-play-status" aria-live="polite">
            {playing
              ? bi(`Câu ${at}/${sentences.length}`, `Sentence ${at} of ${sentences.length}`)
              : status === 'paused'
                ? state.failed
                  ? bi(
                      'Giọng đọc bị lỗi giữa chừng. Bấm Nghe tiếp để nghe từ câu đó.',
                      'The voice failed part-way. Press Continue to hear the rest from that sentence.',
                    )
                  : bi(
                      'Âm thanh bị ngắt. Bấm Nghe tiếp để nghe nốt.',
                      'The sound was cut off. Press Continue to hear the rest.',
                    )
                : status === 'ended'
                  ? bi('Đoạn này đã nghe xong.', 'This recording has been played.')
                  : busy
                    ? bi('Đợi đoạn đang phát kết thúc.', 'Wait for the recording that is playing.')
                    : bi('Chỉ nghe một lần.', 'Played once only.')}
          </p>
        </div>
      ) : (
        <div className="vstep-script">
          <p className="vstep-script-note">
            {bi(
              'Thiết bị không có giọng đọc, nên bản ghi hiện dưới dạng chữ.',
              'This device has no speech voice, so the recording is shown as text.',
            )}
          </p>
          {recording.lines.map((line, i) => (
            <p key={i} lang="en">
              <strong>{line.speaker}:</strong> {line.text}
            </p>
          ))}
        </div>
      )}
      <div className="vstep-questions">
        {recording.questions.map((q) => (
          <ChoiceQuestion
            key={q.id}
            number={numbers.get(q.id)!}
            question={q}
            answer={answers[q.id]}
            onAnswer={onAnswer}
          />
        ))}
      </div>
    </section>
  );
}

const recordingName = (part: number, i: number, bi: (vi: string, en: string) => string) =>
  part === 1
    ? bi(`Đoạn ${i + 1}`, `Recording ${i + 1}`)
    : part === 2
      ? bi(`Hội thoại ${i + 1}`, `Conversation ${i + 1}`)
      : bi(`Bài nói ${i + 1}`, `Talk ${i + 1}`);

export function ListeningSection({
  exam,
  answers,
  onAnswer,
}: {
  exam: VstepExam;
  answers: Answers;
  onAnswer: OnAnswer;
}) {
  const bi = useBi();
  const [part, setPart] = useState('1');
  const [playing, setPlaying] = useState<string | null>(null);
  const report = useCallback(
    (id: string, on: boolean) => setPlaying((now) => (on ? id : now === id ? null : now)),
    [],
  );
  const numbers = useMemo(() => questionNumbers(exam.listening), [exam]);
  const parts = VSTEP_LISTENING_PARTS.map(({ part: number }) => {
    const recordings = exam.listening.filter((r) => r.part === number);
    const questions = recordings.flatMap((r) => r.questions);
    return { number, recordings, questions };
  });
  const briefs: Record<number, [string, string]> = {
    1: [
      'Tám thông báo, hướng dẫn hoặc đoạn trao đổi ngắn; mỗi đoạn một câu hỏi.',
      'Eight short announcements, instructions or exchanges, one question each.',
    ],
    2: ['Ba đoạn hội thoại; mỗi đoạn bốn câu hỏi.', 'Three conversations, four questions each.'],
    3: [
      'Ba bài nói hoặc bài giảng; mỗi bài năm câu hỏi.',
      'Three talks or lectures, five questions each.',
    ],
  };

  return (
    <div className="focus-body">
      <div className="focus-col is-wide vstep-col">
        <Switch
          label={bi('Các phần của bài nghe', 'Parts of the listening test')}
          current={part}
          onPick={setPart}
          items={parts.map((p) => ({
            key: String(p.number),
            name: bi(`Phần ${p.number}`, `Part ${p.number}`),
            meta: `${answered(p.questions, answers)}/${p.questions.length}`,
            complete: answered(p.questions, answers) === p.questions.length,
          }))}
        />
        {/* Every part stays mounted, so a recording keeps playing while the learner looks at another part. */}
        {parts.map((p) => (
          <div key={p.number} className="vstep-part" hidden={part !== String(p.number)}>
            <p className="vstep-brief">{bi(...briefs[p.number])}</p>
            {p.recordings.map((recording, i) => (
              <RecordingCard
                key={recording.id}
                recording={recording}
                title={recordingName(p.number, i, bi)}
                numbers={numbers}
                busy={playing !== null && playing !== recording.id}
                onPlaying={report}
                answers={answers}
                onAnswer={onAnswer}
              />
            ))}
            {p.number < parts.length && (
              <div className="focus-pager vstep-next">
                <button type="button" onClick={() => setPart(String(p.number + 1))}>
                  {bi(`Sang Phần ${p.number + 1}`, `On to Part ${p.number + 1}`)}
                  <SkillIcon skill="arrow" size={18} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- reading

export function ReadingSection({
  exam,
  answers,
  onAnswer,
}: {
  exam: VstepExam;
  answers: Answers;
  onAnswer: OnAnswer;
}) {
  const bi = useBi();
  const [at, setAt] = useState(0);
  const numbers = useMemo(() => questionNumbers(exam.reading), [exam]);
  const passage = exam.reading[at];
  const first = numbers.get(passage.questions[0].id)!;
  const titleId = useId();
  return (
    <div className="focus-body is-split">
      <div className="focus-split">
        <div className="focus-pane" key={`text-${at}`}>
          <Switch
            label={bi('Các bài đọc', 'Reading passages')}
            current={String(at)}
            onPick={(key) => setAt(Number(key))}
            items={exam.reading.map((p, i) => ({
              key: String(i),
              name: bi(`Bài ${i + 1}`, `Text ${i + 1}`),
              meta: `${answered(p.questions, answers)}/${p.questions.length}`,
              complete: answered(p.questions, answers) === p.questions.length,
            }))}
          />
          <article className="focus-sheet is-capped vstep-passage" aria-labelledby={titleId}>
            <p className="focus-meta">
              {bi(
                `Bài ${at + 1}/${exam.reading.length} · Câu ${first}–${first + passage.questions.length - 1}`,
                `Text ${at + 1} of ${exam.reading.length} · Questions ${first}–${first + passage.questions.length - 1}`,
              )}
            </p>
            <h2 id={titleId} lang="en">
              {passage.title}
            </h2>
            <div className="prose" lang="en">
              {passage.text
                .split(/\n\s*\n/)
                .filter((p) => p.trim())
                .map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
            </div>
          </article>
        </div>
        <div className="focus-pane vstep-question-pane" key={`questions-${at}`}>
          {passage.questions.map((q) => (
            <ChoiceQuestion
              key={q.id}
              number={numbers.get(q.id)!}
              question={q}
              answer={answers[q.id]}
              onAnswer={onAnswer}
            />
          ))}
          <div className="focus-pager">
            <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)}>
              <SkillIcon skill="arrow" size={18} />
              {bi('Bài trước', 'Previous text')}
            </button>
            <button
              type="button"
              disabled={at === exam.reading.length - 1}
              onClick={() => setAt(at + 1)}
            >
              {bi('Bài tiếp theo', 'Next text')}
              <SkillIcon skill="arrow" size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- writing

export type WritingTexts = { task1: string; task2: string };

export function WritingSection({
  exam,
  texts,
  onChange,
}: {
  exam: VstepExam;
  texts: WritingTexts;
  onChange: (task: keyof WritingTexts, text: string) => void;
}) {
  const bi = useBi();
  const [task, setTask] = useState<keyof WritingTexts>('task1');
  const sheet = exam.writing[task];
  const number = task === 'task1' ? 1 : 2;
  const words = countWords(texts[task]);
  const fieldId = useId();
  const countId = useId();
  return (
    <div className="focus-body is-split">
      <div className="focus-split">
        <div className="focus-pane" key={`task-${task}`}>
          <Switch
            label={bi('Các bài viết', 'Writing tasks')}
            current={task}
            onPick={(key) => setTask(key as keyof WritingTexts)}
            items={(['task1', 'task2'] as const).map((key, i) => ({
              key,
              name: bi(`Bài ${i + 1}`, `Task ${i + 1}`),
              meta: bi(
                `${countWords(texts[key])}/${exam.writing[key].minWords} từ`,
                `${countWords(texts[key])}/${exam.writing[key].minWords} words`,
              ),
              complete: countWords(texts[key]) >= exam.writing[key].minWords,
            }))}
          />
          <article className="focus-sheet is-capped vstep-task">
            <p className="focus-meta">
              {task === 'task1'
                ? bi(
                    `Bài 1 · khoảng ${WRITING_MINUTES.task1} phút · ít nhất ${sheet.minWords} từ`,
                    `Task 1 · about ${WRITING_MINUTES.task1} minutes · at least ${sheet.minWords} words`,
                  )
                : bi(
                    `Bài 2 · khoảng ${WRITING_MINUTES.task2} phút · ít nhất ${sheet.minWords} từ · điểm nhân đôi`,
                    `Task 2 · about ${WRITING_MINUTES.task2} minutes · at least ${sheet.minWords} words · counts double`,
                  )}
            </p>
            <p lang="en">{sheet.context}</p>
            <blockquote className="vstep-source" lang="en">
              {sheet.source
                .split(/\n\s*\n/)
                .filter((p) => p.trim())
                .map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
            </blockquote>
            <p className="vstep-prompt" lang="en">
              {sheet.prompt}
            </p>
          </article>
        </div>
        <div className="focus-pane is-editor">
          <div className="focus-editor">
            <div className="focus-editor-head">
              <h2>
                <label htmlFor={fieldId}>
                  {bi(`Bài làm ${number}`, `Your answer to Task ${number}`)}
                </label>
              </h2>
              <span
                id={countId}
                className={words >= sheet.minWords ? 'vstep-count is-enough' : 'vstep-count'}
              >
                {bi(`${words}/${sheet.minWords} từ`, `${words}/${sheet.minWords} words`)}
              </span>
            </div>
            <textarea
              id={fieldId}
              key={task}
              className="focus-textarea"
              lang="en"
              spellCheck={false}
              autoComplete="off"
              aria-describedby={countId}
              value={texts[task]}
              onChange={(event) => onChange(task, event.target.value)}
            />
            <p className="focus-meta">
              {bi(
                'Không có kiểm tra chính tả, như trong phòng thi.',
                'Spell checking is off, as in the exam room.',
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
