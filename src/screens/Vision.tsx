import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Board, type Mark } from '../components/Board';
import { Countdown, Segmented, Stepper } from '../components/Common';
import { LineChart } from '../components/LineChart';
import { newId, useData } from '../lib/data';
import { byDay, visionAcc, visionSessions } from '../lib/stats';
import { VISION_DRILLS, type VisionAttempt, type VisionDrill } from '../lib/types';
import { KNIGHT_MOVES, isKnightMove, knightDistances, makeRound, type Round } from '../lib/vision';

type Phase = 'menu' | 'run' | 'done';

interface Answer { ok: boolean; note?: string; text: string; marks?: Partial<Record<Square, Mark>> }

/** Remembers the chosen drill while the app is open. */
let lastDrill: VisionDrill = 'find';

const fmtTime = (s: number) => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`;

export function Vision() {
  const { settings, updateSettings, addAttempt } = useData();
  const [drill, setDrillState] = useState<VisionDrill>(lastDrill);
  const setDrill = (d: VisionDrill) => { lastDrill = d; setDrillState(d); };
  const [phase, setPhase] = useState<Phase>('menu');
  const [round, setRound] = useState<Round | null>(null);
  const [results, setResults] = useState<Answer[]>([]);
  const [answered, setAnswered] = useState<Answer | null>(null);
  const [entered, setEntered] = useState<Square[]>([]);
  const [file, setFileState] = useState<string | null>(null);
  // Mirrors `file` so fast typing never reads a stale value.
  const fileRef = useRef<string | null>(null);
  const setFile = (f: string | null) => { fileRef.current = f; setFileState(f); };
  const [side, setSide] = useState<'w' | 'b'>('w');
  /** Fixed when the session starts: 0 = untimed practice. */
  const [limit, setLimit] = useState(0);
  const started = useRef(0);
  const ended = useRef(0);
  const recent = useRef<Square[]>([]);
  const resultsRef = useRef<Answer[]>([]);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const seconds = settings.visionSeconds[drill];

  function newRound() {
    const r = makeRound(drill, new Set(recent.current), settings.knightMoves, settings.knightUpTo);
    recent.current = [...recent.current, r.type === 'find' ? r.target : r.a].slice(-12);
    setRound(r);
  }

  function start() {
    window.clearTimeout(timer.current);
    recent.current = [];
    resultsRef.current = [];
    setResults([]); setAnswered(null); setEntered([]); setFile(null);
    setSide(settings.visionSide === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.visionSide);
    setLimit(settings.visionTimed ? seconds : 0);
    started.current = Date.now();
    newRound();
    setPhase('run');
  }

  function finish() {
    window.clearTimeout(timer.current);
    ended.current = Date.now();
    const all = resultsRef.current;
    if (limit && all.length) {
      const att: VisionAttempt = {
        id: newId(), ts: ended.current, kind: 'vision', drill,
        correct: all.filter(a => a.ok).length, total: all.length, rounds: all.length,
        durationMs: limit * 1000, seconds: limit,
        ...(drill === 'knight' ? { moves: settings.knightMoves, upTo: settings.knightUpTo } : {}),
      };
      addAttempt(att);
    }
    setPhase('done');
  }

  function next() {
    window.clearTimeout(timer.current);
    setAnswered(null); setEntered([]); setFile(null);
    newRound();
  }

  /** Record a round, moving on by itself after autoMs if given (otherwise Next is shown). */
  function answer(a: Answer, autoMs?: number) {
    resultsRef.current = [...resultsRef.current, a];
    setResults(resultsRef.current);
    setAnswered(a);
    if (autoMs !== undefined) timer.current = window.setTimeout(next, autoMs);
  }

  const r = round;
  // Timed: a wrong answer shows the solution briefly while the clock runs on. Practice: Next when ready.
  const wrongMs = limit ? 1800 : undefined;

  // On a computer, type squares (e.g. "d4") instead of using the keypad.
  useEffect(() => {
    if (phase !== 'run' || !r || r.type === 'find') return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (/^[a-h]$/.test(k)) setFile(k);
      else if (/^[1-8]$/.test(k) && fileRef.current) enter(`${fileRef.current}${k}` as Square);
      else if (k === 'backspace' || k === 'escape') setFile(null);
      else if (k === 'enter' && answered && !answered.ok && !limit) next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function tapFind(sq: Square) {
    if (answered || r?.type !== 'find') return;
    const ok = sq === r.target;
    answer({
      ok, note: ok ? undefined : `${r.target}: tapped ${sq}`, text: ok ? '' : `That was ${sq}`,
      marks: ok ? { [sq]: 'good' } : { [sq]: 'bad', [r.target]: 'good' },
    }, ok ? 250 : 1200);
  }

  /** A square typed for a route drill: checked as soon as it's entered. */
  function enter(sq: Square) {
    if (answered || !r || r.type === 'find') return;
    setFile(null);
    if (r.type === 'bishop') {
      const ok = r.answers.includes(sq);
      const right = r.answers.join(' or ');
      answer({ ok, text: ok ? `${r.a} → ${sq} → ${r.c}` : `${sq} doesn’t work. ${r.a} → ${right} → ${r.c}`,
        note: ok ? undefined : `${r.a} to ${r.c}: ${right}, not ${sq}` }, ok ? 450 : wrongMs);
      return;
    }
    const path = [r.a, ...entered, sq];
    const left = r.moves - (path.length - 1);
    const ok = isKnightMove(path[path.length - 2], sq) && knightDistances(r.c).get(sq) === left;
    if (!ok) {
      const why = !isKnightMove(path[path.length - 2], sq) ? `${sq} isn’t a knight move from ${path[path.length - 2]}` : `${r.c} can’t be reached from ${sq} in ${left} more`;
      answer({ ok: false, text: `${why}. One route: ${r.example.join(' → ')}`,
        note: `${r.a} to ${r.c}: ${r.example.join(' → ')} (you: ${path.join(' → ')})` }, wrongMs);
      return;
    }
    setEntered(path.slice(1));
    if (left === 1) answer({ ok: true, text: [...path, r.c].join(' → ') }, 600);
  }

  if (phase === 'menu' || !r) {
    return (
      <div className="screen">
        <h1>Board vision</h1>
        <p className="lead">Short warm-ups for seeing the board in your head.</p>
        <div className="mode-cards">
          {VISION_DRILLS.map(d => (
            <button key={d.id} className={`mode-card ${drill === d.id ? 'on' : ''}`} onClick={() => setDrill(d.id)}>
              <div className="mc-name">{d.name}</div>
              <div className="mc-desc">{d.desc}</div>
            </button>
          ))}
        </div>
        <VisionHistory drill={drill} />
        <div className="field row">
          <label>Mode</label>
          <Segmented value={settings.visionTimed ? 1 : 0} onChange={v => updateSettings({ visionTimed: v === 1 })}
            options={[{ value: 1, label: 'Timed' }, { value: 0, label: 'Practice' }]} />
        </div>
        {settings.visionTimed
          ? <div className="field row">
              <label>Time</label>
              <Stepper value={seconds} min={15} max={600} step={15} format={fmtTime}
                onChange={v => updateSettings({ visionSeconds: { ...settings.visionSeconds, [drill]: v } })} />
            </div>
          : <div className="muted small">No clock and nothing saved: go at your own pace and stop when you like.</div>}
        {drill === 'find' && <>
          <div className="field row">
            <label>Board from</label>
            <Segmented value={settings.visionSide} onChange={v => updateSettings({ visionSide: v })}
              options={[{ value: 'w', label: 'White' }, { value: 'b', label: 'Black' }, { value: 'random', label: 'Mixed' }]} />
          </div>
          <div className="field row">
            <label>Coordinates</label>
            <Segmented value={settings.visionCoords ? 1 : 0} onChange={v => updateSettings({ visionCoords: v === 1 })}
              options={[{ value: 0, label: 'Hide' }, { value: 1, label: 'Show' }]} />
          </div>
        </>}
        {drill === 'knight' && <>
          <div className="field row">
            <label>Knight moves</label>
            <Segmented value={settings.knightUpTo ? 1 : 0} onChange={v => updateSettings(v === 1 ? { knightUpTo: true, knightMoves: Math.max(3, settings.knightMoves) } : { knightUpTo: false })}
              options={[{ value: 0, label: 'Exactly' }, { value: 1, label: 'Up to' }]} />
          </div>
          <div className="field row">
            <span className="muted small">{settings.knightUpTo ? `Each route is 2 to ${settings.knightMoves} moves` : `Every route is ${settings.knightMoves} moves`}</span>
            <Segmented value={settings.knightMoves} onChange={v => updateSettings({ knightMoves: v })}
              options={KNIGHT_MOVES.filter(n => !settings.knightUpTo || n > 2).map(n => ({ value: n, label: String(n) }))} />
          </div>
        </>}
        <button className="btn primary block big" onClick={start}>
          Start{settings.visionTimed ? ` · ${fmtTime(seconds)}` : ' practice'}
        </button>
      </div>
    );
  }

  const right = results.filter(x => x.ok).length, wrong = results.length - right;

  if (phase === 'done') {
    const mistakes = results.filter(x => x.note);
    const pct = results.length ? right / results.length : 0;
    const secs = limit || (ended.current - started.current) / 1000;
    return (
      <div className="screen drill">
        <div className="result-head">
          <div className={`big-score ${pct >= 0.9 ? 'ok' : pct >= 0.6 ? 'mid' : 'bad'}`}>{right}</div>
          <div className="muted">
            correct{wrong ? ` · ${wrong} wrong` : ''} · {limit ? `in ${fmtTime(limit)}` : `practice, ${fmtTime(Math.round(secs))}`}
            {results.length > 0 && ` · ${(secs / results.length).toFixed(1)}s each`}
          </div>
        </div>
        {mistakes.length > 0 ? (
          <ul className="review">
            {mistakes.map((m, i) => <li key={i} className="bad"><span>✗</span><div>{m.note}</div></li>)}
          </ul>
        ) : results.length > 0 && <div className="feedback ok"><div className="fb-title">No mistakes</div></div>}
        <div className="btn-row">
          <button className="btn" onClick={() => setPhase('menu')}>Drills</button>
          <button className="btn primary" onClick={start}>Again</button>
        </div>
      </div>
    );
  }

  // run
  const slots = r.type === 'bishop' ? 1 : r.type === 'knight' ? r.moves - 1 : 0;
  return (
    <div className="screen drill">
      <div className="drill-head">
        <button className="btn ghost small" onClick={() => { window.clearTimeout(timer.current); setPhase('menu'); }}>✕</button>
        <span className="tally"><span className="good-text">✓ {right}</span>{wrong > 0 && <span className="bad-text">✗ {wrong}</span>}</span>
        {limit ? <span className="muted small">{VISION_DRILLS.find(d => d.id === drill)!.name}</span> : <button className="btn small" onClick={finish}>Done</button>}
      </div>
      {limit > 0 && <Countdown seconds={limit} onDone={finish} />}

      {r.type === 'find' ? (
        <>
          <div className="question vision-q">Tap <b className="sq-name">{r.target}</b></div>
          <Board fen={null} orientation={side} marks={answered?.marks} coords={settings.visionCoords} onTap={tapFind} />
          <div className="muted small center">{side === 'w' ? 'White' : 'Black'} at the bottom</div>
        </>
      ) : (
        <>
          <div className="question vision-q">
            {r.type === 'bishop'
              ? <>Bishop on <b className="sq-name">{r.a}</b> needs to reach <b className="sq-name">{r.c}</b>. Where does it stop on the way?</>
              : <>Knight from <b className="sq-name">{r.a}</b> to <b className="sq-name">{r.c}</b> in {r.moves} moves. Name the squares in between.</>}
          </div>
          <div className="route-line">
            <span className="route-end">{r.a}</span>
            {Array.from({ length: slots }, (_, i) => (
              <span key={i} className="route-step">→<span className={`route-slot ${i === entered.length && !answered ? 'cur' : ''}`}>
                {entered[i] ?? (i === entered.length && file ? file : '')}</span></span>
            ))}
            <span className="route-step">→<span className="route-end">{r.c}</span></span>
          </div>
          <div className="keypad">
            <div className="krow">{'abcdefgh'.split('').map(f =>
              <button key={f} className={`key ${file === f ? 'on' : ''}`} disabled={!!answered} onClick={() => setFile(f)}>{f}</button>)}</div>
            <div className="krow">{'12345678'.split('').map(n =>
              <button key={n} className="key" disabled={!file || !!answered} onClick={() => enter(`${file}${n}` as Square)}>{n}</button>)}</div>
          </div>
        </>
      )}

      {answered && answered.text && r.type !== 'find' && (
        <div className={`feedback ${answered.ok ? 'ok' : 'bad'}`}><div className="fb-title route-fb">{answered.ok ? '✓ ' : '✗ '}{answered.text}</div></div>
      )}
      {answered && !answered.ok && !limit && r.type !== 'find' && (
        <button className="btn primary block big" onClick={next}>Next</button>
      )}
    </div>
  );
}

/** Timed sessions only, one point per day: average correct answers, with accuracy alongside. */
function VisionHistory({ drill }: { drill: VisionDrill }) {
  const { attempts } = useData();
  const xs = visionSessions(attempts, drill).filter(x => x.seconds);
  const days = byDay(xs, x => x.ts);
  const limits = (ys: VisionAttempt[]) => [...new Set(ys.map(y => fmtTime(y.seconds!)))].join('/');
  const knight = (ys: VisionAttempt[]) => drill === 'knight' ? [...new Set(ys.map(y => `${y.upTo ? 'up to ' : ''}${y.moves} moves`))].join(', ') : '';
  return (
    <section className="card">
      <div className="section-head"><h2>{VISION_DRILLS.find(d => d.id === drill)!.name}: history</h2><span className="muted small">{xs.length} timed session{xs.length === 1 ? '' : 's'}</span></div>
      <LineChart height={170} dots={days.length < 25} series={[
        { name: 'Correct per session', color: 'var(--series-1)', format: v => String(Math.round(v * 10) / 10),
          points: days.map(d => ({ x: d.x, y: Math.round(d.items.reduce((s, y) => s + y.correct, 0) / d.items.length * 10) / 10,
            note: [`${d.items.length} session${d.items.length > 1 ? 's' : ''}`, limits(d.items), knight(d.items)].filter(Boolean).join(' · ') })) },
        { name: 'Accuracy', color: 'var(--series-2)', relative: true, format: v => `${v}%`,
          points: days.map(d => ({ x: d.x, y: Math.round(visionAcc(d.items) * 100) })) },
      ]} />
    </section>
  );
}
