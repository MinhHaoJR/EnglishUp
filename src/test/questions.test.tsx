import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  QuestionFoot,
  QuestionReview,
  QuestionStep,
  normalizeAnswer,
  scoreOf,
  useQuestionRun,
} from '../components/Questions';
import { useApp } from '../app/store';
import { defaults } from '../services/storage';
import type { Question } from '../data/schema';

const questions: Question[] = [
  {
    id: 'q1',
    type: 'choice',
    prompt: 'Who is the gift for?',
    options: ['Her sister', 'Her brother'],
    answers: ['Her brother'],
    explanation: 'She says so.',
    evidence: 'a gift for my brother',
  },
  {
    id: 'q2',
    type: 'short',
    prompt: 'Where do they meet?',
    answers: ['the bookshop'],
    explanation: 'Outside the bookshop.',
    evidence: 'outside the bookshop',
  },
  {
    id: 'q3',
    type: 'tfng',
    prompt: 'The shop opens at nine.',
    answers: ['False'],
    explanation: 'It opens at ten.',
    evidence: 'we open at ten',
  },
];

/** A lesson's question column and footer, then the corrected list once the set is checked. */
function Run({
  onLeave = () => {},
  onFinish = () => {},
}: {
  onLeave?: () => void;
  onFinish?: (answers: Record<string, string>, started: number) => void;
}) {
  const run = useQuestionRun(questions, { onLeave, onFinish });
  if (run.done) return <QuestionReview questions={questions} answers={run.answers} />;
  return (
    <>
      <QuestionStep run={run} skill="reading" />
      <QuestionFoot run={run} />
    </>
  );
}

const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
const heading = (name: string) => screen.getByRole('heading', { name });
const reviewItems = () =>
  within(screen.getByRole('list', { name: 'Each question' })).getAllByRole('listitem');

beforeEach(() => useApp.setState({ settings: { ...defaults, language: 'en' } }));

test('every question is answered first, in any order, then the set is checked once', () => {
  const onFinish = vi.fn();
  render(<Run onFinish={onFinish} />);
  expect(heading('Who is the gift for?')).toHaveFocus();
  const check = screen.getByRole('button', { name: 'Check answers' });
  expect(check).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Her brother' }));
  expect(screen.getByRole('button', { name: 'Her brother' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Nothing is marked or explained before the whole set is checked.
  expect(screen.queryByText('She says so.')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Question 1, answered' })).toHaveAttribute(
    'aria-current',
    'step',
  );

  // Jump straight to the last question, answer it, then step back to the second.
  fireEvent.click(screen.getByRole('button', { name: 'Question 3, not answered' }));
  expect(heading('The shop opens at nine.')).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'False' }));
  expect(screen.getByRole('status')).toHaveTextContent('2 of 3 answered');
  expect(check).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Next question' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Previous question' }));
  expect(heading('Where do they meet?')).toHaveFocus();
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), {
    target: { value: 'the bookshop' },
  });

  // An answer can still be changed before checking.
  fireEvent.click(screen.getByRole('button', { name: 'Question 1, answered' }));
  expect(screen.getByRole('button', { name: 'Her brother' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Her sister' }));
  expect(screen.getByRole('status')).toHaveTextContent('All answered');
  expect(check).toBeEnabled();
  fireEvent.click(check);

  expect(onFinish).toHaveBeenCalledTimes(1);
  expect(onFinish.mock.calls[0][0]).toEqual({ q1: 'Her sister', q2: 'the bookshop', q3: 'False' });
  // Every answer is corrected at once, each with its explanation and evidence.
  const items = reviewItems();
  expect(items.map((li) => li.className)).toEqual(['is-wrong', 'is-right', 'is-right']);
  expect(items[0]).toHaveTextContent('Your answer: Her sister · Answer: Her brother');
  expect(within(items[0]).getByText('She says so.')).toBeInTheDocument();
  expect(within(items[0]).getByText('a gift for my brother').tagName).toBe('Q');
});

test('keys pick a tile, Enter moves on and checks after the last; typed answers are normalised', () => {
  const onFinish = vi.fn();
  render(<Run onFinish={onFinish} />);

  // 1 picks the first tile, Enter goes to the next question.
  press('1');
  expect(screen.getByRole('button', { name: 'Her sister' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  press('Enter');
  expect(heading('Where do they meet?')).toHaveFocus();

  // Enter in the field moves on too; a typed answer ignores case, spaces and a final stop.
  const field = screen.getByRole('textbox', { name: 'Your answer' });
  fireEvent.change(field, { target: { value: '  The Bookshop. ' } });
  fireEvent.submit(field.closest('form')!);
  expect(heading('The shop opens at nine.')).toHaveFocus();

  // Enter after the last question checks the set once every question has an answer.
  press('2');
  press('Enter');
  expect(onFinish).toHaveBeenCalledTimes(1);
  const [answers, started] = onFinish.mock.calls[0] as [Record<string, string>, number];
  expect(answers).toEqual({ q1: 'Her sister', q2: 'The Bookshop.', q3: 'False' });
  expect(typeof started).toBe('number');
  expect(scoreOf(questions, answers)).toBe(67);
  expect(reviewItems().map((li) => li.className)).toEqual(['is-wrong', 'is-right', 'is-right']);
});

test('Enter after the last question goes back to the first one still unanswered', () => {
  const onFinish = vi.fn();
  render(<Run onFinish={onFinish} />);
  fireEvent.click(screen.getByRole('button', { name: 'Question 3, not answered' }));
  press('1');
  press('Enter');
  expect(onFinish).not.toHaveBeenCalled();
  expect(heading('Who is the gift for?')).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent('1 of 3 answered');
});

test('Esc leaves the run', () => {
  const onLeave = vi.fn();
  render(<Run onLeave={onLeave} />);
  press('Escape');
  expect(onLeave).toHaveBeenCalledTimes(1);
});

test('answers are compared without case, extra spaces or a final stop', () => {
  expect(normalizeAnswer('  The   Book shop!? ')).toBe('the book shop');
  expect(scoreOf([], {})).toBe(0);
});
