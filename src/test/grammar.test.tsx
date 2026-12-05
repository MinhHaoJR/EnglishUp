import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import { db, defaults, resetData } from '../services/storage';
import { structures, tenses } from '../data/content';
import userEvent from '@testing-library/user-event';
import Grammar from '../features/grammar/Grammar';

beforeEach(async () => {
  await resetData();
  useApp.setState({ settings: { ...defaults, language: 'vi' }, ready: true });
});

const show = () =>
  render(
    <MemoryRouter>
      <Grammar />
    </MemoryRouter>,
  );

test('the pattern catalogue has 100 original entries the quiz can blank out', () => {
  expect(structures).toHaveLength(100);
  for (const s of structures) {
    expect(s.example.split(s.key)).toHaveLength(2);
    expect(new Set([s.key, ...s.options]).size).toBe(3);
  }
});

test('learners can browse, filter and search the patterns', () => {
  show();
  expect(screen.getByRole('status')).toHaveTextContent('Đang hiện 100 / 100 cấu trúc');
  fireEvent.change(screen.getByRole('combobox', { name: 'Nhóm cấu trúc' }), {
    target: { value: 'v-ing' },
  });
  expect(screen.getByRole('status')).toHaveTextContent('Đang hiện 10 / 100 cấu trúc');
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm cấu trúc' }), {
    target: { value: 'enjoy' },
  });
  const card = screen.getByRole('heading', { name: 'Enjoy + V-ing' }).closest('article')!;
  expect(within(card).getByText('enjoys painting').tagName).toBe('MARK');
  expect(within(card).getByText('Mai thích vẽ tranh vào sáng Chủ nhật.')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Đang hiện 1 / 100 cấu trúc');
});

test('practice fills the screen, checks each blank at once and saves the attempt', async () => {
  show();
  fireEvent.change(screen.getByRole('combobox', { name: 'Nhóm cấu trúc' }), {
    target: { value: 'degree' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Luyện tập' }));
  const group = structures.filter((s) => s.group === 'degree');
  const dialog = screen.getByRole('dialog', { name: 'Luyện mẫu câu' });
  const rail = within(dialog).getByRole('progressbar', { name: 'Tiến độ bài luyện' });

  for (let i = 0; i < group.length; i++) {
    expect(rail).toHaveAttribute('aria-valuetext', `${i}/${group.length} câu`);
    const hint = within(dialog).getByText(/^Gợi ý nghĩa:/).textContent!;
    const s = group.find((item) => hint.endsWith(item.translation))!;
    expect(within(dialog).getByRole('heading', { level: 2 })).toHaveFocus();
    const check = within(dialog).getByRole('button', { name: 'Kiểm tra' });
    expect(check).toBeDisabled();
    // The first answer is wrong, the second is skipped, the rest are right.
    if (i === 1) fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua' }));
    else {
      fireEvent.click(within(dialog).getByRole('button', { name: i === 0 ? s.options[0] : s.key }));
      fireEvent.click(check);
    }
    const verdict = i === 0 ? 'Chưa đúng' : i === 1 ? 'Đã bỏ qua' : 'Chính xác!';
    expect(within(dialog).getByText(verdict, { selector: 'strong' })).toBeInTheDocument();
    // After checking, the blank holds the right words and the tiles are locked.
    expect(within(dialog).getByText(s.key, { selector: 'mark' })).toBeInTheDocument();
    expect(
      within(dialog).getByRole('group', { name: 'Chọn từ điền vào chỗ trống' }),
    ).toBeDisabled();
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: i + 1 < group.length ? 'Tiếp tục' : 'Xem kết quả',
      }),
    );
  }

  expect(await screen.findByRole('heading', { name: 'Kết quả: 3 / 5' })).toHaveFocus();
  await waitFor(async () => {
    const [attempt] = await db.attempts.where('skill').equals('grammar').toArray();
    expect(attempt).toMatchObject({ score: 60, label: 'Cấu trúc câu · Quá… / đủ…' });
  });
});

test('Esc leaves the practice and gives the focus back to the practice button', () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Luyện tập' }));
  expect(screen.getByRole('dialog', { name: 'Luyện mẫu câu' })).toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Luyện tập' })).toHaveFocus();
});

test('the tenses cover the twelve tenses plus be going to, each with a check that has one right answer', () => {
  expect(tenses).toHaveLength(13);
  expect(tenses.filter((t) => t.group === 'present')).toHaveLength(4);
  expect(tenses.filter((t) => t.group === 'past')).toHaveLength(4);
  expect(tenses.filter((t) => t.group === 'future')).toHaveLength(5);
  for (const tense of tenses)
    for (const q of tense.practice) expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
});

test('the grammar page has a tenses part: pick a tense, read its form, take the quick check', async () => {
  show();
  expect(screen.getByRole('heading', { name: 'Ngữ pháp', level: 1 })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: /Các thì/ }));
  // The timeline starts with the first tense; another one opens from its time column.
  expect(screen.getByRole('heading', { name: 'Hiện tại đơn', level: 2 })).toBeInTheDocument();
  const past = screen.getByRole('heading', { name: 'Quá khứ' }).closest('section')!;
  await userEvent.click(within(past).getByRole('button', { name: /Quá khứ đơn/ }));
  const card = screen.getByRole('article');
  expect(within(card).getByRole('heading', { name: 'Quá khứ đơn' })).toBeInTheDocument();
  expect(within(card).getByText('S + V2/ed')).toBeInTheDocument();
  expect(within(card).getByText('yesterday')).toBeInTheDocument();

  // Answer the three checks: the right one, then two wrong ones.
  const tense = tenses.find((t) => t.id === 't-past-simple')!;
  const check = within(card).getByRole('heading', { name: 'Luyện nhanh' }).closest('section')!;
  const items = within(check).getAllByRole('listitem');
  for (const [i, q] of tense.practice.entries()) {
    const pick = i === 0 ? q.answer : q.options.find((o) => o !== q.answer)!;
    await userEvent.click(within(items[i]).getByRole('button', { name: pick }));
  }
  expect(within(check).getByText(/Kết quả: 1\/3 câu đúng/)).toBeInTheDocument();
  await waitFor(async () => {
    const [attempt] = await db.attempts.toArray();
    expect(attempt).toMatchObject({
      skill: 'grammar',
      score: 33,
      label: 'Các thì / Tenses · Past simple',
    });
  });
});

test('tenses view omits duplicate English subtitle in English mode', async () => {
  useApp.setState({ settings: { ...defaults, language: 'en' }, ready: true });
  show();
  await userEvent.click(screen.getByRole('tab', { name: /Tenses/ }));
  const card = screen.getByRole('article');
  expect(
    within(card).getByRole('heading', { name: 'Present simple', level: 2 }),
  ).toBeInTheDocument();
  expect(within(card).queryAllByText('Present simple')).toHaveLength(1);
});
