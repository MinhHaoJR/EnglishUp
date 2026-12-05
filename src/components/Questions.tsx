import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBi, useT } from '../i18n';
import type { Question } from '../data/schema';
import SkillIcon from './SkillIcon';
import { FocusChoices, FocusFoot, inField, onControl, withModifier } from './StudyFocus';

export function normalizeAnswer(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ');
}
export function isCorrect(q: Question, answer: string) {
  return q.answers.some((a) => normalizeAnswer(a) === normalizeAnswer(answer));
}

/** The tiles a question offers; short answers and gap fills are typed instead. */
export function optionsOf(q: Question) {
  if (q.type === 'tfng') return ['True', 'False', 'Not Given'];
  return q.type === 'choice' ? (q.options ?? []) : [];
}

/** The share of questions answered right, in percent; an unanswered question counts as wrong. */
export function scoreOf(questions: Question[], answers: Record<string, string>) {
  if (!questions.length) return 0;
  const right = questions.filter((q) => isCorrect(q, answers[q.id] ?? '')).length;
  return Math.round((right / questions.length) * 100);
}

/**
 * A lesson's questions, answered in any order and checked together: pick or type each answer,
 * move between the questions, and once every one has an answer, check the whole set in one go.
 * Nothing is marked before that. `onFinish` gets every answer and the time the run started, once.
 */
export function useQuestionRun(
  questions: Question[],
  {
    onLeave,
    onFinish,
  }: {
    onLeave: () => void;
    onFinish: (answers: Record<string, string>, started: number) => void;
  },
) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [started, setStarted] = useState(Date.now);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = questions[index] as Question | undefined;
  const draft = question ? (answers[question.id] ?? '') : '';
  const filled = (q: Question) => !!answers[q.id]?.trim();
  const answered = questions.filter(filled).length;
  const complete = questions.length > 0 && answered === questions.length;

  function setDraft(value: string) {
    if (!question || done) return;
    const id = question.id;
    setAnswers((all) => ({ ...all, [id]: value }));
  }
  function go(n: number) {
    if (!done && n >= 0 && n < questions.length) setIndex(n);
  }
  /** Marks every answer at once and reports them, a single time. */
  function check() {
    if (done || !complete) return;
    const final = Object.fromEntries(questions.map((q) => [q.id, (answers[q.id] ?? '').trim()]));
    setAnswers(final);
    setDone(true);
    onFinish(final, started);
  }
  /** Enter: the next question; after the last, the check, or the first question still open. */
  function advance() {
    if (done) return;
    if (index + 1 < questions.length) return go(index + 1);
    if (complete) return check();
    const open = questions.findIndex((q) => !filled(q));
    if (open >= 0) go(open);
  }
  function restart() {
    setIndex(0);
    setAnswers({});
    setDone(false);
    setStarted(Date.now());
  }

  // Each question is read out from its prompt as it comes up.
  useLayoutEffect(() => {
    if (!done) heading.current?.focus();
  }, [index, done]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onLeave();
        return;
      }
      if (done || !question || inField(event.target) || withModifier(event)) return;
      if (event.key === 'Enter') {
        // Enter presses a focused control; on the tile already picked it moves on instead.
        const target = event.target instanceof HTMLElement ? event.target : null;
        const picked = target?.closest('.focus-choice')?.getAttribute('aria-pressed') === 'true';
        if (onControl(target) && !picked) return;
        event.preventDefault();
        advance();
      } else if (/^[1-9]$/.test(event.key)) {
        const option = optionsOf(question)[Number(event.key) - 1];
        if (option) setDraft(option);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return {
    questions,
    index,
    question,
    draft,
    setDraft,
    answers,
    /** Questions with an answer so far. */
    answered,
    /** Every question has an answer, so the set can be checked. */
    complete,
    done,
    started,
    heading,
    go,
    advance,
    check,
    restart,
  };
}
export type QuestionRun = ReturnType<typeof useQuestionRun>;

/**
 * The question column: a chip, a numbered row to jump between the questions, the prompt, the
 * answer tiles or field, and the way to the previous and next question.
 */
export function QuestionStep({ run, skill }: { run: QuestionRun; skill: 'reading' | 'listening' }) {
  const bi = useBi();
  const t = useT();
  const q = run.question;
  if (!q) return null;
  const options = optionsOf(q);
  const total = run.questions.length;
  const kind = {
    choice: bi('Chọn đáp án đúng', 'Choose the right answer'),
    tfng: bi('Đúng, Sai hay Không có thông tin', 'True, False or Not Given'),
    short: bi('Trả lời ngắn', 'Short answer'),
    blank: bi('Điền vào chỗ trống', 'Fill the blank'),
  }[q.type];
  return (
    <div className="focus-col" key={q.id}>
      <p className="focus-eyebrow">
        <span className="focus-mode">
          <SkillIcon skill={skill} size={18} />
          {bi('Câu', 'Question')} {run.index + 1}/{total}
        </span>
        <span className="focus-meta">{kind}</span>
      </p>
      <nav className="focus-stations" aria-label={bi('Các câu hỏi', 'Questions')}>
        {run.questions.map((item, n) => {
          const has = !!run.answers[item.id]?.trim();
          return (
            <button
              key={item.id}
              type="button"
              className={`focus-station${has ? ' is-filled' : ''}`}
              aria-current={n === run.index ? 'step' : undefined}
              aria-label={`${bi('Câu', 'Question')} ${n + 1}, ${has ? bi('đã trả lời', 'answered') : bi('chưa trả lời', 'not answered')}`}
              onClick={() => run.go(n)}
            >
              {n + 1}
            </button>
          );
        })}
      </nav>
      <h2 id="question-prompt" ref={run.heading} tabIndex={-1} className="focus-question" lang="en">
        {q.prompt}
      </h2>
      {options.length > 0 ? (
        <FocusChoices
          legend={bi('Chọn đáp án', 'Choose an answer')}
          options={options.map((option) => ({ id: option, label: option, lang: 'en' }))}
          picked={run.draft}
          checked={false}
          onPick={run.setDraft}
        />
      ) : (
        <form
          className="focus-answer"
          onSubmit={(event) => {
            event.preventDefault();
            run.advance();
          }}
        >
          <label htmlFor="question-answer">{t('answer')}</label>
          <input
            id="question-answer"
            className="focus-input"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            lang="en"
            placeholder={bi('Gõ bằng tiếng Anh', 'Type in English')}
            aria-describedby="question-prompt"
            value={run.draft}
            onChange={(event) => run.setDraft(event.target.value)}
          />
        </form>
      )}
      <div className="focus-pager">
        <button type="button" disabled={run.index === 0} onClick={() => run.go(run.index - 1)}>
          <SkillIcon skill="arrow" size={18} />
          {bi('Câu trước', 'Previous question')}
        </button>
        <button
          type="button"
          disabled={run.index + 1 >= total}
          onClick={() => run.go(run.index + 1)}
        >
          {bi('Câu tiếp', 'Next question')}
          <SkillIcon skill="arrow" size={18} />
        </button>
      </div>
    </div>
  );
}

/** The footer while answering: how many are answered, and one check for the whole set. */
export function QuestionFoot({ run }: { run: QuestionRun }) {
  const bi = useBi();
  const total = run.questions.length;
  if (!run.question) return null;
  return (
    <FocusFoot>
      <p className="focus-status" id="question-status" role="status">
        {run.complete
          ? bi(
              'Đã trả lời hết. Bấm Kiểm tra để chấm cả bài.',
              'All answered: check them all at once.',
            )
          : bi(
              `Đã trả lời ${run.answered}/${total} câu. Trả lời hết rồi bấm Kiểm tra.`,
              `${run.answered} of ${total} answered. Answer them all, then check.`,
            )}
      </p>
      <button
        type="button"
        className="primary focus-go"
        disabled={!run.complete}
        aria-describedby={run.complete ? undefined : 'question-status'}
        onClick={run.check}
      >
        {bi('Kiểm tra', 'Check answers')}
      </button>
    </FocusFoot>
  );
}

/**
 * Every question of a checked run, corrected in one list: the learner's answer, the expected one,
 * the explanation and the sentence that proves it.
 */
export function QuestionReview({
  questions,
  answers,
}: {
  questions: Question[];
  answers: Record<string, string>;
}) {
  const bi = useBi();
  const t = useT();
  return (
    <ol className="focus-review" aria-label={bi('Từng câu hỏi', 'Each question')}>
      {questions.map((q, n) => {
        const answer = answers[q.id] ?? '';
        const right = isCorrect(q, answer);
        return (
          <li key={q.id} className={right ? 'is-right' : 'is-wrong'}>
            <SkillIcon skill={right ? 'check' : 'close'} size={20} />
            <div className="focus-review-body">
              <p>
                <span className="sr-only">
                  {right ? bi('Đúng', 'Right') : bi('Sai', 'Wrong')}.{' '}
                </span>
                {n + 1}. <span lang="en">{q.prompt}</span>
              </p>
              <p className="focus-review-answer">
                {bi('Bạn trả lời', 'Your answer')}:{' '}
                {answer ? (
                  <strong lang="en">{answer}</strong>
                ) : (
                  <strong>{bi('chưa trả lời', 'no answer')}</strong>
                )}
                {!right && (
                  <>
                    {' · '}
                    {bi('Đáp án', 'Answer')}:{' '}
                    <span className="focus-review-key" lang="en">
                      {q.answers[0]}
                    </span>
                  </>
                )}
              </p>
              <p className="focus-review-note">
                <span className="focus-reveal-label">{t('explanation')}:</span>{' '}
                <span lang="en">{q.explanation}</span>
              </p>
              <p className="focus-review-note">
                <span className="focus-reveal-label">{t('evidence')}:</span>{' '}
                <q lang="en">{q.evidence}</q>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
