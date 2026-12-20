import type { Attempt, VisionAttempt, VisionDrill } from './types';

export const PIECE_BANDS: [number, number][] = [[3, 6], [7, 10], [11, 14], [15, 18], [19, 22], [23, 26], [27, 32]];
export const REVEAL_LADDER = [3, 5, 8, 10, 15, 20, 0]; // 0 = never looked

export function bandOf(pieces: number) { return PIECE_BANDS.findIndex(([a, b]) => pieces >= a && pieces <= b); }
export function revealLabel(n: number) { return n === 0 ? 'no peeking' : `peek every ${n} moves`; }

export function visionSessions(attempts: Attempt[], drill?: VisionDrill): VisionAttempt[] {
  return attempts.filter((a): a is VisionAttempt => a.kind === 'vision' && (!drill || a.drill === drill)).sort((a, b) => a.ts - b.ts);
}
export const visionAcc = (xs: VisionAttempt[]) => xs.reduce((s, a) => s + a.correct, 0) / Math.max(1, xs.reduce((s, a) => s + a.total, 0));

/** Groups items by local calendar day; x is that day at noon. */
export function byDay<T>(items: T[], ts: (t: T) => number): { x: number; items: T[] }[] {
  const days = new Map<number, T[]>();
  for (const it of items) {
    const d = new Date(ts(it)); d.setHours(12, 0, 0, 0);
    const k = d.getTime();
    days.set(k, [...(days.get(k) ?? []), it]);
  }
  return [...days.entries()].sort((a, b) => a[0] - b[0]).map(([x, items]) => ({ x, items }));
}
