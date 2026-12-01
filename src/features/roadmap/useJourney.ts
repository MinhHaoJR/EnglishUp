import { useMemo } from 'react';
import { useApp } from '../../app/store';
import { useLive } from '../../components/shared';
import {
  listenings,
  readings,
  speakingPrompts,
  tenses,
  vocabulary,
  writingPrompts,
} from '../../data/content';
import type { Roadmap } from '../../data/schema';
import { buildJourney, journeyProgress } from '../../services/journey';
import { db } from '../../services/storage';

/** A path's day-by-day map and where the learner is on it, kept live as attempts are saved. */
export function useJourney(path: Roadmap | undefined) {
  const refresh = useApp((s) => s.refresh);
  const journey = useMemo(
    () =>
      path
        ? buildJourney(path, {
            words: vocabulary,
            readings,
            listenings,
            speaking: speakingPrompts,
            writing: writingPrompts,
            tenses,
          })
        : null,
    // The library is module state; refresh changes when it is reloaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, refresh],
  );
  const { value: attempts } = useLive(() => db.attempts.toArray());
  const progress = useMemo(
    () => (journey ? journeyProgress(journey, attempts ?? []) : null),
    [journey, attempts],
  );
  return { journey, progress, loading: attempts === undefined };
}
