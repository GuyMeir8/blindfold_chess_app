import type { Attempt, PuzzleAttempt, PuzzleMode } from './types';

export const START_RATING = 1500;

export interface RatingPoint { ts: number; rating: number }

function k(n: number) {
  // Move fast while the rating is provisional, then settle.
  return n < 10 ? 60 : n < 30 ? 36 : 22;
}

/** Ratings are recomputed from the attempt history, so every device agrees. */
export function puzzleRatingHistory(attempts: Attempt[], mode: PuzzleMode): RatingPoint[] {
  const list = attempts
    .filter((a): a is PuzzleAttempt => a.kind === 'puzzle' && a.mode === mode)
    .sort((a, b) => a.ts - b.ts);
  let r = START_RATING;
  const out: RatingPoint[] = [];
  list.forEach((a, i) => {
    const expected = 1 / (1 + 10 ** ((a.puzzleRating - r) / 400));
    r += k(i) * ((a.success ? 1 : 0) - expected);
    out.push({ ts: a.ts, rating: Math.round(r) });
  });
  return out;
}

export function currentRating(attempts: Attempt[], mode: PuzzleMode): number {
  const h = puzzleRatingHistory(attempts, mode);
  return h.length ? h[h.length - 1].rating : START_RATING;
}

export function ratingDelta(attempts: Attempt[], mode: PuzzleMode, sinceTs: number): number {
  const h = puzzleRatingHistory(attempts, mode);
  if (!h.length) return 0;
  const before = [...h].reverse().find(p => p.ts < sinceTs);
  return h[h.length - 1].rating - (before ? before.rating : START_RATING);
}
