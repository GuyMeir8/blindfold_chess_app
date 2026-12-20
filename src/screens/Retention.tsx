import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import { Board, PieceIcon, type Mark } from '../components/Board';
import { Countdown, Segmented, Stepper, TurnLine } from '../components/Common';
import { SquarePicker } from '../components/SquarePicker';
import { newId, useData } from '../lib/data';
import { nextPosition, type Puzzle } from '../lib/puzzles';
import { makeQuestions, sameSquares, type Question, type SquareContent } from '../lib/questions';
import { PIECE_BANDS, retentionPlan } from '../lib/recommend';
import { PIECE_NAMES } from '../lib/chess';
import type { RetentionAttempt } from '../lib/types';

type Phase = 'setup' | 'view' | 'quiz' | 'done';
interface Answered { q: Question; ok: boolean; given: string }

const contentName = (c: SquareContent) => c === 'empty' ? 'empty'
  : `${c[0] === 'w' ? 'white' : 'black'} ${PIECE_NAMES[c[1].toLowerCase() as keyof typeof PIECE_NAMES]}`;

function answerText(q: Question): string {
  switch (q.kind) {
    case 'what': return contentName(q.answer);
    case 'where': case 'moves': return q.answer.length ? [...q.answer].sort().join(', ') : 'nowhere';
    case 'count': return String(q.answer);
    case 'yesno': return q.explain;
    case 'choice': return q.answer;
  }
}

export function Retention() {
  const { settings, updateSettings, attempts, addAttempt } = useData();
  const plan = retentionPlan(attempts, settings.retentionSeconds);
  const [phase, setPhase] = useState<Phase>('setup');
  const [pos, setPos] = useState<Puzzle | null>(null);
  const [qs, setQs] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Answered[]>([]);
  const [error, setError] = useState('');
  const started = useRef(0);
  const viewed = useRef(0);

  const { retentionMin: min, retentionMax: max, retentionSeconds: secs } = settings;
  const orientation = (pos?.fen.split(' ')[1] ?? 'w') as 'w' | 'b';

  async function start() {
    setError('');
    try {
      const seen = new Set(attempts.filter(a => a.kind === 'retention').slice(-300).map(a => a.puzzleId));
      const p = await nextPosition(min, max, seen);
      setPos(p);
      setQs(makeQuestions(p.fen, settings.questionsPerDrill));
      setIdx(0); setAnswers([]);
      started.current = Date.now();
      setPhase('view');
    } catch (e) { setError(String(e)); }
  }

  function hide() {
    viewed.current = Math.round((Date.now() - started.current) / 100) / 10;
    setPhase('quiz');
  }

  function answer(ok: boolean, given: string) {
    setAnswers(a => [...a, { q: qs[idx], ok, given }]);
  }

  function next() {
    if (idx + 1 < qs.length) { setIdx(idx + 1); return; }
    const correct = answers.filter(a => a.ok).length;
    const att: RetentionAttempt = {
      id: newId(), ts: Date.now(), kind: 'retention', puzzleId: pos!.id, pieces: pos!.pieces,
      viewSeconds: Math.min(secs, viewed.current), correct, total: answers.length, durationMs: Date.now() - started.current,
    };
    addAttempt(att);
    setPhase('done');
  }

  // Correct answers move on by themselves; wrong ones wait so you can read the correction.
  const lastOk = phase === 'quiz' && answers.length === idx + 1 && answers[idx].ok;
  useEffect(() => {
    if (!lastOk) return;
    const t = setTimeout(next, 650);
    return () => clearTimeout(t);
  });

  if (phase === 'setup' || !pos) {
    const isPlan = plan.min === min && plan.max === max && plan.seconds === secs;
    return (
      <div className="screen">
        <h1>Retention</h1>
        <p className="lead">A real position appears for a few seconds. Then it’s gone, and you answer questions about it.</p>
        <div className={`card plan ${isPlan ? 'active' : ''}`}>
          <div className="card-kicker">Suggested</div>
          <div className="card-title">{plan.min}–{plan.max} pieces · {plan.seconds}s look</div>
          <div className="muted small">{plan.reason}</div>
          {!isPlan && <button className="btn small" onClick={() => updateSettings({ retentionMin: plan.min, retentionMax: plan.max, retentionSeconds: plan.seconds })}>Use this</button>}
        </div>
        <div className="field">
          <label>Pieces on the board (kings included)</label>
          <div className="band-chips">
            {PIECE_BANDS.map(([a, b]) => (
              <button key={a} className={`chip ${a >= min && b <= max ? 'on' : ''}`}
                onClick={() => {
                  if (a >= min && b <= max && (a === min || b === max) && min !== max && !(a === min && b === max)) {
                    updateSettings(a === min ? { retentionMin: b + 1 } : { retentionMax: a - 1 });
                  } else if (a < min) updateSettings({ retentionMin: a });
                  else if (b > max) updateSettings({ retentionMax: b });
                  else updateSettings({ retentionMin: a, retentionMax: b });
                }}>{a}–{b}</button>
            ))}
          </div>
          <div className="muted small">Fewer pieces is easier. Tap bands to widen or narrow the range.</div>
        </div>
        <div className="field row">
          <label>Look time</label>
          <Stepper value={secs} min={2} max={60} onChange={v => updateSettings({ retentionSeconds: v })} suffix="s" />
        </div>
        <div className="field row">
          <label>Questions</label>
          <Stepper value={settings.questionsPerDrill} min={3} max={12} onChange={v => updateSettings({ questionsPerDrill: v })} />
        </div>
        <div className="field row">
          <label>Answer by</label>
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
        <TurnLine fen={pos.fen} />
        <Board fen={pos.fen} orientation={orientation} />
        <Countdown seconds={secs} onDone={hide} />
        <button className="btn primary block" onClick={hide}>I’ve got it, hide</button>
      </div>
    );
  }

  if (phase === 'quiz') {
    const q = qs[idx];
    const done = answers.length > idx ? answers[idx] : null;
    return (
      <div className="screen drill">
        <div className="drill-head">
          <button className="btn ghost small" onClick={() => setPhase('setup')}>✕</button>
          <span>Question {idx + 1} / {qs.length}</span>
          <span className="score">{answers.filter(a => a.ok).length} ✓</span>
        </div>
        <div className="progress-dots">{qs.map((_, i) => <span key={i} className={i < answers.length ? (answers[i].ok ? 'ok' : 'bad') : i === idx ? 'cur' : ''} />)}</div>
        <TurnLine fen={pos.fen} />
        <h2 className="question">{q.text}</h2>
        {done ? (
          <div className={`feedback ${done.ok ? 'ok' : 'bad'}`}>
            <div className="fb-title">{done.ok ? 'Correct' : 'Not quite'}</div>
            {!done.ok && <div>Answer: <b>{answerText(q)}</b>{done.given && <span className="muted"> (you: {done.given})</span>}</div>}
            {done.ok && q.kind === 'yesno' && <div className="muted">{q.explain}</div>}
            <button className="btn primary block" onClick={next} autoFocus>{idx + 1 < qs.length ? 'Next' : 'See the board'}</button>
          </div>
        ) : (
          <AnswerWidget q={q} orientation={orientation} onAnswer={answer} resetKey={`${pos.id}-${idx}`} />
        )}
      </div>
    );
  }

  // done
  const correct = answers.filter(a => a.ok).length;
  const marks: Partial<Record<Square, Mark>> = {};
  for (const a of answers) {
    const sqs: Square[] = a.q.kind === 'what' ? [a.q.square] : a.q.kind === 'moves' ? [a.q.from] : a.q.kind === 'where' ? a.q.answer : [];
    for (const s of sqs) if (marks[s] !== 'bad') marks[s] = a.ok ? 'good' : 'bad';
  }
  return (
    <div className="screen drill">
      <div className="result-head">
        <div className={`big-score ${correct / answers.length >= 0.85 ? 'ok' : correct / answers.length >= 0.5 ? 'mid' : 'bad'}`}>{correct}/{answers.length}</div>
        <div className="muted">{pos.pieces} pieces · {Math.min(secs, viewed.current)}s look</div>
      </div>
      <Board fen={pos.fen} orientation={orientation} marks={marks} />
      <ul className="review">
        {answers.map((a, i) => <li key={i} className={a.ok ? 'ok' : 'bad'}><span>{a.ok ? '✓' : '✗'}</span><div>{a.q.text}<div className="muted small">{answerText(a.q)}</div></div></li>)}
      </ul>
      <div className="btn-row">
        <button className="btn" onClick={() => setPhase('setup')}>Settings</button>
        <button className="btn primary" onClick={start}>Next position</button>
      </div>
    </div>
  );
}

function AnswerWidget({ q, orientation, onAnswer, resetKey }: {
  q: Question; orientation: 'w' | 'b'; onAnswer: (ok: boolean, given: string) => void; resetKey: string;
}) {
  switch (q.kind) {
    case 'what': {
      const opts: SquareContent[] = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
      return (
        <div className="piece-grid">
          {opts.map(o => <button key={o} className="piece-btn" onClick={() => onAnswer(o === q.answer, contentName(o))}><PieceIcon code={o} size={44} /></button>)}
          <button className="piece-btn empty" onClick={() => onAnswer(q.answer === 'empty', 'empty')}>Empty</button>
        </div>
      );
    }
    case 'where': case 'moves':
      return <SquarePicker orientation={orientation} resetKey={resetKey} single={q.kind === 'where' && q.answer.length === 1}
        onSubmit={s => onAnswer(sameSquares(s, q.answer), s.length ? [...s].sort().join(', ') : 'none')} />;
    case 'count':
      return (
        <div className="num-grid">
          {Array.from({ length: q.max + 1 }, (_, i) => <button key={i} className="num-btn" onClick={() => onAnswer(i === q.answer, String(i))}>{i}</button>)}
        </div>
      );
    case 'yesno':
      return (
        <div className="btn-row">
          <button className="btn big" onClick={() => onAnswer(q.answer, 'yes')}>Yes</button>
          <button className="btn big" onClick={() => onAnswer(!q.answer, 'no')}>No</button>
        </div>
      );
    case 'choice':
      return <div className="btn-row">{q.options.map(o => <button key={o} className="btn big" onClick={() => onAnswer(o === q.answer, o)}>{o}</button>)}</div>;
  }
}
