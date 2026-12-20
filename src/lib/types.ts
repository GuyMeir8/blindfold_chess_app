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

/** Board-vision drills. */
export type VisionDrill = 'find' | 'bishop' | 'knight';

export const VISION_DRILLS: { id: VisionDrill; name: string; desc: string }[] = [
  { id: 'find', name: 'Find the square', desc: 'A square is named; tap it on a board with no coordinates.' },
  { id: 'bishop', name: 'Bishop route', desc: 'No board: a bishop needs two moves to reach a square. Name the square in between.' },
  { id: 'knight', name: 'Knight route', desc: 'No board: name the squares of a shortest knight route.' },
];

export interface VisionAttempt {
  id: string;
  ts: number;
  kind: 'vision';
  drill: VisionDrill;
  correct: number;
  total: number;
  /** Time limit of a timed session (untimed practice is not saved). */
  seconds?: number;
  /** Knight route length setting, for knight sessions (a maximum when upTo). */
  moves?: number;
  upTo?: boolean;
  rounds: number;
  durationMs: number;
}

export type Attempt = PuzzleAttempt | RetentionAttempt | VisionAttempt;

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
  /** Board side for vision drills. */
  visionSide: 'w' | 'b' | 'random';
  visionCoords: boolean;
  knightMoves: number;
  /** Knight routes of 2 up to knightMoves moves, instead of exactly knightMoves. */
  knightUpTo: boolean;
  /** Vision drills: answer as many as possible in a time limit, or practise untimed. */
  visionTimed: boolean;
  visionSeconds: Record<VisionDrill, number>;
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
  visionSide: 'w',
  visionCoords: false,
  knightMoves: 2,
  knightUpTo: false,
  visionTimed: true,
  visionSeconds: { find: 60, bishop: 90, knight: 120 },
};
