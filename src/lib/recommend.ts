import { currentRating } from './rating';
import { PUZZLE_MODES, VISION_DRILLS, type Attempt, type GameLog, type PuzzleMode, type RetentionAttempt, type VisionAttempt, type VisionDrill } from './types';

export const PIECE_BANDS: [number, number][] = [[3, 6], [7, 10], [11, 14], [15, 18], [19, 22], [23, 26], [27, 32]];
export const REVEAL_LADDER = [3, 5, 8, 10, 15, 20, 0]; // 0 = never looked

export function bandOf(pieces: number) { return PIECE_BANDS.findIndex(([a, b]) => pieces >= a && pieces <= b); }
export function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function revealLabel(n: number) { return n === 0 ? 'no peeking' : `peek every ${n} moves`; }

export interface RetentionPlan { min: number; max: number; seconds: number; reason: string }

/** Climb piece-count bands once the last 3 sessions in a band average 85%+, then shorten view time. */
export function retentionPlan(attempts: Attempt[], fallbackSeconds: number): RetentionPlan {
  const ret = attempts.filter((a): a is RetentionAttempt => a.kind === 'retention').sort((a, b) => a.ts - b.ts);
  if (!ret.length) return { min: 7, max: 10, seconds: fallbackSeconds, reason: 'Start with sparse positions to calibrate.' };
  const byBand = PIECE_BANDS.map((_, i) => ret.filter(a => bandOf(a.pieces) === i).slice(-3));
  const acc = (xs: RetentionAttempt[]) => xs.reduce((s, a) => s + a.correct, 0) / Math.max(1, xs.reduce((s, a) => s + a.total, 0));
  let best = -1;
  byBand.forEach((xs, i) => { if (xs.length >= 3 && acc(xs) >= 0.85) best = i; });
  const last = ret[ret.length - 1];
  const lastSecs = last.viewSeconds;
  if (best === PIECE_BANDS.length - 1) {
    const secs = Math.max(3, lastSecs - 2);
    return { min: 23, max: 32, seconds: secs, reason: `Full boards mastered: cut view time to ${secs}s.` };
  }
  const next = best + 1;
  const xs = byBand[next];
  const [min, max] = PIECE_BANDS[next];
  const reason = best >= 0
    ? `${PIECE_BANDS[best][0]}-${PIECE_BANDS[best][1]} pieces cleared at 85%+. Next band up.`
    : xs.length ? `Build to 85% over 3 sessions (now ${Math.round(acc(xs) * 100)}%).` : 'Calibrating.';
  return { min, max, seconds: Math.max(lastSecs, 5), reason };
}

export interface PuzzlePlan { mode: PuzzleMode; reason: string }

/** Ladder: Look → Flash → List. Move on after 25 attempts once the harder mode's rating keeps up. */
export function puzzlePlan(attempts: Attempt[]): PuzzlePlan {
  const n = (m: PuzzleMode) => attempts.filter(a => a.kind === 'puzzle' && a.mode === m).length;
  const r = (m: PuzzleMode) => currentRating(attempts, m);
  if (n('study') < 25) return { mode: 'study', reason: `Calibrating your blind-solving rating (${n('study')}/25).` };
  if (n('flash') < 25) return { mode: 'flash', reason: `Next step up: short look only (${n('flash')}/25).` };
  if (r('flash') < r('study') - 300) return { mode: 'flash', reason: `Close the gap to your Look rating (${r('flash')} vs ${r('study')}).` };
  if (n('list') < 25) return { mode: 'list', reason: `Hardest mode: no board at all (${n('list')}/25).` };
  // All calibrated: train the weakest relative to Look.
  const weakest = (['flash', 'list'] as PuzzleMode[]).sort((a, b) => r(a) - r(b))[0];
  return { mode: weakest, reason: `${PUZZLE_MODES.find(m => m.id === weakest)!.name} is your weakest mode.` };
}

export interface GamePlan { botRating: number; revealEvery: number; reason: string }

export function gamePlan(games: GameLog[]): GamePlan {
  const gs = [...games].sort((a, b) => a.ts - b.ts);
  if (!gs.length) return { botRating: 1400, revealEvery: 5, reason: 'First game: a comfortable bot, peeking every 5 moves.' };
  const last = gs[gs.length - 1];
  const sameSetup = gs.filter(g => g.revealEvery === last.revealEvery).slice(-3);
  const wins = sameSetup.filter(g => g.result === 'win').length;
  const idx = REVEAL_LADDER.indexOf(last.revealEvery);
  if (sameSetup.length >= 2 && wins >= 2 && idx >= 0 && idx < REVEAL_LADDER.length - 1) {
    const nextReveal = REVEAL_LADDER[idx + 1];
    return { botRating: last.botRating, revealEvery: nextReveal, reason: `Won ${wins} of your last ${sameSetup.length} at this setup: peek less often.` };
  }
  const step = last.result === 'win' ? 100 : last.result === 'loss' ? -100 : 0;
  const botRating = Math.max(400, Math.round((last.botRating + step) / 50) * 50);
  const reason = last.result === 'win' ? 'Won last time: stronger bot.' : last.result === 'loss' ? 'Lost last time: ease off a little.' : 'Drew last time: same bot again.';
  return { botRating, revealEvery: last.revealEvery, reason };
}

export const DAILY = { retention: 3, puzzles: 10, vision: 1 };

export function visionSessions(attempts: Attempt[], drill?: VisionDrill): VisionAttempt[] {
  return attempts.filter((a): a is VisionAttempt => a.kind === 'vision' && (!drill || a.drill === drill)).sort((a, b) => a.ts - b.ts);
}
export const visionAcc = (xs: VisionAttempt[]) => xs.reduce((s, a) => s + a.correct, 0) / Math.max(1, xs.reduce((s, a) => s + a.total, 0));

export interface VisionPlan { drill: VisionDrill; reason: string }

/** Try every drill once, then work on whichever is under 90% over its last 2 sessions, else the stalest. */
export function visionPlan(attempts: Attempt[]): VisionPlan {
  const by = VISION_DRILLS.map(d => ({ d, xs: visionSessions(attempts, d.id) }));
  const untried = by.find(x => !x.xs.length);
  if (untried) return { drill: untried.d.id, reason: 'Not tried yet.' };
  const weak = by.map(x => ({ ...x, acc: visionAcc(x.xs.slice(-2)) })).filter(x => x.acc < 0.9).sort((a, b) => a.acc - b.acc)[0];
  if (weak) return { drill: weak.d.id, reason: `${weak.d.name} is at ${Math.round(weak.acc * 100)}% over your last 2 sessions.` };
  const stale = [...by].sort((a, b) => a.xs[a.xs.length - 1].ts - b.xs[b.xs.length - 1].ts)[0];
  return { drill: stale.d.id, reason: `All drills at 90%+. ${stale.d.name} is the one you practised longest ago.` };
}
