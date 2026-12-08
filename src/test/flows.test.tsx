import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import { db, defaults, resetData, exportData, importData } from '../services/storage';
import Vocabulary from '../features/vocabulary/Vocabulary';
import Reading from '../features/reading/Reading';
import Listening from '../features/listening/Listening';
import Speaking from '../features/speaking/Speaking';
import Writing from '../features/writing/Writing';
import Dashboard from '../features/dashboard/Dashboard';
import {
  readings,
  listenings,
  vocabulary,
  speakingPrompts,
  writingPrompts,
  dictations,
} from '../data/content';
import { exportCSV, importCSV } from '../services/csv';
import { byLevel } from '../components/LessonBrowser';
import { isCorrect, optionsOf } from '../components/Questions';
import { evidenceLine, type Question } from '../data/schema';
import { useAuth } from '../services/auth';
beforeEach(async () => {
  await resetData();
  useApp.setState({
    settings: { ...defaults, language: 'en', newCards: 1 },
    level: 'all',
    topic: 'all',
    ready: true,
  });
});
function show(element: React.ReactNode) {
  return render(<MemoryRouter>{element}</MemoryRouter>);
}
async function startVocabulary() {
  const button = screen.getByRole('button', { name: /Start practice/ });
  await waitFor(() => expect(button).toBeEnabled(), { timeout: 4000 });
  fireEvent.click(button);
  await screen.findByRole('button', { name: 'Reveal answer' }, { timeout: 4000 });
}
async function verifyAttempt(skill: string) {
  await waitFor(async () => expect(await db.attempts.where('skill').equals(skill).count()).toBe(1));
}
/** Answers the question on screen correctly: its tile, or its first answer typed in. */
function answerRight(q: Question, en = true) {
  const options = optionsOf(q);
  if (options.length) {
    const tiles = screen.getByRole('group', { name: en ? 'Choose an answer' : 'Chọn đáp án' });
    const right = options.find((option) => isCorrect(q, option));
    fireEvent.click(within(tiles).getByRole('button', { name: right }));
  } else
    fireEvent.change(
      screen.getByRole('textbox', { name: en ? 'Your answer' : 'Câu trả lời của bạn' }),
      { target: { value: q.answers[0] } },
    );
}
/** Answers every question of a lesson right, one after another, then checks the set once. */
function checkAll(questions: Question[], en = true) {
  questions.forEach((q, n) => {
    answerRight(q, en);
    if (n + 1 < questions.length)
      fireEvent.click(screen.getByRole('button', { name: en ? 'Next question' : 'Câu tiếp' }));
  });
  fireEvent.click(screen.getByRole('button', { name: en ? 'Check answers' : 'Kiểm tra' }));
}
test('vocabulary advances a card, schedules it and persists the attempt', async () => {
  show(<Vocabulary />);
  await startVocabulary();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Good' }));
  await screen.findByRole('heading', { name: vocabulary[1].word });
  await verifyAttempt('vocabulary');
  expect(await db.reviews.count()).toBe(1);
});

test('large library pages are bounded and search and topic changes return to page one', () => {
  show(<Vocabulary />);
  fireEvent.click(screen.getByRole('button', { name: /Word library/ }));
  expect(screen.getAllByRole('article')).toHaveLength(30);
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByText('Page 2/171 · 5124 matching words')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search words' }), {
    target: { value: 'pineapple' },
  });
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('heading', { name: /pineapple/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search words' }), {
    target: { value: '' },
  });
  expect(screen.getByText('Page 1/171 · 5124 matching words')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Change topic' }));
  fireEvent.click(screen.getByRole('button', { name: 'People and family 50 words' }));
  expect(screen.getByText('Page 1/2 · 50 matching words')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getAllByRole('article')).toHaveLength(20);
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  fireEvent.change(screen.getByRole('combobox', { name: 'Level' }), { target: { value: 'A2' } });
  expect(screen.getAllByRole('article')).toHaveLength(10);
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
});

test('a new A1 card persists through backup, reset and restore; CSV includes a whole topic', async () => {
  useApp.setState({ level: 'A1', topic: 'People and family' });
  const view = show(<Vocabulary />);
  await startVocabulary();
  expect(screen.getByRole('heading', { name: 'person' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Good' }));
  await verifyAttempt('vocabulary');
  view.unmount();
  const snapshot = await exportData();
  await resetData();
  await importData(snapshot);
  expect(await db.reviews.get('v-common-person')).toMatchObject({ total: 1, correct: 1 });
  expect((await db.attempts.toArray())[0].label).toBe('person');
  const topic = vocabulary.filter((word) => word.topic === 'People and family');
  const imported = importCSV(exportCSV(topic));
  expect(imported).toHaveLength(50);
  expect(imported.map((word) => word.word)).toEqual(topic.map((word) => word.word));
});

test('IT topics filter the library and practice, and persist a review across remount', async () => {
  let view = show(<Vocabulary />);
  fireEvent.click(screen.getByRole('button', { name: 'Specialist' }));
  fireEvent.click(screen.getByRole('button', { name: 'IT: Programming 30 words' }));
  fireEvent.click(screen.getByRole('button', { name: /Word library/ }));
  const group = screen.getByRole('region', { name: 'IT: Programming' });
  expect(within(group).getAllByRole('article')).toHaveLength(30);
  expect(screen.queryByRole('region', { name: 'Daily life' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Level' }), { target: { value: 'B1' } });
  expect(within(group).getAllByRole('article')).toHaveLength(15);
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  await startVocabulary();
  expect(screen.getByRole('heading', { name: 'variable' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Good' }));
  await verifyAttempt('vocabulary');
  expect(await db.reviews.get('v-extra-variable')).toMatchObject({ total: 1 });
  view.unmount();
  view = show(<Vocabulary />);
  await startVocabulary();
  const nextWord = vocabulary.filter(
    (word) => word.topic === 'IT: Programming' && word.level === 'B1',
  )[1];
  expect(screen.getByRole('heading', { name: nextWord.word })).toBeInTheDocument();
  expect((await db.attempts.toArray())[0].label).toBe('variable');
  view.unmount();
});

test('Vietnamese topics and accent-free search include custom imported topics', async () => {
  useApp.setState({ settings: { ...defaults, language: 'vi' } });
  await db.words.add({
    id: 'custom-topic',
    word: 'widget',
    ipa: '',
    pos: 'noun',
    meaning: 'tiện ích',
    definition: 'a small interface element',
    examples: ['Add a widget to the page.'],
    level: 'B1',
    topic: 'My project',
    custom: true,
  });
  show(<Vocabulary />);
  fireEvent.click(await screen.findByRole('button', { name: 'Tự thêm' }));
  expect(screen.getByRole('button', { name: 'My project 1 từ' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Chuyên ngành' }));
  fireEvent.click(screen.getByRole('button', { name: 'IT: Cơ sở dữ liệu 30 từ' }));
  fireEvent.click(screen.getByRole('button', { name: /Sổ từ vựng/ }));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm từ vựng' }), {
    target: { value: 'co so du lieu' },
  });
  expect(screen.getAllByRole('heading', { name: /database/ }).length).toBeGreaterThan(0);
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm từ vựng' }), {
    target: { value: 'not-a-word' },
  });
  expect(screen.queryAllByRole('article')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
  expect(screen.getAllByRole('article')).toHaveLength(30);
  fireEvent.click(screen.getByRole('button', { name: 'Đổi chủ đề' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tự thêm' }));
  fireEvent.click(screen.getByRole('button', { name: 'My project 1 từ' }));
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('heading', { name: /widget/ })).toBeInTheDocument();
});
test('reading checks every answer together, marks the passage, then translates and logs the score', async () => {
  show(<Reading />);
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  const lesson = byLevel(readings)[0];
  const total = lesson.questions.length;
  const markTitles = () =>
    screen
      .queryAllByTitle(/^Question \d/)
      .map((m) => m.title)
      .join(', ');
  // The lesson fills the screen and opens on its passage.
  expect(screen.getByRole('dialog', { name: `Reading: ${lesson.title}` })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: lesson.title })).toHaveFocus();
  // Nothing is marked or translated before checking.
  expect(screen.queryByRole('heading', { name: 'Vietnamese translation' })).not.toBeInTheDocument();
  expect(markTitles()).toBe('');
  for (const [n, q] of lesson.questions.entries()) {
    // The check stays shut until every question has an answer, and nothing is marked meanwhile.
    expect(screen.getByRole('button', { name: 'Check answers' })).toBeDisabled();
    answerRight(q);
    expect(markTitles()).toBe('');
    if (n + 1 < total) fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  await verifyAttempt('reading');
  expect((await db.attempts.toArray())[0].score).toBe(100);
  expect(await screen.findByRole('heading', { name: `Result: ${total} / ${total}` })).toHaveFocus();
  // One check marks every answer sentence in the passage at once.
  for (let n = 1; n <= total; n++) expect(markTitles()).toContain(`Question ${n}`);
  // The Vietnamese translation opens with the result.
  expect(screen.getByRole('heading', { name: 'Vietnamese translation' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next lesson' }));
  const next = byLevel(readings)[1];
  expect(screen.getByRole('dialog', { name: `Reading: ${next.title}` })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: next.title })).toHaveFocus();
  expect(screen.queryByRole('heading', { name: /^Result/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Check answers' })).toBeDisabled();
  expect(await db.attempts.count()).toBe(1);
});
test('listening keeps the transcript locked until every answer is checked', async () => {
  show(<Listening />);
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  // The list shows the easiest level first.
  const [first, second] = listenings.filter((lesson) => lesson.level === 'A1');
  expect(screen.getByRole('dialog', { name: `Listening: ${first.title}` })).toBeInTheDocument();
  const lock = 'The transcript opens once you finish the questions.';
  expect(screen.getByText(lock)).toBeInTheDocument();
  checkAll(first.questions);
  await verifyAttempt('listening');
  expect(await screen.findByRole('heading', { name: 'Transcript' })).toBeInTheDocument();
  expect(screen.queryByText(lock)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next lesson' }));
  expect(screen.getByRole('heading', { name: second.title })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Transcript' })).not.toBeInTheDocument();
});
test('after the check, the transcript bolds each answer on its own line with its question number', async () => {
  useApp.setState({ settings: { ...defaults, language: 'en', newCards: 1, transcript: true } });
  show(<Listening />);
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  const lesson = listenings.filter((l) => l.level === 'A1')[0];
  const transcript = () =>
    screen.getByRole('heading', { name: 'Transcript' }).closest('section') as HTMLElement;
  // The transcript is open from the start in this setting, but nothing is marked before the check.
  expect(transcript().querySelectorAll('mark')).toHaveLength(0);
  // Question 1 wrong, the rest right.
  lesson.questions.forEach((q, n) => {
    if (n === 0) {
      const tiles = screen.getByRole('group', { name: 'Choose an answer' });
      const wrong = q.options!.find((option) => !isCorrect(q, option))!;
      fireEvent.click(within(tiles).getByRole('button', { name: wrong }));
    } else answerRight(q);
    if (n + 1 < lesson.questions.length)
      fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
  });
  fireEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  await verifyAttempt('listening');

  const lines = [...transcript().querySelectorAll('.transcript-line')];
  expect(lines).toHaveLength(lesson.lines.length);
  lesson.questions.forEach((q, i) => {
    const n = i + 1;
    const at = evidenceLine(lesson.lines, q.evidence);
    const tags = [...transcript().querySelectorAll('.evidence-tag')].filter(
      (tag) => tag.textContent === `Answer to question ${n}`,
    );
    // One number per question, on the line that says the answer, green when right and amber when not.
    expect(tags, q.id).toHaveLength(1);
    expect(tags[0].closest('.transcript-line'), q.id).toBe(lines[at]);
    expect(tags[0], q.id).toHaveClass(n === 1 ? 'wrong' : 'right');
    // The marked words are the stored quote itself, nothing guessed around it.
    const marked = [...lines[at].querySelectorAll('mark')]
      .filter((mark) => mark.getAttribute('title')!.split(', ').includes(`Question ${n}`))
      .map((mark) => {
        const copy = mark.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('.evidence-tag').forEach((tag) => tag.remove());
        return copy.textContent;
      })
      .join('');
    expect(marked, q.id).toBe(q.evidence.trim());
  });
  expect(
    screen.getByText(/Bold text is where the recording gives the right answer/),
  ).toBeInTheDocument();
});
test('speaking without recognition finishes with an explicit self-assessment', async () => {
  show(<Speaking />);
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  // The recorder and the reflection are on screen together; the test browser has no recognition.
  expect(screen.getByText(/Recognition is unsupported/)).toBeInTheDocument();
  // Finishing waits for the confirmation.
  fireEvent.click(screen.getByLabelText('I said all the words.'));
  const finish = screen.getByRole('button', { name: 'Finish session' });
  expect(finish).toBeDisabled();
  fireEvent.click(screen.getByLabelText('I practiced aloud and completed my self-assessment.'));
  fireEvent.click(finish);
  await verifyAttempt('speaking');
  expect((await db.attempts.toArray())[0]).toMatchObject({
    score: 33,
    label: expect.stringContaining('self-assessed'),
  });
  expect(await screen.findByRole('heading', { name: 'Result: 33%' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Next lesson' }));
  expect(
    screen.getByRole('heading', {
      name: byLevel(speakingPrompts).filter((p) => p.mode === 'read')[1].title,
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByLabelText('I practiced aloud and completed my self-assessment.'),
  ).not.toBeChecked();
});
test('writing autosaves, submits feedback, and restores a draft after remount', async () => {
  const view = show(<Writing />);
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  const editor = screen.getByRole('textbox', { name: 'Draft' });
  // The ideas box under the task stays closed until clicked, then lists the prompt's guiding questions.
  const hints = screen.getByText('Ideas').closest('details')!;
  expect(hints).not.toHaveAttribute('open');
  fireEvent.click(screen.getByText('Ideas'));
  expect(hints).toHaveAttribute('open');
  for (const q of byLevel(writingPrompts)[0].questions!) expect(hints).toHaveTextContent(q);
  await waitFor(() => expect(editor).toBeEnabled());
  const text =
    'Dear Mai, I am agree with your plan. We can visit the park because the weather is nice. Shall we meet at three?';
  fireEvent.change(editor, { target: { value: text } });
  await waitFor(async () =>
    expect((await db.drafts.get(byLevel(writingPrompts)[0].id))?.text).toBe(text),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Get feedback & save' }));
  await verifyAttempt('writing');
  expect(await db.submissions.count()).toBe(1);
  expect(screen.getByRole('region', { name: 'Feedback' })).toHaveTextContent('Agree is a verb');
  view.unmount();
  show(<Writing />);
  // The finished prompt now offers "Try again".
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice|Try again/ })[0]);
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue(text));
});
test('dashboard reconstructs progress from persisted attempts after remount', async () => {
  await db.attempts.add({
    id: 'saved',
    skill: 'reading',
    score: 80,
    duration: 120,
    timestamp: Date.now(),
    label: 'Persisted reading',
  });
  let view = show(<Dashboard />);
  expect(await screen.findByText(/1 lesson at ≥80% today/)).toBeInTheDocument();
  expect(document.querySelector('.dash-head')).not.toBeNull();
  expect(document.querySelector('.dash-skills')).toBeNull();
  expect(document.querySelector('.dash-recent')).toBeNull();
  expect(screen.getByRole('progressbar', { name: 'Daily goal' })).toHaveAttribute('value', '20');
  view.unmount();
  view = show(<Dashboard />);
  expect(await screen.findByText(/Best today 80%/)).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Daily goal' })).toHaveAttribute('value', '20');
  view.unmount();
});

test('dashboard tasks put due cards first and then the weakest skill', async () => {
  const yesterday = Date.now() - 86_400_000;
  await db.attempts.bulkAdd(
    (['vocabulary', 'listening', 'speaking', 'reading', 'writing', 'grammar'] as const).map(
      (skill) => ({
        id: skill,
        skill,
        score: skill === 'listening' ? 40 : 95,
        duration: 60,
        timestamp: yesterday,
        label: skill,
      }),
    ),
  );
  await db.reviews.add({
    id: vocabulary[0].id,
    ease: 2.5,
    interval: 1,
    repetitions: 1,
    due: yesterday,
    introduced: yesterday,
    lastReviewed: yesterday,
    correct: 1,
    total: 1,
  });
  // A guest's tasks only offer what a guest can open: the due vocabulary cards.
  let view = show(<Dashboard />);
  let tasks = within(await screen.findByRole('region', { name: /Today.s tasks/ }));
  await waitFor(() =>
    expect(tasks.getAllByRole('link')[0]).toHaveTextContent('1 card due for review'),
  );
  expect(tasks.getAllByRole('link')[0]).toHaveAttribute('href', '/vocabulary');
  expect(tasks.queryByRole('link', { name: /Listening/ })).toBeNull();
  view.unmount();

  useAuth.setState({ email: 'learner@example.test' });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('offline'))),
  );
  view = show(<Dashboard />);
  tasks = within(await screen.findByRole('region', { name: /Today.s tasks/ }));
  await waitFor(() => expect(tasks.getAllByRole('link')[1]).toHaveTextContent('Recent score 40%'));
  expect(tasks.getAllByRole('link')[0]).toHaveTextContent('1 card due for review');
  expect(tasks.getAllByRole('link')[1]).toHaveAttribute('href', '/listening');
  view.unmount();
  vi.unstubAllGlobals();
  useAuth.setState({ email: null });
});

test('continue writing opens the next prompt and keeps the saved draft and attempt', async () => {
  show(<Writing />);
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  const editor = screen.getByRole('textbox', { name: 'Draft' });
  await waitFor(() => expect(editor).toBeEnabled());
  fireEvent.change(editor, { target: { value: 'Dear Mai, let us meet in the park tomorrow.' } });
  expect(screen.queryByRole('button', { name: 'Next task' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Get feedback & save' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Next task' }));
  expect(
    screen.getByRole('heading', { name: byLevel(writingPrompts)[1].title }),
  ).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Draft' })).toBeEnabled());
  expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue('');
  expect(await db.attempts.count()).toBe(1);
  expect((await db.drafts.get(byLevel(writingPrompts)[0].id))?.text).toContain('Dear Mai');
});

test('dictation continues with an empty answer and the previous attempt saved', async () => {
  show(<Listening />);
  fireEvent.click(screen.getByRole('button', { name: 'Dictation' }));
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: byLevel(dictations)[0].text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
  expect(screen.getByText('Correct!', { selector: 'strong' })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Next sentence' }));
  expect(screen.getByRole('textbox')).toHaveValue('');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: byLevel(dictations)[1].text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
  await waitFor(async () => expect(await db.attempts.count()).toBe(2));
  expect((await db.attempts.toArray()).map((a) => a.label)).toEqual(
    expect.arrayContaining([
      `Dictation ${byLevel(dictations)[0].id}`,
      `Dictation ${byLevel(dictations)[1].id}`,
    ]),
  );
});

test('dictation Hint reveals full underscore pattern and checks on Enter', async () => {
  show(<Listening />);
  fireEvent.click(screen.getByRole('button', { name: 'Dictation' }));
  fireEvent.click(screen.getAllByRole('button', { name: /Start practice/ })[0]);

  const item = byLevel(dictations)[0];
  expect(document.querySelector('.translation-slot-box')).toBeNull();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: item.text.slice(0, 3) } });

  const hintBtn = screen.getByRole('button', { name: 'Hint' });
  expect(hintBtn).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(hintBtn);

  expect(screen.getByRole('button', { name: 'Hide hint' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const slotBox = document.querySelector('.translation-slot-box');
  expect(slotBox).not.toBeNull();
  const letters = [...item.text].filter((c) => /[\p{L}\p{N}]/u.test(c));
  expect(slotBox).toHaveTextContent(new RegExp(`Letter pattern · ${letters.length} letters?`));
  // No spoiler first letter clue; full blank slots fill live as learner types.
  expect(slotBox!.querySelector('.translation-slot-char.is-hinted')).toBeNull();
  expect(slotBox!.querySelectorAll('.translation-slot-char.is-typed')).toHaveLength(
    [...item.text.slice(0, 3)].filter((c) => /[\p{L}\p{N}]/u.test(c)).length,
  );

  const textbox = screen.getByRole('textbox');
  fireEvent.change(textbox, { target: { value: item.text } });
  fireEvent.keyDown(textbox, { key: 'Enter' });
  expect(screen.getByText('Correct!', { selector: 'strong' })).toBeInTheDocument();
});

test('the last filtered reading returns to lessons without starting an unrelated lesson', async () => {
  useApp.setState({
    level: byLevel(readings)[0].level,
    topic: byLevel(readings)[0].topic,
    settings: { ...defaults, language: 'vi' },
  });
  const filtered = byLevel(readings).filter(
    (r) => r.level === byLevel(readings)[0].level && r.topic === byLevel(readings)[0].topic,
  );
  const last = filtered[filtered.length - 1];
  show(<Reading />);
  fireEvent.click(screen.getAllByRole('button', { name: /Bắt đầu luyện tập/ }).at(-1)!);
  checkAll(last.questions, false);
  // The last lesson of the filter ends with "Done" instead of another lesson.
  expect(await screen.findByRole('heading', { name: /^Kết quả/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Bài tiếp theo' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Hoàn thành' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Bắt đầu luyện tập|Làm lại/ })).toHaveLength(
    filtered.length,
  );
  await waitFor(async () => expect(await db.attempts.count()).toBe(1));
});

test('C1 vocabulary filters, exports and persists a review through backup and restore', async () => {
  const view = show(<Vocabulary />);
  // Practice opens on the topic directory, which holds the level filter; no separate topic bar.
  expect(screen.queryByRole('region', { name: 'Current topic' })).not.toBeInTheDocument();
  // The directory can be closed to the topic bar and reopened from it.
  fireEvent.click(screen.getByRole('button', { name: 'Close list' }));
  expect(
    screen.queryByRole('region', { name: 'Choose a vocabulary topic' }),
  ).not.toBeInTheDocument();
  fireEvent.click(
    within(screen.getByRole('region', { name: 'Current topic' })).getByRole('button', {
      name: 'Change topic',
    }),
  );
  fireEvent.change(
    within(screen.getByRole('region', { name: 'Choose a vocabulary topic' })).getByRole(
      'combobox',
      {
        name: 'Level',
      },
    ),
    { target: { value: 'C1' } },
  );
  fireEvent.click(screen.getByRole('button', { name: /Word library/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Change topic' }));
  fireEvent.click(screen.getByRole('button', { name: 'Work & study' }));
  fireEvent.click(screen.getByRole('button', { name: /^Work \d+ words$/ }));
  expect(screen.getAllByRole('article')).toHaveLength(10);
  expect(screen.getByRole('heading', { name: /accountability/ })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /workload/ })).not.toBeInTheDocument();
  const exported = importCSV(
    exportCSV(vocabulary.filter((w) => w.level === 'C1' && w.topic === 'Work')),
  );
  expect(exported).toHaveLength(10);
  expect(exported.every((word) => word.level === 'C1')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  await startVocabulary();
  expect(screen.getByRole('heading', { name: 'accountability' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'Good' }));
  await verifyAttempt('vocabulary');
  view.unmount();
  const backup = await exportData();
  await resetData();
  await importData(backup);
  expect(await db.reviews.get('v-common-accountability')).toMatchObject({ total: 1, correct: 1 });
  expect((await db.attempts.toArray())[0].label).toBe('accountability');
});
