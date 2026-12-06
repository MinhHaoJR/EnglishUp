import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../../app/store';
import { FocusFoot } from '../../components/StudyFocus';
import SkillIcon from '../../components/SkillIcon';
import type { VstepExam } from '../../data/schema';
import { useBi } from '../../i18n';
import { speakExaminer } from '../../services/examinerVoice';
import { createTranscriber, type TranscriberError } from '../../services/transcriber';
import { SPEAKING_PARTS, type SpokenAnswer } from '../../services/vstep';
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

/**
 * The speaking test: the examiner's questions are read aloud and shown, each answer is written down by the browser's
 * speech recognizer while the learner talks, and every part keeps its official time. Nothing is recorded as sound.
 */
export default function SpeakingSection({
  exam,
  head,
  foot,
  onDone,
  onSkip,
}: {
  exam: VstepExam;
  head: (rail: Rail) => ReactNode;
  /** A footer of the room's own (the exit question) shown in place of the speaking controls. */
  foot: ReactNode;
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
    made.start();
    const timer = setInterval(() => {
      setNow(Date.now());
      made.tick();
    }, 250);
    return () => {
      clearInterval(timer);
      made.dispose();
      run.current = null;
    };
  }, [exam, accent]);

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
  const { part1, part2, part3 } = exam.speaking;

  const nextLabel =
    phase === 'asking'
      ? bi('Trả lời ngay', 'Answer now')
      : phase === 'preparing'
        ? bi('Bắt đầu nói', 'Start talking')
        : lastTurn && lastPart
          ? bi('Kết thúc phần Nói', 'End the speaking test')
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

          {part.part === 1 && (
            <section className="focus-sheet vstep-ask">
              <p className="focus-meta">
                {bi('Chủ đề', 'Topic')}:{' '}
                <span lang="en">{part1[Math.floor(turn.question / 3)].topic}</span>
              </p>
              <h2 className="vstep-ask-line" lang="en">
                {part1[Math.floor(turn.question / 3)].questions[turn.question % 3]}
              </h2>
              <p className="focus-meta">
                {bi(
                  'Trả lời 2–3 câu, có lý do hoặc ví dụ. Phần 1 có 3 phút cho 6 câu hỏi.',
                  'Answer in 2–3 sentences with a reason or an example. Part 1 has 3 minutes for 6 questions.',
                )}
              </p>
            </section>
          )}

          {part.part === 2 && (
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
          )}

          {part.part === 3 &&
            (state.turn === 0 ? (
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
                  {part3.followUps[state.turn - 1]}
                </h2>
              </section>
            ))}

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
                      'Nói xong thì bấm nút bên phải.',
                      'When you have finished, press the button on the right.',
                    )}
          </p>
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
