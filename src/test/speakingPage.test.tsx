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

test('the model, the recorder and the reflection share one screen, and Esc leaves the lesson', () => {
  openFirstLesson();
  // All three panels are there at once, as on the old three-card page.
  expect(screen.getByRole('region', { name: first.title })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Record' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Reflect on your speaking' })).toBeInTheDocument();
  const rail = screen.getByRole('progressbar', { name: 'Speaking progress' });
  expect(rail).toHaveAttribute('aria-valuetext', 'Not recorded yet');
  // Finishing waits for the confirmation, which also moves the rail on.
  const finish = screen.getByRole('button', { name: 'Finish session' });
  expect(finish).toBeDisabled();
  fireEvent.click(screen.getByLabelText('I practiced aloud and completed my self-assessment.'));
  expect(rail).toHaveAttribute('aria-valuetext', 'Self-assessed');
  expect(finish).toBeEnabled();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Start practice/ })[0]).toHaveFocus();
});

test('a failed save can be retried: the error clears and focus moves to the result', async () => {
  openFirstLesson();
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
