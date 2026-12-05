/** A question whose evidence should be marked in the passage: its number and whether the learner got it right. */
export type EvidenceMark = { n: number; right: boolean };
export type EvidenceSegment = { text: string; marks: EvidenceMark[] };

const abbreviations = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|St|Prof|etc|e\.g|i\.e|vs)\.$/i;

/** Where the sentence holding [from, to) starts and ends: whole sentences read better than a clipped phrase. */
function sentenceAround(text: string, from: number, to: number): [number, number] {
  let start = from;
  while (start > 0) {
    const before = text.slice(0, start);
    if (/\n\s*$/.test(before)) break;
    const end = /[.!?]["”’)]*\s+$/.exec(before);
    if (end && !abbreviations.test(before.slice(0, end.index + 1))) break;
    start--;
  }
  const stop = /[.!?]["”’)]*(?=\s|$)|\n/g;
  stop.lastIndex = Math.max(from, to - 1);
  let end = text.length;
  for (let m = stop.exec(text); m; m = stop.exec(text)) {
    if (m[0] === '\n') {
      end = m.index;
      break;
    }
    if (!abbreviations.test(text.slice(0, m.index + 1))) {
      end = m.index + m[0].length;
      break;
    }
  }
  return [start, end];
}

/**
 * Splits a passage into plain and marked parts: each question's evidence is found in the text and widened to its
 * whole sentence (or, with `whole: false`, marked exactly as quoted); a part that answers several questions carries
 * all their numbers. Evidence that is not in the text is skipped.
 */
export function evidenceSegments(
  text: string,
  evidence: { text: string; mark: EvidenceMark }[],
  { whole = true }: { whole?: boolean } = {},
): EvidenceSegment[] {
  const ranges = evidence.flatMap(({ text: quote, mark }) => {
    const exact = quote.trim();
    const at = exact ? text.indexOf(exact) : -1;
    if (at < 0) return [];
    const range: [number, number] = whole
      ? sentenceAround(text, at, at + exact.length)
      : [at, at + exact.length];
    return [{ range, mark }];
  });
  const cuts = [...new Set([0, text.length, ...ranges.flatMap((r) => r.range)])].sort(
    (a, b) => a - b,
  );
  const segments: EvidenceSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]];
    const marks = ranges
      .filter((r) => r.range[0] <= from && to <= r.range[1])
      .map((r) => r.mark)
      .sort((a, b) => a.n - b.n);
    const last = segments[segments.length - 1];
    const same = last && last.marks.map((m) => m.n).join() === marks.map((m) => m.n).join();
    if (same) last.text += text.slice(from, to);
    else segments.push({ text: text.slice(from, to), marks });
  }
  return segments.filter((s) => s.text);
}
