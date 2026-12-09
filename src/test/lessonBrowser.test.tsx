import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import { db, defaults, resetData, logAttempt } from '../services/storage';
import Listening from '../features/listening/Listening';
import { listenings } from '../data/content';
import { byLevel } from '../components/LessonBrowser';

beforeEach(async () => {
  await resetData();
  useApp.setState({
    settings: { ...defaults, language: 'en' },
    level: 'all',
    topic: 'all',
    ready: true,
  });
});

test('the lesson list marks done lessons, counts them per level and offers the next one', async () => {
  const [first, second] = byLevel(listenings);
  await logAttempt('listening', 75, Date.now(), first.title);
  render(
    <MemoryRouter>
      <Listening />
    </MemoryRouter>,
  );
  const band = screen.getByRole('navigation', { name: 'Choose a level' });
  const controls = band.closest('.lesson-controls');
  expect(controls).not.toBeNull();
  expect(controls!.querySelector('.lesson-tools')).not.toBeNull();
  const levelButton = within(band).getByRole('button', { name: new RegExp(`^${first.level}`) });
  expect(await within(levelButton).findByText(/^1\//)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: `Next lesson: ${second.title}` })).toBeInTheDocument();
  const firstCard = screen.getByRole('heading', { name: first.title }).closest('article')!;
  expect(firstCard).toHaveTextContent('75%');
  expect(firstCard.querySelector('.lesson-card-foot')).not.toBeNull();

  fireEvent.click(screen.getByRole('checkbox', { name: 'Not done yet' }));
  expect(screen.queryByRole('heading', { name: first.title })).not.toBeInTheDocument();

  fireEvent.click(levelButton);
  expect(useApp.getState().level).toBe(first.level);
  expect(await db.attempts.count()).toBe(1);
});

test('the skill banner renders scenic artwork, live counts and CEFR filter chips', async () => {
  const [first] = byLevel(listenings);
  await logAttempt('listening', 80, Date.now(), first.title);
  const { container } = render(
    <MemoryRouter>
      <Listening />
    </MemoryRouter>,
  );

  const banner = await screen.findByRole('region');
  expect(banner).toHaveAttribute('data-skill-theme', 'listening');
  const backdrop = banner.querySelector('img.skill-banner-backdrop');
  expect(backdrop).toHaveAttribute('src', '/art/overview-sky.jpg');

  const statValues = Array.from(banner.querySelectorAll('.skill-banner-stats dd')).map((el) =>
    el.textContent?.trim(),
  );
  expect(statValues).toEqual([
    String(listenings.length),
    '1',
    `${Math.round((1 / listenings.length) * 100)}%`,
  ]);

  const levelBand = container.querySelector('.level-band');
  expect(levelBand).not.toBeNull();
  const chipLabels = Array.from(levelBand!.querySelectorAll('button')).map(
    (b) => b.textContent?.trim() ?? '',
  );
  expect(chipLabels).toHaveLength(7);
  expect(chipLabels[0]).toMatch(/^(All|Tất cả)/);
  ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].forEach((lvl, idx) => {
    expect(chipLabels[idx + 1]).toContain(lvl);
  });
});
