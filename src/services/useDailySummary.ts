import { useMemo } from 'react';
import { useApp } from '../app/store';
import { vocabulary } from '../data/content';
import { useLive } from '../components/shared';
import { useAuth } from './auth';
import { dailyTasks, streakOf, weekOf } from './daily';
import { getProgress, openSkills } from './progress';
import { recommend } from './recommend';
import { db, type LearningLanguage } from './storage';

/**
 * Live daily-overview snapshot shared by the topbar streak popover and the dashboard overview,
 * keeping daily tasks, streak state and weekly progress synchronized everywhere.
 */
export function useDailySummary(learningLanguage: LearningLanguage = 'en') {
  const settings = useApp((s) => s.settings);
  const refresh = useApp((s) => s.refresh);
  const email = useAuth((state) => state.email);
  const signedIn = Boolean(email);

  const { value: attempts = [], error } = useLive(
    () =>
      db.attempts
        .orderBy('timestamp')
        .reverse()
        .filter((a) => (a.learningLanguage ?? 'en') === learningLanguage)
        .toArray(),
    [learningLanguage],
  );
  const { value: reviews = [] } = useLive(() => db.reviews.toArray(), []);
  const { value: custom = [] } = useLive(() => db.words.toArray(), []);

  const dueCards = useMemo(() => {
    if (learningLanguage !== 'en' || reviews.length === 0) return 0;
    const now = Date.now();
    const dueIds = new Set<string>();
    for (const review of reviews) {
      if (review.due <= now) dueIds.add(review.id);
    }
    if (dueIds.size === 0) return 0;
    let count = 0;
    for (const word of vocabulary) if (dueIds.has(word.id)) count++;
    for (const word of custom) if (dueIds.has(word.id)) count++;
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learningLanguage, reviews, custom, refresh]);

  const goal = settings.dailyGoal;
  const onlySkills = useMemo(() => openSkills(signedIn), [signedIn]);
  const streakOpts = useMemo(
    () => ({ goalMinutes: goal, onlySkills, dueCards }),
    [goal, onlySkills, dueCards],
  );

  const progress = useMemo(
    () => getProgress(attempts, Date.now(), streakOpts),
    [attempts, streakOpts],
  );
  const streak = useMemo(() => streakOf(attempts, streakOpts), [attempts, streakOpts]);
  const week = useMemo(() => weekOf(attempts, goal, streakOpts), [attempts, goal, streakOpts]);
  const plan = useMemo(
    () => recommend(attempts, dueCards, Date.now(), 3, onlySkills),
    [attempts, dueCards, onlySkills],
  );
  const tasks = useMemo(() => dailyTasks(attempts, plan, goal), [attempts, plan, goal]);

  return {
    attempts,
    error,
    dueCards,
    goal,
    signedIn,
    progress,
    streak,
    week,
    plan,
    tasks,
  };
}
