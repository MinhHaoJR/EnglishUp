import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import { db, defaults, resetData } from '../services/storage';
import Speaking from '../features/speaking/Speaking';
import { speakingPrompts } from '../data/content';
import { byLevel } from '../components/LessonBrowser';

const first = byLevel(speakingPrompts).filter((p) => p.mode === 'read')[0];

beforeEach(async () => {
  await resetData();
  useApp.setState({
    settings: { ...defaults, language: 'en' },
    level: 'all',
    topic: 'all',
    ready: true,
  });
});
afterEach(() => vi.restoreAllMocks());

function openFirstLesson() {
  render(
    <MemoryRouter>
      <Speaking />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
}

test('focus follows the learner into a lesson and back to the same card', () => {
  openFirstLesson();
  expect(screen.getByRole('dialog', { name: `Speaking: ${first.title}` })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: first.title })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Start practice/ })[0]).toHaveFocus();
});

test('the lesson goes from speaking to reflecting and back, and Esc leaves it', () => {
  openFirstLesson();
  const rail = screen.getByRole('progressbar', { name: 'Speaking progress' });
  expect(rail).toHaveAttribute('aria-valuetext', 'Step 1 of 2');
  fireEvent.click(screen.getByRole('button', { name: 'Assess myself' }));
  expect(
    screen.getByRole('heading', { name: 'Listen back and assess your speaking' }),
  ).toHaveFocus();
  expect(rail).toHaveAttribute('aria-valuetext', 'Step 2 of 2');
  expect(screen.getByRole('button', { name: 'Finish session' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Back to recording' }));
  expect(
    screen.getByRole('heading', { name: 'Listen to the model, then read it aloud' }),
  ).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Start practice/ })[0]).toHaveFocus();
});

test('a failed save can be retried: the error clears and focus moves to the result', async () => {
  openFirstLesson();
  fireEvent.click(screen.getByRole('button', { name: 'Assess myself' }));
  fireEvent.click(screen.getByLabelText('I practiced aloud and completed my self-assessment.'));
  const add = vi.spyOn(db.attempts, 'add').mockRejectedValueOnce(new Error('disk full'));
  fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(add).toHaveBeenCalledTimes(1);
  const retry = screen.getByRole('button', { name: 'Finish session' });
  await waitFor(() => expect(retry).toBeEnabled());
  fireEvent.click(retry);
  expect(await screen.findByRole('heading', { name: 'Result: 0%' })).toHaveFocus();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
