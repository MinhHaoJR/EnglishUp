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
  expect(screen.getByRole('heading', { name: first.title })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: /Back/ }));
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
  await waitFor(() => expect(document.querySelector('.speaking-result')).toHaveFocus());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
