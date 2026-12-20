import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Board, PieceIcon, type Mark } from '../components/Board';
import { Countdown, Segmented, Stepper } from '../components/Common';
import { newId, useData } from '../lib/data';
import { nextRetentionPosition, warmPositions, type Position } from '../lib/positions';
import { LineChart } from '../components/LineChart';
import { PIECE_BANDS, byDay } from '../lib/stats';
import { fenToPlacement, type Placement } from '../lib/chess';
import type { RetentionAttempt } from '../lib/types';

/** The position set has at least ~18 positions at every count in this range. */
const MIN_PIECES = 4;
const MAX_PIECES = 32;

type Phase = 'setup' | 'view' | 'rebuild' | 'done';
type Tool = string | 'erase';

const WHITE = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP'];
const BLACK = ['bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

const count = (p: Placement) => Object.keys(p).length;
const NAMES: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
/** "white knight on f3", or "white knight" without a square. */
const fmt = (code: string, sq = '') => `${code[0] === 'w' ? 'white' : 'black'} ${NAMES[code[1]]}${sq ? ' on ' + sq : ''}`;

interface Score {
  correct: Square[];
  /** Real pieces you didn't put back (or put back as the wrong piece). */
  missing: Square[];
  /** Pieces you placed on squares that were empty. */
  extra: Square[];
  /** Squares where you placed the wrong piece. */
  wrong: Square[];
  total: number;
}

function score(actual: Placement, mine: Placement): Score {
  const sqs = new Set([...Object.keys(actual), ...Object.keys(mine)] as Square[]);
  const s: Score = { correct: [], missing: [], extra: [], wrong: [], total: 0 };
  for (const sq of sqs) {
    const a = actual[sq], m = mine[sq];
    if (a && m === a) s.correct.push(sq);
    else if (a) { s.missing.push(sq); if (m) s.wrong.push(sq); }
    else if (m) s.extra.push(sq);
  }
  // Every real piece counts, and so does every piece you invented.
  s.total = count(actual) + s.extra.length;
  return s;
}

export function Retention() {
  const { settings, updateSettings, attempts, addAttempt } = useData();
  const [phase, setPhase] = useState<Phase>('setup');
  const [pos, setPos] = useState<Position | null>(null);
  const [mine, setMine] = useState<Placement>({});
  const [history, setHistory] = useState<Placement[]>([]);
  const [tool, setTool] = useState<Tool>('wP');
  const [file, setFile] = useState<string | null>(null);
  const [result, setResult] = useState<Score | null>(null);
  const [showMine, setShowMine] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(0);
  const viewed = useRef(0);

  const { retentionMin: min, retentionMax: max, retentionSeconds: secs } = settings;
  // Fetch the packs for this range now, so a drill started offline still has positions.
  useEffect(() => { warmPositions(min, max).catch(() => {}); }, [min, max]);
  const orientation = (pos?.fen.split(' ')[1] ?? 'w') as 'w' | 'b';

  async function start() {
    setError('');
    try {
      const used = attempts.filter(a => a.kind === 'retention').sort((a, b) => a.ts - b.ts).map(a => (a as RetentionAttempt).puzzleId);
      const p = await nextRetentionPosition(min, max, used);
      setPos(p); setMine({}); setHistory([]); setResult(null); setShowMine(false); setFile(null);
      started.current = Date.now();
      setPhase('view');
    } catch (e) { setError(String(e)); }
  }

  function hide() {
    viewed.current = Math.round((Date.now() - started.current) / 100) / 10;
    setPhase('rebuild');
  }

  function place(sq: Square) {
    const next = { ...mine };
    if (tool === 'erase' || next[sq] === tool) delete next[sq];
    else next[sq] = tool;
    setHistory(h => [...h, mine]);
    setMine(next);
  }

  function undo() {
    if (!history.length) return;
    setMine(history[history.length - 1]);
    setHistory(h => h.slice(0, -1));
  }

  function check() {
    const s = score(fenToPlacement(pos!.fen), mine);
    const att: RetentionAttempt = {
      id: newId(), ts: Date.now(), kind: 'retention', puzzleId: pos!.id, pieces: pos!.pieces,
      viewSeconds: Math.min(secs, viewed.current), correct: s.correct.length, total: s.total,
      durationMs: Date.now() - started.current,
    };
    addAttempt(att);
    setResult(s);
    setPhase('done');
  }

  if (phase === 'setup' || !pos) {
    return (
      <div className="screen">
        <h1>Retention</h1>
        <p className="lead">A real position appears for a few seconds. Then it’s gone, and you rebuild it on an empty board.</p>
        <RetentionHistory prefer={min} />
        <div className="field">
          <label>Pieces on the board (kings included)</label>
          <div className="band-chips">
            {PIECE_BANDS.map(([a, b]) => (
              <button key={a} className={`chip ${a === min && b === max ? 'on' : ''}`}
                onClick={() => updateSettings({ retentionMin: Math.max(MIN_PIECES, a), retentionMax: b })}>{a}–{b}</button>
            ))}
          </div>
          <div className="muted small">Fewer pieces is easier. Tap a band, or set an exact range below.</div>
        </div>
        <div className="field row">
          <label>Fewest</label>
          <Stepper value={min} min={MIN_PIECES} max={MAX_PIECES}
            onChange={v => updateSettings(v > max ? { retentionMin: v, retentionMax: v } : { retentionMin: v })} />
        </div>
        <div className="field row">
          <label>Most</label>
          <Stepper value={max} min={MIN_PIECES} max={MAX_PIECES}
            onChange={v => updateSettings(v < min ? { retentionMin: v, retentionMax: v } : { retentionMax: v })} />
        </div>
        <div className="muted small">{min === max ? `Exactly ${min} pieces every time.` : `Between ${min} and ${max} pieces.`}</div>
        <div className="field row">
          <label>Look time</label>
          <Stepper value={secs} min={2} max={60} onChange={v => updateSettings({ retentionSeconds: v })} suffix="s" />
        </div>
        <div className="field row">
          <label>Place pieces by</label>
          <Segmented value={settings.input} onChange={v => updateSettings({ input: v })}
            options={[{ value: 'tap', label: 'Tapping' }, { value: 'type', label: 'Typing' }]} />
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn primary block big" onClick={start}>Start</button>
      </div>
    );
  }

  if (phase === 'view') {
    return (
      <div className="screen drill">
        <div className="drill-head"><button className="btn ghost small" onClick={() => setPhase('setup')}>✕</button><span>Memorize</span><span className="muted">{pos.pieces} pieces</span></div>
        <Board fen={pos.fen} orientation={orientation} />
        <Countdown seconds={secs} onDone={hide} />
        <button className="btn primary block" onClick={hide}>I’ve got it, hide</button>
      </div>
    );
  }

  if (phase === 'rebuild') {
    const typing = settings.input === 'type';
    return (
      <div className="screen drill">
        <div className="drill-head">
          <button className="btn ghost small" onClick={() => setPhase('setup')}>✕</button>
          <span>Rebuild the position</span>
          <span className="muted">{count(mine)} / {pos.pieces}</span>
        </div>
        <Board fen={null} placement={mine} orientation={orientation} onTap={typing ? undefined : place} />
        <div className="palette">
          {[WHITE, BLACK].map((row, i) => (
            <div key={i} className="palette-row">
              {row.map(c => (
                <button key={c} className={`pal ${tool === c ? 'on' : ''}`} onClick={() => setTool(c)} aria-label={c}>
                  <PieceIcon code={c} size={36} />
                </button>
              ))}
              {i === 0
                ? <button className={`pal erase ${tool === 'erase' ? 'on' : ''}`} onClick={() => setTool('erase')} aria-label="Eraser">⌫</button>
                : <button className="pal" onClick={undo} disabled={!history.length} aria-label="Undo">↶</button>}
            </div>
          ))}
        </div>
        {typing ? (
          <div className="keypad">
            <div className="krow">{'abcdefgh'.split('').map(f =>
              <button key={f} className={`key ${file === f ? 'on' : ''}`} onClick={() => setFile(f)}>{f}</button>)}</div>
            <div className="krow">{'12345678'.split('').map(r =>
              <button key={r} className="key" disabled={!file} onClick={() => { place(`${file}${r}` as Square); setFile(null); }}>{r}</button>)}</div>
          </div>
        ) : (
          <div className="hint-line">{tool === 'erase' ? 'Tap a square to clear it' : 'Tap squares to place the selected piece; tap again to remove'}</div>
        )}
        <button className="btn primary block big" onClick={check} disabled={!count(mine)}>Check</button>
      </div>
    );
  }

  // done
  const s = result!;
  const actual = fenToPlacement(pos.fen);
  const marks: Partial<Record<Square, Mark>> = {};
  for (const sq of s.correct) marks[sq] = 'good';
  if (showMine) { for (const sq of [...s.wrong, ...s.extra]) marks[sq] = 'bad'; }
  else { for (const sq of s.missing) marks[sq] = 'bad'; for (const sq of s.extra) marks[sq] = 'hint'; }
  const pct = s.total ? s.correct.length / s.total : 0;
  const missed = s.missing.filter(sq => !mine[sq]);
  return (
    <div className="screen drill">
      <div className="result-head">
        <div className={`big-score ${pct >= 0.85 ? 'ok' : pct >= 0.5 ? 'mid' : 'bad'}`}>{s.correct.length}/{count(actual)}</div>
        <div className="muted">pieces right{s.extra.length ? ` · ${s.extra.length} extra` : ''} · {Math.round(pct * 100)}% · {Math.min(secs, viewed.current)}s look</div>
      </div>
      <Segmented value={showMine ? 1 : 0} onChange={v => setShowMine(v === 1)}
        options={[{ value: 0, label: 'Real position' }, { value: 1, label: 'Your board' }]} />
      <Board fen={null} placement={showMine ? mine : actual} orientation={orientation} marks={marks} />
      {(missed.length > 0 || s.wrong.length > 0 || s.extra.length > 0) ? (
        <ul className="review">
          {missed.length > 0 && <li className="bad"><span>✗</span><div>Missed<div className="muted small">{missed.map(sq => fmt(actual[sq]!, sq)).join(', ')}</div></div></li>}
          {s.wrong.length > 0 && <li className="bad"><span>✗</span><div>Wrong piece<div className="muted small">{s.wrong.map(sq => `${sq}: ${fmt(actual[sq]!)}, not ${fmt(mine[sq]!)}`).join('; ')}</div></div></li>}
          {s.extra.length > 0 && <li className="bad"><span>✗</span><div>Not there<div className="muted small">{s.extra.map(sq => fmt(mine[sq]!, sq)).join(', ')}</div></div></li>}
        </ul>
      ) : <div className="feedback ok"><div className="fb-title">Perfect recall</div></div>}
      <div className="btn-row">
        <button className="btn" onClick={() => setPhase('setup')}>Settings</button>
        <button className="btn primary" onClick={start}>Next position</button>
      </div>
    </div>
  );
}

/** One chart per piece count: daily accuracy at that count. */
function RetentionHistory({ prefer }: { prefer: number }) {
  const { attempts } = useData();
  const xs = attempts.filter((a): a is RetentionAttempt => a.kind === 'retention').sort((a, b) => a.ts - b.ts);
  const counts = [...new Set(xs.map(a => a.pieces))].sort((a, b) => a - b);
  const fallback = counts.includes(prefer) ? prefer : xs.length ? xs[xs.length - 1].pieces : prefer;
  const [picked, setPicked] = useState<number | null>(null);
  const n = picked !== null && counts.includes(picked) ? picked : fallback;
  const i = counts.indexOf(n);
  const days = byDay(xs.filter(a => a.pieces === n), a => a.ts);
  return (
    <section className="card">
      <div className="section-head">
        <h2>History</h2>
        {counts.length > 0 && (
          <div className="pager">
            <button className="btn ghost small" disabled={i <= 0} onClick={() => setPicked(counts[i - 1])} aria-label="Fewer pieces">‹</button>
            <span>{n} pieces</span>
            <button className="btn ghost small" disabled={i >= counts.length - 1} onClick={() => setPicked(counts[i + 1])} aria-label="More pieces">›</button>
          </div>
        )}
      </div>
      <LineChart height={170} dots={days.length < 25} yMin={0} yMax={100} yFormat={v => `${Math.round(v)}%`} series={[
        { name: 'Accuracy', color: 'var(--series-1)', points: days.map(d => {
          const c = d.items.reduce((s, a) => s + a.correct, 0), t = d.items.reduce((s, a) => s + a.total, 0);
          return { x: d.x, y: Math.round(c / Math.max(1, t) * 100), note: `${d.items.length} drill${d.items.length > 1 ? 's' : ''} · ${c}/${t} pieces` };
        }) },
      ]} />
      {counts.length > 1 && <div className="muted small">You have drills at {counts.join(', ')} pieces.</div>}
    </section>
  );
}
