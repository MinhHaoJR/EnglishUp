import {
  listenings,
  readings,
  roadmaps,
  speakingPrompts,
  tenses,
  vocabulary,
  writingPrompts,
} from '../data/content';
import { buildJourney, type JourneyNode } from '../services/journey';
import type { Attempt } from '../services/storage';

/** A path's map built from the seed library, as the roadmap page builds it. */
export const journeyFor = (id: string) =>
  buildJourney(
    roadmaps.find((r) => r.id === id)!,
    {
      words: vocabulary,
      readings,
      listenings,
      speaking: speakingPrompts,
      writing: writingPrompts,
      tenses,
    },
  );

let next = 0;
/** The attempts a learner saves while finishing these days and gates. */
export function finishing(nodes: JourneyNode[], gateScore = 90): Attempt[] {
  const attempt = (skill: Attempt['skill'], label: string, score = 90): Attempt => ({
    id: `journey-${next++}`,
    skill,
    score,
    duration: 30,
    timestamp: Date.now() - 60_000,
    label,
  });
  return nodes.flatMap((node) =>
    node.type === 'gate'
      ? [attempt('vocabulary', node.label, gateScore)]
      : node.activities.flatMap((a) =>
          a.kind === 'words'
            ? a.words.map((w) => attempt('vocabulary', w.word))
            : [
                attempt(
                  a.kind === 'tense' ? 'grammar' : a.kind,
                  a.kind === 'speaking' ? `${a.label} (self-assessed)` : a.label,
                ),
              ],
        ),
  );
}

/** A repeatable random source, so a test can predict a gate's questions. */
export function seeded(seed = 42) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}
