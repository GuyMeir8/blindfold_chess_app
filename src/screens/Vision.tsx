import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Board, type Mark } from '../components/Board';
import { Segmented } from '../components/Common';
import { newId, useData } from '../lib/data';
import { LineChart } from '../components/LineChart';
import { visionAcc, visionSessions } from '../lib/stats';
import { VISION_DRILLS, type VisionAttempt, type VisionDrill } from '../lib/types';
import { KNIGHT_MOVES, ROUNDS, isKnightMove, knightDistances, makeSession, type Round } from '../lib/vision';

type Phase = 'menu' | 'run' | 'done';

interface Answer { ok: boolean; note?: string; text: string; marks?: Partial<Record<Square, Mark>> }

/** Remembers the chosen drill while the app is open. */
let lastDrill: VisionDrill = 'find';

export function Vision() {
  const { attempts, settings, updateSettings, addAttempt } = useData();
  const [drill, setDrillState] = useState<VisionDrill>(lastDrill);
  const setDrill = (d: VisionDrill) => { lastDrill = d; setDrillState(d); };
  const [phase, setPhase] = useState<Phase>('menu');
  const [rounds, setRounds] = useState<Round[]>([]);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<Answer[]>([]);
  const [answered, setAnswered] = useState<Answer | null>(null);
  const [entered, setEntered] = useState<Square[]>([]);
  const [file, setFileState] = useState<string | null>(null);
  // Mirrors `file` so fast typing never reads a stale value.
  const fileRef = useRef<string | null>(null);
  const setFile = (f: string | null) => { fileRef.current = f; setFileState(f); };
  const [side, setSide] = useState<'w' | 'b'>('w');
  const started = useRef(0);
  const ended = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function start() {
    window.clearTimeout(timer.current);
    setRounds(makeSession(drill, settings.knightMoves, settings.knightUpTo));
    setIdx(0); setResults([]); setAnswered(null); setEntered([]); setFile(null);
    setSide(settings.visionSide === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.visionSide);
    started.current = Date.now();
    setPhase('run');
  }

  function advance(all: Answer[]) {
    window.clearTimeout(timer.current);
    setAnswered(null); setEntered([]); setFile(null);
    if (idx + 1 < rounds.length) { setIdx(i => i + 1); return; }
    ended.current = Date.now();
    const att: VisionAttempt = {
      id: newId(), ts: ended.current, kind: 'vision', drill,
      correct: all.filter(a => a.ok).length, total: all.length, rounds: all.length,
      durationMs: ended.current - started.current,
      ...(drill === 'knight' ? { moves: settings.knightMoves, upTo: settings.knightUpTo } : {}),
    };
    addAttempt(att);
    setPhase('done');
  }

  /** Record a round, moving on by itself after autoMs if given (otherwise Next is shown). */
  function answer(a: Answer, autoMs?: number) {
    const all = [...results, a];
    setResults(all);
    setAnswered(a);
    if (autoMs !== undefined) timer.current = window.setTimeout(() => advance(all), autoMs);
  }

  const r = rounds[idx];

  // On a computer, type squares (e.g. "d4") instead of using the keypad.
  useEffect(() => {
    if (phase !== 'run' || !r || r.type === 'find') return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (/^[a-h]$/.test(k)) setFile(k);
      else if (/^[1-8]$/.test(k) && fileRef.current) enter(`${fileRef.current}${k}` as Square);
      else if (k === 'backspace' || k === 'escape') setFile(null);
      else if (k === 'enter' && answered && !answered.ok) advance(results);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function tapFind(sq: Square) {
    if (answered || r.type !== 'find') return;
    const ok = sq === r.target;
    answer({
      ok, note: ok ? undefined : `${r.target}: tapped ${sq}`, text: ok ? '' : `That was ${sq}`,
      marks: ok ? { [sq]: 'good' } : { [sq]: 'bad', [r.target]: 'good' },
    }, ok ? 350 : 1300);
  }

  /** A square typed for a route drill: checked as soon as it's entered. */
  function enter(sq: Square) {
    if (answered || r.type === 'find') return;
    setFile(null);
    if (r.type === 'bishop') {
      const ok = r.answers.includes(sq);
      const right = r.answers.join(' or ');
      answer({ ok, text: ok ? `${r.a} → ${sq} → ${r.c}` : `${sq} doesn’t work. ${r.a} → ${right} → ${r.c}`,
        note: ok ? undefined : `${r.a} to ${r.c}: ${right}, not ${sq}` }, ok ? 700 : undefined);
      return;
    }
    const path = [r.a, ...entered, sq];
    const left = r.moves - (path.length - 1);
    const ok = isKnightMove(path[path.length - 2], sq) && knightDistances(r.c).get(sq) === left;
    if (!ok) {
      const why = !isKnightMove(path[path.length - 2], sq) ? `${sq} isn’t a knight move from ${path[path.length - 2]}` : `${r.c} can’t be reached from ${sq} in ${left} more`;
      answer({ ok: false, text: `${why}. One route: ${r.example.join(' → ')}`,
        note: `${r.a} to ${r.c}: ${r.example.join(' → ')} (you: ${path.join(' → ')})` });
      return;
    }
    setEntered(path.slice(1));
    if (left === 1) answer({ ok: true, text: [...path, r.c].join(' → ') }, 900);
  }

  if (phase === 'menu' || !r) {
    return (
      <div className="screen">
        <h1>Board vision</h1>
        <p className="lead">Short warm-ups for seeing the board in your head.</p>
        <div className="mode-cards">
          {VISION_DRILLS.map(d => {
            const xs = visionSessions(attempts, d.id);
            const last = xs[xs.length - 1];
            return (
              <button key={d.id} className={`mode-card ${drill === d.id ? 'on' : ''}`} onClick={() => setDrill(d.id)}>
                <div className="mc-top"><span className="mc-name">{d.name}</span></div>
                <div className="mc-desc">{d.desc}</div>
                <div className="muted small">{last ? `Last: ${Math.round(visionAcc([last]) * 100)}% · ${xs.length} session${xs.length > 1 ? 's' : ''}` : `Not tried · ${ROUNDS[d.id]} rounds`}</div>
              </button>
            );
          })}
        </div>
        <VisionHistory drill={drill} />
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
        <button className="btn primary block big" onClick={start}>Start · {VISION_DRILLS.find(d => d.id === drill)!.name}</button>
      </div>
    );
  }

  if (phase === 'done') {
    const correct = results.filter(x => x.ok).length;
    const pct = correct / results.length;
    const mistakes = results.filter(x => x.note);
    return (
      <div className="screen drill">
        <div className="result-head">
          <div className={`big-score ${pct >= 0.9 ? 'ok' : pct >= 0.6 ? 'mid' : 'bad'}`}>{correct}/{results.length}</div>
          <div className="muted">{Math.round(pct * 100)}% · {((ended.current - started.current) / 1000 / results.length).toFixed(1)}s per round</div>
        </div>
        {mistakes.length > 0 ? (
          <ul className="review">
            {mistakes.map((m, i) => <li key={i} className="bad"><span>✗</span><div>{m.note}</div></li>)}
          </ul>
        ) : <div className="feedback ok"><div className="fb-title">No mistakes</div></div>}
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
        <span>{VISION_DRILLS.find(d => d.id === drill)!.name}</span>
        <span className="muted">{idx + 1} / {rounds.length}</span>
      </div>
      <div className="progress-dots">
        {rounds.map((_, i) => <span key={i} className={i < results.length ? (results[i].ok ? 'ok' : 'bad') : i === idx ? 'cur' : ''} />)}
      </div>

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
      {answered && !answered.ok && r.type !== 'find' && (
        <button className="btn primary block big" onClick={() => advance(results)}>{idx + 1 >= rounds.length ? 'See results' : 'Next'}</button>
      )}
    </div>
  );
}

function VisionHistory({ drill }: { drill: VisionDrill }) {
  const { attempts } = useData();
  const xs = visionSessions(attempts, drill);
  const note = (x: (typeof xs)[number]) => drill === 'knight' && x.moves ? `${x.upTo ? 'up to ' : ''}${x.moves} moves` : undefined;
  return (
    <section className="card">
      <div className="section-head"><h2>{VISION_DRILLS.find(d => d.id === drill)!.name}: history</h2><span className="muted small">{xs.length} session{xs.length === 1 ? '' : 's'}</span></div>
      <LineChart height={170} dots={xs.length < 25} yMin={0} yMax={100} yFormat={v => `${Math.round(v)}%`} series={[
        { name: 'Accuracy', color: 'var(--series-1)', points: xs.map(x => ({ x: x.ts, y: Math.round(visionAcc([x]) * 100), note: note(x) })) },
        { name: 'Time per round', color: 'var(--series-2)', relative: true, format: v => `${v.toFixed(1)}s`,
          points: xs.map(x => ({ x: x.ts, y: Math.round(x.durationMs / 100 / x.rounds) / 10 })) },
      ]} />
    </section>
  );
}
