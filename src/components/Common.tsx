import { useEffect, useRef, useState, type ReactNode } from 'react';
import { pieceListLine } from '../lib/chess';
import { PieceIcon } from './Board';

/** Countdown bar; calls onDone when time is up. */
const clock = (s: number) => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`;

export function Countdown({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const l = Math.max(0, seconds - (performance.now() - start) / 1000);
      setLeft(l);
      if (l <= 0) done.current(); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seconds]);
  return (
    <div className="countdown">
      <div className="bar" style={{ transform: `scaleX(${left / seconds})` }} />
      <span>{clock(Math.ceil(left))}</span>
    </div>
  );
}

export function PieceList({ fen }: { fen: string }) {
  const turn = fen.split(' ')[1];
  const sides = (turn === 'w' ? ['w', 'b'] : ['b', 'w']) as ('w' | 'b')[];
  return (
    <div className="piece-list">
      {sides.map(c => {
        const { pieces, pawns } = pieceListLine(fen, c);
        return (
          <div key={c} className="pl-side">
            <div className="pl-head"><PieceIcon code={`${c}K`} size={22} /> {c === 'w' ? 'White' : 'Black'}</div>
            <div className="pl-items">
              {pieces.map(p => <span key={p} className="pl-piece"><PieceIcon code={`${c}${p[0]}`} size={22} />{p.slice(1)}</span>)}
            </div>
            {pawns.length > 0 && <div className="pl-pawns"><PieceIcon code={`${c}P`} size={22} />{pawns.join(' ')}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map(o => (
        <button key={String(o.value)} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, step = 1, onChange, suffix = '', format }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix?: string; format?: (v: number) => string;
}) {
  return (
    <div className="stepper">
      <button onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min}>−</button>
      <span>{format ? format(value) : `${value}${suffix}`}</span>
      <button onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max}>+</button>
    </div>
  );
}

export function TurnLine({ fen, lastSan }: { fen: string; lastSan?: string }) {
  const [, turn, , , , full] = fen.split(' ');
  const n = Number(full);
  const last = lastSan ? (turn === 'w' ? `${n - 1}... ${lastSan}` : `${n}. ${lastSan}`) : '';
  return (
    <div className="turn-line">
      <span className={`dot ${turn}`} /> {turn === 'w' ? 'White' : 'Black'} to move
      {last && <span className="muted"> · last move {last}</span>}
    </div>
  );
}
