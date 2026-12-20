export type InputMethod = 'tap' | 'type';

/** Puzzle modes, easiest to hardest. Each keeps its own rating. */
export type PuzzleMode = 'study' | 'flash' | 'list';

export const PUZZLE_MODES: { id: PuzzleMode; name: string; short: string; desc: string }[] = [
  { id: 'study', name: 'Look, then solve blind', short: 'Look', desc: 'Study the board as long as you like, hide it, then solve the whole line in your head.' },
  { id: 'flash', name: 'Flash', short: 'Flash', desc: 'The board shows for a few seconds only, then you solve blind.' },
  { id: 'list', name: 'Piece list', short: 'List', desc: 'No board at all: just a list of where the pieces stand.' },
];

export interface PuzzleAttempt {
  id: string;
  ts: number;
  kind: 'puzzle';
  mode: PuzzleMode;
  puzzleId: string;
  puzzleRating: number;
  success: boolean;
  /** Seconds the board was visible (study/flash). */
  viewSeconds?: number;
  durationMs: number;
}

export interface RetentionAttempt {
  id: string;
  ts: number;
  kind: 'retention';
  puzzleId: string;
  pieces: number;
  viewSeconds: number;
  correct: number;
  total: number;
  durationMs: number;
}

export type Attempt = PuzzleAttempt | RetentionAttempt;

export type GameResult = 'win' | 'draw' | 'loss';

export interface GameLog {
  id: string;
  ts: number;
  /** yyyy-mm-dd */
  date: string;
  bot: string;
  botRating: number;
  color: 'w' | 'b';
  /** Moves between board reveals; 0 = never looked. */
  revealEvery: number;
  reveals: number;
  result: GameResult;
  moves: number;
  notes: string;
}

export interface Settings {
  input: InputMethod;
  flashSeconds: number;
  retentionSeconds: number;
  retentionMin: number;
  retentionMax: number;
  questionsPerDrill: number;
  showCoords: boolean;
  boardTheme: 'blue' | 'brown' | 'green';
}

export const DEFAULT_SETTINGS: Settings = {
  input: 'tap',
  flashSeconds: 8,
  retentionSeconds: 10,
  retentionMin: 7,
  retentionMax: 14,
  questionsPerDrill: 6,
  showCoords: true,
  boardTheme: 'blue',
};
