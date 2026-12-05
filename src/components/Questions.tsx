import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBi, useT } from '../i18n';
import type { Question } from '../data/schema';
import SkillIcon from './SkillIcon';
import {
  FocusChoices,
  FocusFoot,
  FocusVerdict,
  inField,
  onControl,
  withModifier,
} from './StudyFocus';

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

/** The share of questions answered right, in percent; a skipped question counts as wrong. */
export function scoreOf(questions: Question[], answers: Record<string, string>) {
  if (!questions.length) return 0;
  const right = questions.filter((q) => isCorrect(q, answers[q.id] ?? '')).length;
  return Math.round((right / questions.length) * 100);
}

/**
 * A lesson's questions one at a time: pick or type an answer, check it, read the verdict and the
 * evidence, go on. Skipping reveals the answer and counts the question as wrong. After the last
 * verdict `onFinish` gets every answer and the time the run started, once.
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
  const [draft, setDraft] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState(false);
  const [started, setStarted] = useState(Date.now);
  const heading = useRef<HTMLHeadingElement>(null);
  const reveal = useRef<HTMLDivElement>(null);
  const question = questions[index] as Question | undefined;

  function check(skip = false) {
    if (!question || checked || (!skip && !draft.trim())) return;
    const answer = skip ? '' : draft.trim();
    if (skip) setDraft('');
    setAnswers((all) => ({ ...all, [question.id]: answer }));
    setChecked(true);
  }
  function next() {
    if (!checked || done) return;
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setDraft('');
      setChecked(false);
      return;
    }
    setDone(true);
    onFinish(answers, started);
  }
  function restart() {
    setIndex(0);
    setDraft('');
    setAnswers({});
    setChecked(false);
    setDone(false);
    setStarted(Date.now());
  }

  // Each new question is read out from its prompt; a verdict from the explanation under it.
  useLayoutEffect(() => {
    if (!done) heading.current?.focus();
  }, [index, done]);
  useLayoutEffect(() => {
    if (checked) reveal.current?.focus();
  }, [checked]);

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
        // Enter on a tile checks it rather than picking it again.
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (onControl(target) && !target?.closest('.focus-choice')) return;
        if (checked) {
          event.preventDefault();
          next();
        } else if (draft.trim()) {
          event.preventDefault();
          check();
        }
      } else if (!checked && /^[1-9]$/.test(event.key)) {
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
    /** Questions checked so far, the current one included once its verdict shows. */
    answered: Object.keys(answers).length,
    checked,
    done,
    started,
    heading,
    reveal,
    check,
    next,
    restart,
  };
}
export type QuestionRun = ReturnType<typeof useQuestionRun>;

/** The question column: a chip, the prompt, the answer tiles or field, then the explanation and evidence. */
export function QuestionStep({ run, skill }: { run: QuestionRun; skill: 'reading' | 'listening' }) {
  const bi = useBi();
  const t = useT();
  const q = run.question;
  if (!q) return null;
  const options = optionsOf(q);
  const answer = run.answers[q.id] ?? '';
  const right = run.checked && isCorrect(q, answer);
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
          {bi('Câu', 'Question')} {run.index + 1}/{run.questions.length}
        </span>
        <span className="focus-meta">{kind}</span>
      </p>
      <h2 id="question-prompt" ref={run.heading} tabIndex={-1} className="focus-question" lang="en">
        {q.prompt}
      </h2>
      {options.length > 0 ? (
        <FocusChoices
          legend={bi('Chọn đáp án', 'Choose an answer')}
          options={options.map((option) => ({ id: option, label: option, lang: 'en' }))}
          picked={run.draft}
          answer={options.find((option) => isCorrect(q, option))}
          checked={run.checked}
          onPick={run.setDraft}
        />
      ) : (
        <form
          className="focus-answer"
          onSubmit={(event) => {
            event.preventDefault();
            run.check();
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
            disabled={run.checked}
            value={run.checked ? answer : run.draft}
            onChange={(event) => run.setDraft(event.target.value)}
          />
        </form>
      )}
      {run.checked && (
        <div
          ref={run.reveal}
          tabIndex={-1}
          className={`focus-reveal ${right ? 'is-right' : 'is-wrong'}`}
        >
          <p className="sr-only">
            {right
              ? bi('Chính xác!', 'Correct!')
              : `${answer ? bi('Chưa đúng', 'Not quite') : bi('Đã bỏ qua', 'Skipped')}. ${bi('Đáp án đúng', 'Correct answer')}: ${q.answers[0]}`}
          </p>
          <p>
            <span className="focus-reveal-label">{t('explanation')}</span>
            <br />
            <span lang="en">{q.explanation}</span>
          </p>
          <p>
            <span className="focus-reveal-label">{t('evidence')}</span>
            <br />
            <q lang="en">{q.evidence}</q>
          </p>
        </div>
      )}
    </div>
  );
}

/** The footer of a question: skip and check, then the verdict and the way on. */
export function QuestionFoot({ run }: { run: QuestionRun }) {
  const bi = useBi();
  const t = useT();
  const q = run.question;
  if (!q) return null;
  if (!run.checked)
    return (
      <FocusFoot>
        <button type="button" className="focus-skip" onClick={() => run.check(true)}>
          {bi('Bỏ qua', 'Skip')}
        </button>
        <button
          type="button"
          className="primary focus-go"
          disabled={!run.draft.trim()}
          aria-keyshortcuts="Enter"
          onClick={() => run.check()}
        >
          {t('check')}
        </button>
      </FocusFoot>
    );
  const answer = run.answers[q.id] ?? '';
  const tone = isCorrect(q, answer) ? 'right' : 'wrong';
  return (
    <FocusFoot tone={tone}>
      <FocusVerdict
        tone={tone}
        title={
          tone === 'right'
            ? bi('Chính xác!', 'Correct!')
            : answer
              ? bi('Chưa đúng', 'Not quite')
              : bi('Đã bỏ qua', 'Skipped')
        }
        detail={
          tone === 'wrong' && (
            <>
              {bi('Đáp án đúng', 'Correct answer')}: <span lang="en">{q.answers[0]}</span>
            </>
          )
        }
      />
      <button
        type="button"
        className="primary focus-go"
        aria-keyshortcuts="Enter"
        onClick={run.next}
      >
        {run.index + 1 < run.questions.length
          ? bi('Tiếp tục', 'Continue')
          : bi('Xem kết quả', 'See result')}
      </button>
    </FocusFoot>
  );
}

/** Every question of a finished run, right or wrong, with the learner's answer and the expected one. */
export function QuestionReview({
  questions,
  answers,
}: {
  questions: Question[];
  answers: Record<string, string>;
}) {
  const bi = useBi();
  return (
    <ol className="focus-review" aria-label={bi('Từng câu hỏi', 'Each question')}>
      {questions.map((q, n) => {
        const answer = answers[q.id] ?? '';
        const right = isCorrect(q, answer);
        return (
          <li key={q.id} className={right ? 'is-right' : 'is-wrong'}>
            <SkillIcon skill={right ? 'check' : 'close'} size={20} />
            <p>
              <span className="sr-only">{right ? bi('Đúng', 'Right') : bi('Sai', 'Wrong')}. </span>
              {n + 1}. <span lang="en">{q.prompt}</span>
            </p>
            <p className="focus-review-answer">
              {bi('Bạn trả lời', 'Your answer')}:{' '}
              {answer ? (
                <strong lang="en">{answer}</strong>
              ) : (
                <strong>{bi('bỏ qua', 'skipped')}</strong>
              )}
              {!right && (
                <>
                  {' · '}
                  {bi('Đáp án', 'Answer')}: <span lang="en">{q.answers[0]}</span>
                </>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
