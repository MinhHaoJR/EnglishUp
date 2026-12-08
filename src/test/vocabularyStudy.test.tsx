import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import Vocabulary from '../features/vocabulary/Vocabulary';
import { db, defaults, resetData, exportData, importData } from '../services/storage';
import { useApp } from '../app/store';
import { vocabulary } from '../data/content';
import { studyScope } from '../services/vocabularyStudy';

const words = vocabulary.filter(
  (word) => word.topic === 'People and family' && word.level === 'A1',
);
beforeEach(async () => {
  await resetData();
  useApp.setState({
    settings: { ...defaults, language: 'en', newCards: 0 },
    level: 'A1',
    topic: 'People and family',
    ready: true,
  });
});
function show() {
  return render(
    <MemoryRouter>
      <Vocabulary />
    </MemoryRouter>,
  );
}
async function start() {
  const button = screen.getByRole('button', { name: /Start practice/ });
  await waitFor(() => expect(button).toBeEnabled(), { timeout: 4000 });
  fireEvent.click(button);
  await screen.findByRole('button', { name: 'Reveal answer' }, { timeout: 4000 });
}

test('twenty-word groups can be selected with a zero legacy daily limit and resume after skip, early exit and backup', async () => {
  let view = show();
  const group = screen.getByRole('radiogroup', { name: 'Word group' });
  await waitFor(() => expect(within(group).getAllByRole('radio')[1]).toBeEnabled());
  const stations = within(group).getAllByRole('radio');
  expect(stations).toHaveLength(2);
  fireEvent.click(stations[1]);
  await waitFor(() => expect(stations[1]).toHaveAttribute('aria-checked', 'true'));
  await start();
  // A session hides the tabs and topic picker; only the card and its back button remain.
  expect(screen.queryByRole('button', { name: /Word library/ })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: words[20].word })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  await screen.findByRole('heading', { name: words[21].word });
  expect(await db.attempts.count()).toBe(0);
  expect(await db.reviews.count()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Good' }));
  await screen.findByRole('heading', { name: words[22].word });
  fireEvent.click(screen.getByRole('button', { name: 'Back, keep progress' }));
  await start();
  expect(screen.getByRole('heading', { name: words[22].word })).toBeInTheDocument();
  view.unmount();
  const snapshot = await exportData();
  await resetData();
  await importData(snapshot);
  view = show();
  await start();
  expect(screen.getByRole('heading', { name: words[22].word })).toBeInTheDocument();
  expect(await db.attempts.count()).toBe(1);
  view.unmount();
});

test('skip is guarded against double clicks and a failed save keeps the current word', async () => {
  show();
  await start();
  vi.spyOn(db.vocabularyStudy, 'put').mockRejectedValueOnce(new Error('storage full'));
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save progress');
  expect(screen.getByRole('heading', { name: words[0].word })).toBeInTheDocument();
  const skip = screen.getByRole('button', { name: 'Skip' });
  fireEvent.click(skip);
  fireEvent.click(skip);
  await screen.findByRole('heading', { name: words[1].word });
  expect((await db.vocabularyStudy.get(studyScope('A1', 'People and family')))?.visitedIds).toEqual(
    [words[0].id],
  );
});

test('finishing twenty skipped cards opens another group immediately without scoring or revealing them', async () => {
  show();
  await start();
  for (let index = 0; index < 20; index++) {
    await screen.findByRole('heading', { name: words[index].word });
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  }
  // The results board has the page to itself until the learner goes back.
  await screen.findByRole('heading', { name: 'Session complete' });
  expect(screen.queryByRole('button', { name: /Word library/ })).not.toBeInTheDocument();
  const board = screen.getByRole('region', { name: 'Session complete' });
  expect(board.querySelector('[data-tone="skipped"]')).toHaveTextContent('Skipped20');
  expect(board.querySelector('[data-tone="studied"]')).toHaveTextContent('Studied0');
  expect(within(board).getAllByRole('listitem')).toHaveLength(20);
  expect(await db.attempts.count()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.getByRole('button', { name: 'Review this group →' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Study next group →' }));
  await screen.findByRole('heading', { name: words[20].word });
});

test('changing practice mode preserves the next word and typing starts with a fresh answer', async () => {
  show();
  await start();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  await screen.findByRole('heading', { name: words[1].word });
  fireEvent.click(screen.getByRole('button', { name: 'Back, keep progress' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Type the word' }));
  const button = screen.getByRole('button', { name: /Start practice/ });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByRole('heading', { name: words[1].meaning });
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('');
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), {
    target: { value: words[1].word },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Good' }));
  await screen.findByRole('heading', { name: words[2].meaning });
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('');
});

test('listen and spell renders letter slots, hides meaning and first letter until Hint, and checks on Enter', async () => {
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'Listen and spell' }));
  const button = screen.getByRole('button', { name: /Start practice/ });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByRole('heading', { name: 'Type the word you hear' });
  expect(screen.queryByText(words[0].meaning)).not.toBeInTheDocument();
  const slotBox = document.querySelector('.translation-slot-box');
  expect(slotBox).not.toBeNull();
  expect(slotBox).toHaveTextContent(
    new RegExp(`Letter pattern · ${words[0].word.length} letters?`),
  );

  const hint = screen.getByRole('button', { name: 'Hint' });
  expect(hint).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(hint);
  expect(screen.getByRole('button', { name: 'Hide hint' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByText(words[0].meaning)).toBeInTheDocument();
  expect(slotBox).toHaveTextContent(new RegExp(`Starts with “${words[0].word[0]}”`));

  const textbox = screen.getByRole('textbox', { name: 'Your answer' });
  fireEvent.change(textbox, { target: { value: words[0].word } });
  fireEvent.keyDown(textbox, { key: 'Enter' });
  expect(await screen.findByRole('group', { name: /Correct/ })).toBeInTheDocument();
  expect(textbox).toHaveAttribute('readonly');

  // Pressing 3 rates Good and moves cleanly without typing '3' into the next word box.
  fireEvent.keyDown(window, { key: '3' });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Hint' })).toBeInTheDocument());
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('');
  expect(screen.queryByText(words[1].meaning)).not.toBeInTheDocument();
});

test('keyboard shortcuts reveal and rate, and a remembered word moves to the second pile', async () => {
  show();
  await start();
  expect(screen.getByRole('heading', { name: words[0].word })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: ' ' });
  expect(screen.getByRole('button', { name: 'Good' })).toHaveAttribute('aria-keyshortcuts', '3');
  fireEvent.keyDown(window, { key: '3' });
  await screen.findByRole('heading', { name: words[1].word });
  fireEvent.click(screen.getByRole('button', { name: 'Back, keep progress' }));

  const remembered = await screen.findByRole('region', { name: /Remembered/ });
  await waitFor(() => expect(within(remembered).getByText(words[0].word)).toBeInTheDocument());
  const toLearn = screen.getByRole('region', { name: /To learn/ });
  expect(within(toLearn).queryByText(words[0].word)).not.toBeInTheDocument();
  expect(within(toLearn).getByText(words[1].word)).toBeInTheDocument();
});

test('a session fills the screen with one way back at the top and its actions in the footer', async () => {
  show();
  await start();
  const dialog = screen.getByRole('dialog', { name: 'Vocabulary practice: Flashcards' });
  expect(document.documentElement).toHaveClass('study-focus-open');
  // Back comes first and is the only control above the card; Skip and Reveal sit in the footer.
  const buttons = within(dialog).getAllByRole('button');
  expect(buttons).toHaveLength(4);
  expect(buttons[0]).toHaveAccessibleName('Back, keep progress');
  expect(buttons[1]).toHaveAccessibleName('Listen');
  expect(buttons[2]).toHaveAccessibleName('Skip');
  expect(buttons[3]).toHaveAccessibleName('Reveal answer');
  expect(within(dialog).getByRole('progressbar', { name: 'Group progress' })).toHaveAttribute(
    'aria-valuenow',
    '0',
  );
  expect(screen.queryByText(/Space: reveal/)).not.toBeInTheDocument();
  // Escape leaves the full screen; the chooser is back and the page scrolls again.
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.documentElement).not.toHaveClass('study-focus-open');
  expect(screen.getByRole('button', { name: /Start practice/ })).toBeInTheDocument();
});

test('multiple choice picks with number keys, checks with Enter and offers only Again after a wrong pick', async () => {
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'Multiple choice' }));
  const button = screen.getByRole('button', { name: /Start practice/ });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByRole('heading', { name: words[0].word });
  const check = screen.getByRole('button', { name: 'Check answer' });
  expect(check).toBeDisabled();
  const choices = within(
    screen.getByRole('group', { name: 'Choose the meaning of the word' }),
  ).getAllByRole('button');
  expect(choices).toHaveLength(4);
  const wrong = choices.findIndex(
    (choice, slot) => choice.textContent !== `${slot + 1}${words[0].meaning}`,
  );
  fireEvent.keyDown(window, { key: String(wrong + 1) });
  expect(choices[wrong]).toHaveAttribute('aria-pressed', 'true');
  expect(check).toBeEnabled();
  fireEvent.keyDown(window, { key: 'Enter' });
  const verdict = screen.getByRole('group', { name: /Not quite/ });
  expect(within(verdict).getAllByRole('button')).toHaveLength(1);
  expect(within(verdict).getByRole('button', { name: 'Again' })).toBeEnabled();
  // Good is not on offer after a wrong pick, so its key does nothing.
  fireEvent.keyDown(window, { key: '3' });
  expect(screen.getByRole('heading', { name: words[0].word })).toBeInTheDocument();
  expect(await db.attempts.count()).toBe(0);
  fireEvent.keyDown(window, { key: '1' });
  await screen.findByRole('heading', { name: words[1].word });
  expect(await db.attempts.count()).toBe(1);
});

test('type the word renders letter slots like translation practice, reveals first letter on Hint, and checks on Enter', async () => {
  show();
  fireEvent.click(screen.getByRole('radio', { name: 'Type the word' }));
  const startBtn = screen.getByRole('button', { name: /Start practice/ });
  await waitFor(() => expect(startBtn).toBeEnabled());
  fireEvent.click(startBtn);

  await screen.findByRole('heading', { name: words[0].meaning });
  const slotBox = document.querySelector('.translation-slot-box');
  expect(slotBox).not.toBeNull();
  const letters = [...words[0].word].filter((c) => /[\p{L}\p{N}]/u.test(c));
  expect(slotBox).toHaveTextContent(new RegExp(`Letter pattern · ${letters.length} letters?`));
  expect(slotBox!.querySelectorAll('.translation-slot-char.is-blank')).toHaveLength(letters.length);

  // Clicking Hint reveals only the first letter in the slot box.
  fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
  const hinted = slotBox!.querySelectorAll('.translation-slot-char.is-hinted');
  expect(hinted).toHaveLength(1);
  expect(hinted[0]).toHaveTextContent(words[0].word[0]);
  expect(slotBox).toHaveTextContent(new RegExp(`Starts with “${words[0].word[0]}”`));

  const textbox = screen.getByRole('textbox', { name: 'Your answer' });
  const checkBtn = screen.getByRole('button', { name: 'Check answer' });
  expect(checkBtn).toBeDisabled();

  // Empty / Shift+Enter / IME Enter do not trigger Check.
  fireEvent.keyDown(textbox, { key: 'Enter' });
  expect(screen.queryByRole('group', { name: /Correct/ })).not.toBeInTheDocument();

  fireEvent.change(textbox, { target: { value: words[0].word } });
  expect(slotBox!.querySelectorAll('.translation-slot-char.is-typed')).toHaveLength(letters.length);
  fireEvent.keyDown(textbox, { key: 'Enter', shiftKey: true });
  expect(screen.queryByRole('group', { name: /Correct/ })).not.toBeInTheDocument();
  fireEvent.keyDown(textbox, { key: 'Enter', isComposing: true });
  expect(screen.queryByRole('group', { name: /Correct/ })).not.toBeInTheDocument();

  // Plain Enter triggers Check answer immediately.
  fireEvent.keyDown(textbox, { key: 'Enter' });
  expect(await screen.findByRole('group', { name: /Correct/ })).toBeInTheDocument();
  expect(textbox).toHaveAttribute('readonly');

  // Advancing resets hint and slot input for the next word.
  fireEvent.keyDown(window, { key: '3' });
  await screen.findByRole('heading', { name: words[1].meaning });
  expect(screen.getByRole('button', { name: 'Hint' })).toHaveAttribute('aria-expanded', 'false');
});
