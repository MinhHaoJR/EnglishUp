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

/** A lesson's question column and footer, then the review once the run is over. */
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

const verdict = (text: string) => screen.getByText(text, { selector: 'strong' });
const detail = (text: string) =>
  screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === text);
const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });

beforeEach(() => useApp.setState({ settings: { ...defaults, language: 'en' } }));

test('each question is checked on its own: pick a tile, check, then read why', () => {
  render(<Run />);
  expect(screen.getByRole('heading', { name: 'Who is the gift for?' })).toHaveFocus();
  const check = screen.getByRole('button', { name: 'Check answer' });
  expect(check).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Her brother' }));
  expect(screen.getByRole('button', { name: 'Her brother' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  fireEvent.click(check);

  expect(verdict('Correct!')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Choose an answer' })).toBeDisabled();
  const reveal = screen.getByText('She says so.').closest('.focus-reveal');
  expect(reveal).toHaveClass('is-right');
  expect(reveal).toHaveFocus();
  expect(screen.getByText('a gift for my brother').tagName).toBe('Q');

  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('heading', { name: 'Where do they meet?' })).toHaveFocus();
});

test('keys pick and check, typed answers are normalised and a skip counts as wrong', () => {
  const onFinish = vi.fn();
  render(<Run onFinish={onFinish} />);

  // 1 picks the first tile; Enter checks it, then Enter again moves on.
  press('1');
  expect(screen.getByRole('button', { name: 'Her sister' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  press('Enter');
  expect(verdict('Not quite')).toBeInTheDocument();
  expect(detail('Correct answer: Her brother')).toBeInTheDocument();
  press('Enter');

  // A typed answer ignores case, extra spaces and a final full stop.
  const field = screen.getByRole('textbox', { name: 'Your answer' });
  fireEvent.change(field, { target: { value: '  The Bookshop. ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
  expect(verdict('Correct!')).toBeInTheDocument();
  expect(field).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  expect(verdict('Skipped')).toBeInTheDocument();
  expect(detail('Correct answer: False')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'See result' }));

  expect(onFinish).toHaveBeenCalledTimes(1);
  const [answers, started] = onFinish.mock.calls[0] as [Record<string, string>, number];
  expect(answers).toEqual({ q1: 'Her sister', q2: 'The Bookshop.', q3: '' });
  expect(typeof started).toBe('number');
  expect(scoreOf(questions, answers)).toBe(33);

  const items = within(screen.getByRole('list', { name: 'Each question' })).getAllByRole(
    'listitem',
  );
  expect(items.map((li) => li.className)).toEqual(['is-wrong', 'is-right', 'is-wrong']);
  expect(items[2]).toHaveTextContent('Your answer: skipped · Answer: False');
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
