import { useRef, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import { Board, type Mark } from '../components/Board';
import { Countdown, PieceList, Segmented, Stepper, TurnLine } from '../components/Common';
import { MoveInput } from '../components/MoveInput';
import { newId, useData } from '../lib/data';
import { nextPuzzle, type Puzzle } from '../lib/puzzles';
import { currentRating } from '../lib/rating';
import { LineChart } from '../components/LineChart';
import { puzzleRatingHistory } from '../lib/rating';
import { byDay } from '../lib/stats';
import { PUZZLE_MODES, type PuzzleAttempt, type PuzzleMode } from '../lib/types';

type Phase = 'setup' | 'view' | 'solve' | 'result';

/** "12... Qxd4 13. Nf3+ Kh8" from a FEN and SAN list. */
export function numbered(fen: string, sans: string[]): string {
  let [, turn, , , , full] = fen.split(' ');
  let n = Number(full);
  const parts: string[] = [];
  sans.forEach((s, i) => {
    if (turn === 'w') parts.push(`${n}. ${s}`);
    else parts.push(i === 0 ? `${n}... ${s}` : s);
    if (turn === 'b') n++;
    turn = turn === 'w' ? 'b' : 'w';
  });
  return parts.join(' ');
}

/** Remembers the chosen mode while the app is open. */
let lastMode: PuzzleMode = 'study';

export function Puzzles() {
  const { settings, updateSettings, attempts, addAttempt } = useData();
  const [mode, setModeState] = useState<PuzzleMode>(lastMode);
  const setMode = (m: PuzzleMode) => { lastMode = m; setModeState(m); };
  const [phase, setPhase] = useState<Phase>('setup');
  const [p, setP] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState('');
  const [step, setStep] = useState(0);
  const [played, setPlayed] = useState<string[]>([]);
  const [reply, setReply] = useState('');
  const [result, setResult] = useState<{ ok: boolean; wrong?: string; before: number } | null>(null);
  const [error, setError] = useState('');
  const t0 = useRef(0);
  const viewSecs = useRef<number | undefined>(undefined);


  const rating = currentRating(attempts, mode);
  const orientation = (p?.fen.split(' ')[1] ?? 'w') as 'w' | 'b';

  async function start() {
    setError('');
    try {
      const seen = new Set(attempts.filter(a => a.kind === 'puzzle').map(a => (a as PuzzleAttempt).puzzleId));
      const pz = await nextPuzzle(rating, seen);
      setP(pz); setFen(pz.fen); setStep(0); setPlayed([]); setReply(''); setResult(null);
      t0.current = Date.now();
      viewSecs.current = undefined;
      setPhase(mode === 'list' ? 'solve' : 'view');
    } catch (e) { setError(String(e)); }
  }

  function hide() {
    viewSecs.current = Math.round((Date.now() - t0.current) / 100) / 10;
    setPhase('solve');
  }

  function finish(ok: boolean, wrong?: string) {
    const before = currentRating(attempts, mode);
    const a: PuzzleAttempt = {
      id: newId(), ts: Date.now(), kind: 'puzzle', mode, puzzleId: p!.id, puzzleRating: p!.rating,
      success: ok, viewSeconds: viewSecs.current, durationMs: Date.now() - t0.current,
    };
    addAttempt(a);
    setResult({ ok, wrong, before });
    setPhase('result');
  }

  function onMove(m: Move) {
    if (!p) return;
    const expected = p.solution[step];
    const uci = m.from + m.to + (m.promotion ?? '');
    const c = new Chess(fen);
    c.move(m.san);
    const ok = uci === expected || c.isCheckmate();
    if (!ok) { finish(false, m.san); return; }
    const sans = [...played, m.san];
    if (step + 1 >= p.solution.length || c.isCheckmate()) { setPlayed(sans); setFen(c.fen()); finish(true); return; }
    const r = p.solution[step + 1];
    const rm = c.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] });
    setPlayed([...sans, rm.san]);
    setReply(rm.san);
    setFen(c.fen());
    setStep(step + 2);
  }

  if (phase === 'setup' || !p) {
    return (
      <div className="screen">
        <h1>Puzzles</h1>
        <p className="lead">Real Lichess puzzles, solved in your head. Enter the whole line: the opponent’s replies are read out as text.</p>
        <div className="mode-cards">
          {PUZZLE_MODES.map((m, i) => {
            const n = attempts.filter(a => a.kind === 'puzzle' && a.mode === m.id).length;
            return (
              <button key={m.id} className={`mode-card ${mode === m.id ? 'on' : ''}`} onClick={() => setMode(m.id)}>
                <div className="mc-top"><span className="mc-level">Level {i + 1}</span></div>
                <div className="mc-name">{m.name}</div>
                <div className="mc-desc">{m.desc}</div>
                <div className="mc-rating"><b>{currentRating(attempts, m.id)}</b> <span className="muted">{n ? `${n} solved or tried` : 'not started'}</span></div>
              </button>
            );
          })}
        </div>
        <PuzzleHistory mode={mode} />
        {mode === 'flash' && (
          <div className="field row"><label>Board shown for</label>
            <Stepper value={settings.flashSeconds} min={1} max={30} onChange={v => updateSettings({ flashSeconds: v })} suffix="s" /></div>
        )}
        <div className="field row">
          <label>Enter moves by</label>
          <Segmented value={settings.input} onChange={v => updateSettings({ input: v })}
            options={[{ value: 'tap', label: 'Tapping' }, { value: 'type', label: 'Typing' }]} />
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn primary block big" onClick={start}>Start · {rating}</button>
      </div>
    );
  }

  const head = (
    <div className="drill-head">
      <button className="btn ghost small" onClick={() => setPhase('setup')}>✕</button>
      <span>{PUZZLE_MODES.find(m => m.id === mode)!.short} · {rating}</span>
      <span className="muted">Puzzle {p.rating}</span>
    </div>
  );

  if (phase === 'view') {
    return (
      <div className="screen drill">
        {head}
        <TurnLine fen={p.fen} lastSan={p.lastSan} />
        <Board fen={p.fen} orientation={orientation} marks={{ [p.lastMove[0]]: 'last', [p.lastMove[1]]: 'last' }} />
        {mode === 'flash' && <Countdown seconds={settings.flashSeconds} onDone={hide} />}
        <button className="btn primary block" onClick={hide}>Hide the board and solve</button>
      </div>
    );
  }

  if (phase === 'solve') {
    return (
      <div className="screen drill">
        {head}
        <TurnLine fen={p.fen} lastSan={p.lastSan} />
        {mode === 'list' && <PieceList fen={p.fen} />}
        <div className="line-box">
          <span className="muted">Line: </span>
          {played.length ? numbered(p.fen, played) : <span className="muted">find the best move</span>}
          {reply && <div className="reply">Opponent replied <b>{reply}</b>. Your move.</div>}
        </div>
        <MoveInput fen={fen} orientation={orientation} onMove={onMove} />
        <button className="btn ghost block" onClick={() => finish(false)}>Give up and show me</button>
      </div>
    );
  }

  return <PuzzleResult p={p} played={played} result={result!} after={rating} mode={mode} onNext={start} onSetup={() => setPhase('setup')} />;
}

function PuzzleResult({ p, played, result, after, onNext, onSetup }: {
  p: Puzzle; played: string[]; result: { ok: boolean; wrong?: string; before: number }; after: number; mode: PuzzleMode;
  onNext: () => void; onSetup: () => void;
}) {
  // Replay positions: puzzle position, then after each solution move.
  const positions: { fen: string; move?: [Square, Square] }[] = [{ fen: p.fen, move: p.lastMove }];
  const sans: string[] = [];
  const c = new Chess(p.fen);
  for (const u of p.solution) {
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    sans.push(m.san);
    positions.push({ fen: c.fen(), move: [m.from, m.to] });
  }
  const failIdx = result.ok ? positions.length - 1 : played.length;
  const [i, setI] = useState(result.ok ? positions.length - 1 : failIdx);
  const cur = positions[i];
  const marks: Partial<Record<Square, Mark>> = cur.move ? { [cur.move[0]]: 'last', [cur.move[1]]: 'last' } : {};
  if (!result.ok && i === failIdx && positions[i + 1]?.move) {
    const [f, t] = positions[i + 1].move!;
    marks[f] = 'hint'; marks[t] = 'hint';
  }
  const delta = after - result.before;
  const orientation = p.fen.split(' ')[1] as 'w' | 'b';

  return (
    <div className="screen drill">
      <div className={`banner ${result.ok ? 'ok' : 'bad'}`}>
        <div className="banner-title">{result.ok ? 'Solved' : result.wrong ? `${result.wrong} is not it` : 'Solution'}</div>
        <div className="banner-sub">Rating {after} <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '+' : ''}{delta}</span></div>
      </div>
      <Board fen={cur.fen} orientation={orientation} marks={marks} />
      <div className="replay">
        <button className="btn" onClick={() => setI(0)} disabled={i === 0}>⏮</button>
        <button className="btn" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>◀</button>
        <span className="muted small">{i}/{positions.length - 1}</span>
        <button className="btn" onClick={() => setI(Math.min(positions.length - 1, i + 1))} disabled={i === positions.length - 1}>▶</button>
        <button className="btn" onClick={() => setI(positions.length - 1)} disabled={i === positions.length - 1}>⏭</button>
      </div>
      <div className="line-box">
        <span className="muted">Solution: </span>{numbered(p.fen, sans)}
        <div className="muted small">Puzzle {p.rating} · {p.pieces} pieces{p.themes.length ? ' · ' + p.themes.slice(0, 4).join(', ') : ''} · <a href={`https://lichess.org/training/${p.id}`} target="_blank" rel="noreferrer">Lichess</a></div>
      </div>
      <div className="btn-row">
        <button className="btn" onClick={onSetup}>Modes</button>
        <button className="btn primary" onClick={onNext}>Next puzzle</button>
      </div>
    </div>
  );
}

/** One point per day: your rating at the end of the day, and how many you solved that day. */
function PuzzleHistory({ mode }: { mode: PuzzleMode }) {
  const { attempts } = useData();
  const xs = attempts.filter((a): a is PuzzleAttempt => a.kind === 'puzzle' && a.mode === mode).sort((a, b) => a.ts - b.ts);
  const h = puzzleRatingHistory(attempts, mode);
  const days = byDay(xs.map((a, i) => ({ a, rating: h[i].rating })), p => p.a.ts);
  return (
    <section className="card">
      <div className="section-head"><h2>{PUZZLE_MODES.find(m => m.id === mode)!.short}: history</h2><span className="muted small">{xs.length} puzzle{xs.length === 1 ? '' : 's'}</span></div>
      <LineChart height={170} dots={days.length < 25} series={[
        { name: 'Your rating', color: 'var(--series-1)', points: days.map(d => ({ x: d.x, y: d.items[d.items.length - 1].rating,
          note: `${d.items.filter(p => p.a.success).length}/${d.items.length} solved` })) },
        { name: 'Solved that day', color: 'var(--series-2)', relative: true, format: v => `${v}%`,
          points: days.map(d => ({ x: d.x, y: Math.round(d.items.filter(p => p.a.success).length / d.items.length * 100) })) },
      ]} />
    </section>
  );
}
