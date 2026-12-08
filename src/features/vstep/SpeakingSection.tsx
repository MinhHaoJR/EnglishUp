import { useEffect, useId, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useApp } from '../../app/store';
import { FocusFoot } from '../../components/StudyFocus';
import SkillIcon from '../../components/SkillIcon';
import type { VstepExam } from '../../data/schema';
import { useBi } from '../../i18n';
import { speakExaminer } from '../../services/examinerVoice';
import { countWords } from '../../services/feedback';
import { createTranscriber, type TranscriberError } from '../../services/transcriber';
import { SECTION_MINUTES, SPEAKING_PARTS, type SpokenAnswer } from '../../services/vstep';
import { clock } from './format';
import {
  createSpeakingRun,
  speakingTurns,
  type SpeakingRun,
  type SpeakingState,
} from './speakingRun';

/** What the top rail shows: the time left in the part being taken. */
export interface Rail {
  label: string;
  done: number;
  total: number;
  valueText: string;
  count: string;
  timer?: boolean;
  low?: boolean;
}

export type SkipReason = 'unsupported' | TranscriberError;

function partContent(
  exam: VstepExam,
  partNumber: 1 | 2 | 3,
  turnQuestion: number,
  bi: (vi: string, en: string) => string,
) {
  const { part1, part2, part3 } = exam.speaking;
  if (partNumber === 1) {
    return (
      <section className="focus-sheet vstep-ask">
        <p className="focus-meta">
          {bi('Chủ đề', 'Topic')}:{' '}
          <span lang="en">{part1[Math.floor(turnQuestion / 3)].topic}</span>
        </p>
        <h2 className="vstep-ask-line" lang="en">
          {part1[Math.floor(turnQuestion / 3)].questions[turnQuestion % 3]}
        </h2>
        <p className="focus-meta">
          {bi(
            'Trả lời 2–3 câu, có lý do hoặc ví dụ. Phần 1 có 3 phút cho 6 câu hỏi.',
            'Answer in 2–3 sentences with a reason or an example. Part 1 has 3 minutes for 6 questions.',
          )}
        </p>
      </section>
    );
  }
  if (partNumber === 2) {
    return (
      <section className="focus-sheet vstep-ask">
        <p lang="en">{part2.situation}</p>
        <ol className="vstep-options-list" lang="en">
          {part2.options.map((option) => (
            <li key={option}>{option}</li>
          ))}
        </ol>
        <h2 className="vstep-ask-line" lang="en">
          {part2.question}
        </h2>
      </section>
    );
  }
  return turnQuestion === 0 ? (
    <section className="focus-sheet vstep-ask">
      <div className="vstep-map" lang="en">
        <h2 className="vstep-map-topic">{part3.topic}</h2>
        <ul>
          {part3.ideas.map((idea) => (
            <li key={idea}>{idea}</li>
          ))}
          <li className="is-own">{bi('ý của bạn', 'your own ideas')}</li>
        </ul>
      </div>
    </section>
  ) : (
    <section className="focus-sheet vstep-ask">
      <p className="focus-meta">
        {bi('Chủ đề', 'Topic')}: <span lang="en">{part3.topic}</span>
      </p>
      <h2 className="vstep-ask-line" lang="en">
        {part3.followUps[turnQuestion - 1]}
      </h2>
    </section>
  );
}

/**
 * The speaking test: the examiner's questions are read aloud and shown, each answer is written down by the browser's
 * speech recognizer while the learner talks, and every part keeps its official time. Nothing is recorded as sound.
 */
export default function SpeakingSection({
  exam,
  head,
  foot,
  submitRef,
  onRequestSubmit,
  onSwitchToText,
  onDone,
  onSkip,
}: {
  exam: VstepExam;
  head: (rail: Rail) => ReactNode;
  /** A footer of the room's own (exit or submit confirm) shown in place of the speaking controls. */
  foot: ReactNode;
  /** Lets the parent exam room hand in the speaking section early on confirmation. */
  submitRef?: MutableRefObject<(() => void) | null>;
  onRequestSubmit?: () => void;
  onSwitchToText?: () => void;
  onDone: (answers: SpokenAnswer[]) => void;
  onSkip: (reason: SkipReason) => void;
}) {
  const bi = useBi();
  const accent = useApp((s) => s.settings.accent);
  const [state, setState] = useState<SpeakingState | null>(null);
  const [now, setNow] = useState(Date.now);
  const run = useRef<SpeakingRun | null>(null);
  const turns = useMemo(() => speakingTurns(exam), [exam]);
  const finish = useRef(onDone);
  finish.current = onDone;

  useEffect(() => {
    const made = createSpeakingRun({
      exam,
      makeTranscriber: (handlers) => createTranscriber({ lang: accent, ...handlers })!,
      ask: (line, done) => speakExaminer(line, { server: false, accent, onEnd: done }),
      onChange: setState,
      onDone: (answers) => finish.current(answers),
    });
    run.current = made;
    if (submitRef) submitRef.current = () => made.submit();
    made.start();
    const timer = setInterval(() => {
      setNow(Date.now());
      made.tick();
    }, 250);
    return () => {
      clearInterval(timer);
      if (submitRef) submitRef.current = null;
      made.dispose();
      run.current = null;
    };
  }, [exam, accent, submitRef]);

  if (!state) return <>{head(emptyRail(bi))}</>;
  const { phase, error } = state;
  const turn = turns[state.part][state.turn];
  const part = SPEAKING_PARTS[state.part];
  const partLeft = Math.max(0, state.partEnds - now);
  const phaseLeft = state.phaseEnds === null ? null : Math.max(0, state.phaseEnds - now);
  const lastTurn = state.turn === turns[state.part].length - 1;
  const lastPart = state.part === turns.length - 1;
  const rail: Rail = {
    label: bi(`Thời gian còn lại của Phần ${part.part}`, `Time left in Part ${part.part}`),
    done: partLeft / 1000,
    total: part.seconds,
    valueText: bi(`Còn ${clock(partLeft)}`, `${clock(partLeft)} left`),
    count: clock(partLeft),
    timer: true,
    low: partLeft <= 30_000,
  };
  const { part3 } = exam.speaking;

  const nextLabel =
    phase === 'asking'
      ? bi('Trả lời ngay', 'Answer now')
      : phase === 'preparing'
        ? bi('Bắt đầu nói', 'Start talking')
        : lastTurn && lastPart
          ? bi('Nộp phần Nói', 'Submit speaking')
          : lastTurn
            ? bi(`Xong Phần ${part.part}`, `Finish Part ${part.part}`)
            : bi('Câu tiếp theo', 'Next question');

  return (
    <>
      {head(rail)}
      <div className="focus-body">
        <div
          className="focus-col is-wide vstep-col vstep-speaking"
          key={`${state.part}-${state.turn}`}
        >
          <p className="focus-eyebrow">
            <span className="focus-mode">
              <SkillIcon skill="speaking" size={18} />
              {bi(`Phần ${part.part}`, `Part ${part.part}`)}
            </span>
            <span className="focus-meta">
              {part.part === 1
                ? bi(
                    `Giao tiếp xã hội · Câu ${state.turn + 1}/6`,
                    `Social interaction · Question ${state.turn + 1} of 6`,
                  )
                : part.part === 2
                  ? bi('Thảo luận giải pháp', 'Solution discussion')
                  : state.turn === 0
                    ? bi('Phát triển chủ đề', 'Topic development')
                    : bi(
                        `Câu hỏi mở rộng ${state.turn}/${part3.followUps.length}`,
                        `Follow-up question ${state.turn} of ${part3.followUps.length}`,
                      )}
            </span>
          </p>

          {partContent(exam, part.part, turn.question, bi)}

          {phase === 'preparing' && phaseLeft !== null && (
            <p className="vstep-phase is-prep" role="timer" aria-live="off">
              <SkillIcon skill="clock" size={20} />
              {bi('Thời gian chuẩn bị', 'Preparation time')} <strong>{clock(phaseLeft)}</strong>
            </p>
          )}
          {(phase === 'answering' || phase === 'saving') && (
            <div className="vstep-mic" data-error={error ? 'true' : undefined}>
              <p className="vstep-phase is-live">
                <span className="vstep-mic-dot" aria-hidden="true" />
                {phase === 'saving'
                  ? bi('Đang lưu câu trả lời…', 'Saving the answer…')
                  : bi('Đang nghe bạn nói', 'Listening to you')}
                {phaseLeft !== null && phase === 'answering' && (
                  <strong>{bi(`còn ${clock(phaseLeft)}`, `${clock(phaseLeft)} left`)}</strong>
                )}
              </p>
              <p className="vstep-heard" lang="en" aria-live="off">
                {state.heard || (
                  <span className="muted">
                    {bi(
                      'Lời bạn nói sẽ hiện ở đây khi máy nghe được.',
                      'Your words appear here as they are heard.',
                    )}
                  </span>
                )}
              </p>
            </div>
          )}
          {error && (
            <div className="notice error vstep-mic-error" role="alert">
              <p>
                {error === 'denied'
                  ? bi(
                      'Trình duyệt chưa được dùng micro. Hãy cho phép micro ở thanh địa chỉ rồi bấm Nghe lại.',
                      'The browser may not use the microphone. Allow it from the address bar, then press Listen again.',
                    )
                  : error === 'network'
                    ? bi(
                        'Không kết nối được dịch vụ nhận dạng giọng nói của trình duyệt. Kiểm tra mạng rồi bấm Nghe lại.',
                        "The browser's speech recognition service cannot be reached. Check the connection and press Listen again.",
                      )
                    : bi(
                        'Máy không nhận được giọng nói. Bấm Nghe lại để thử tiếp.',
                        'No speech could be recognised. Press Listen again to retry.',
                      )}
              </p>
              <div className="vstep-actions">
                <button type="button" onClick={() => run.current?.retry()}>
                  {bi('Nghe lại', 'Listen again')}
                </button>
                {onSwitchToText && (
                  <button type="button" onClick={onSwitchToText}>
                    {bi('Nhập bằng chữ', 'Type answers instead')}
                  </button>
                )}
                <button type="button" onClick={() => onSkip(error)}>
                  {bi('Bỏ qua phần Nói', 'Skip the speaking test')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {foot ?? (
        <FocusFoot tone={error ? 'wrong' : 'idle'}>
          <p className="focus-status" role="status">
            {phase === 'asking'
              ? bi('Giám khảo đang đọc câu hỏi…', 'The examiner is asking…')
              : phase === 'preparing'
                ? bi(
                    'Chuẩn bị ý; hết giờ chuẩn bị, máy bắt đầu nghe.',
                    'Plan your answer; when the time is up, listening starts.',
                  )
                : phase === 'saving'
                  ? bi('Đang lưu…', 'Saving…')
                  : bi(
                      'Nói xong bấm nút tiếp theo hoặc Nộp bài khi hoàn thành.',
                      'Press next after speaking, or Hand in when ready.',
                    )}
          </p>
          {onRequestSubmit && (
            <button type="button" className="focus-alt" onClick={onRequestSubmit}>
              {bi('Nộp bài', 'Hand in')}
            </button>
          )}
          <button
            type="button"
            className="primary focus-go"
            disabled={phase === 'saving' || phase === 'done'}
            onClick={() => run.current?.next()}
          >
            {nextLabel}
          </button>
        </FocusFoot>
      )}
    </>
  );
}

/**
 * Fallback speaking mode when browser speech recognition is unavailable or blocked: keeps the authentic
 * 3-part 12-minute VSTEP structure and timer while letting the candidate type spoken responses directly.
 */
export function SpeakingTextSection({
  exam,
  head,
  foot,
  submitRef,
  onRequestSubmit,
  onDone,
}: {
  exam: VstepExam;
  head: (rail: Rail) => ReactNode;
  foot: ReactNode;
  submitRef?: MutableRefObject<(() => void) | null>;
  onRequestSubmit?: () => void;
  onDone: (answers: SpokenAnswer[]) => void;
}) {
  const bi = useBi();
  const turns = useMemo(() => speakingTurns(exam), [exam]);
  const [partIdx, setPartIdx] = useState(0);
  const [turnIdx, setTurnIdx] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const startedAt = useRef<Record<string, number>>({});
  const totalSeconds = SECTION_MINUTES.speaking * 60;
  const [deadline] = useState(() => Date.now() + totalSeconds * 1000);
  const [now, setNow] = useState(Date.now);
  const fieldId = useId();
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const submitted = useRef(false);

  const keyOf = (part: 1 | 2 | 3, q: number) => `${part}-${q}`;
  const currentPart = SPEAKING_PARTS[partIdx];
  const currentTurn = turns[partIdx][turnIdx];
  const currentKey = keyOf(currentTurn.part, currentTurn.question);
  if (!startedAt.current[currentKey]) startedAt.current[currentKey] = Date.now();

  const collectAnswers = (): SpokenAnswer[] => {
    const end = Date.now();
    return turns.flat().map((t) => {
      const k = keyOf(t.part, t.question);
      const text = (drafts[k] ?? '').trim();
      const begin = startedAt.current[k];
      const seconds = begin && text ? Math.min(300, Math.max(5, Math.round((end - begin) / 1000))) : 0;
      return { part: t.part, question: t.question, text, seconds };
    });
  };

  const finishAll = useRef(() => undefined as void);
  finishAll.current = () => {
    if (submitted.current) return;
    submitted.current = true;
    doneRef.current(collectAnswers());
  };

  if (submitRef) submitRef.current = () => finishAll.current();

  useEffect(() => {
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (at >= deadline) finishAll.current();
    }, 250);
    return () => clearInterval(timer);
  }, [deadline]);

  const partLeft = Math.max(0, deadline - now);
  const rail: Rail = {
    label: bi(
      `Thời gian còn lại phần Nói · Phần ${currentPart.part}`,
      `Time left for Speaking · Part ${currentPart.part}`,
    ),
    done: partLeft / 1000,
    total: totalSeconds,
    valueText: bi(`Còn ${clock(partLeft)}`, `${clock(partLeft)} left`),
    count: clock(partLeft),
    timer: true,
    low: partLeft <= 60_000,
  };

  const answeredCount = turns
    .flat()
    .filter((t) => countWords(drafts[keyOf(t.part, t.question)] ?? '') > 0).length;
  const totalTurns = turns.flat().length;
  const isLastTurn = turnIdx === turns[partIdx].length - 1;
  const isLastPart = partIdx === turns.length - 1;

  const advance = () => {
    if (!isLastTurn) {
      setTurnIdx(turnIdx + 1);
      return;
    }
    if (!isLastPart) {
      setPartIdx(partIdx + 1);
      setTurnIdx(0);
      return;
    }
    if (onRequestSubmit) onRequestSubmit();
    else finishAll.current();
  };

  return (
    <>
      {head(rail)}
      <div className="focus-body">
        <div className="focus-col is-wide vstep-col vstep-speaking">
          <div className="vstep-section-banner">
            <strong>
              {bi(
                'Phần 4/4 · Nói (12 phút · Chế độ nhập chữ dự phòng)',
                'Section 4/4 · Speaking (12 minutes · Typed fallback)',
              )}
            </strong>
            <span>
              {bi(
                'Trình duyệt không bật nhận dạng giọng nói; hãy nhập câu trả lời bằng tiếng Anh theo từng phần.',
                'Speech recognition is unavailable here; type what you would say in English for each part.',
              )}
            </span>
          </div>

          <div className="vstep-switch" role="group" aria-label={bi('Các phần của bài nói', 'Speaking parts')}>
            {SPEAKING_PARTS.map((p, idx) => {
              const pAnswered = turns[idx].filter(
                (t) => countWords(drafts[keyOf(t.part, t.question)] ?? '') > 0,
              ).length;
              return (
                <button
                  key={p.part}
                  type="button"
                  aria-pressed={partIdx === idx}
                  className={pAnswered === turns[idx].length ? 'is-complete' : undefined}
                  onClick={() => {
                    setPartIdx(idx);
                    setTurnIdx(0);
                  }}
                >
                  <span>{bi(`Phần ${p.part}`, `Part ${p.part}`)}</span>
                  <small>
                    {pAnswered}/{turns[idx].length}
                  </small>
                </button>
              );
            })}
          </div>

          <p className="focus-eyebrow">
            <span className="focus-mode">
              <SkillIcon skill="speaking" size={18} />
              {bi(`Phần ${currentPart.part}`, `Part ${currentPart.part}`)}
            </span>
            <span className="focus-meta">
              {bi(
                `Câu ${turnIdx + 1}/${turns[partIdx].length}`,
                `Prompt ${turnIdx + 1} of ${turns[partIdx].length}`,
              )}
            </span>
          </p>

          {partContent(exam, currentPart.part, currentTurn.question, bi)}

          <div className="focus-editor">
            <div className="focus-editor-head">
              <h2>
                <label htmlFor={fieldId}>
                  {bi('Câu trả lời phần Nói của bạn', 'Your spoken response (typed)')}
                </label>
              </h2>
              <span className="vstep-count">
                {bi(
                  `${countWords(drafts[currentKey] ?? '')} từ`,
                  `${countWords(drafts[currentKey] ?? '')} words`,
                )}
              </span>
            </div>
            <textarea
              id={fieldId}
              className="focus-textarea is-short"
              lang="en"
              spellCheck={false}
              autoComplete="off"
              placeholder={bi(
                'Nhập nội dung bạn sẽ trả lời bằng tiếng Anh…',
                'Type what you would say in English…',
              )}
              value={drafts[currentKey] ?? ''}
              onChange={(e) => {
                const value = e.target.value;
                setDrafts((all) => ({ ...all, [currentKey]: value }));
              }}
            />
          </div>
        </div>
      </div>
      {foot ?? (
        <FocusFoot>
          <p className="focus-status" role="status">
            {bi(
              `Đã chuẩn bị ${answeredCount}/${totalTurns} lượt nói.`,
              `${answeredCount} of ${totalTurns} prompts answered.`,
            )}
          </p>
          {!(isLastTurn && isLastPart) && (
            <button type="button" className="focus-alt" onClick={advance}>
              {isLastTurn
                ? bi(`Sang Phần ${currentPart.part + 1}`, `Next: Part ${currentPart.part + 1}`)
                : bi('Câu tiếp theo', 'Next prompt')}
            </button>
          )}
          <button
            type="button"
            className="primary focus-go"
            onClick={() => (onRequestSubmit ? onRequestSubmit() : finishAll.current())}
          >
            {bi('Nộp bài', 'Hand in')}
          </button>
        </FocusFoot>
      )}
    </>
  );
}

function emptyRail(bi: (vi: string, en: string) => string): Rail {
  return {
    label: bi('Thời gian phần Nói', 'Speaking time'),
    done: SPEAKING_PARTS[0].seconds,
    total: SPEAKING_PARTS[0].seconds,
    valueText: clock(SPEAKING_PARTS[0].seconds * 1000),
    count: clock(SPEAKING_PARTS[0].seconds * 1000),
    timer: true,
  };
}
