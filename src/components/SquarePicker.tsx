import { useEffect, useState } from 'react';
import type { Square } from 'chess.js';
import { Board } from './Board';
import { useData } from '../lib/data';

interface Props {
  orientation: 'w' | 'b';
  onSubmit: (squares: Square[]) => void;
  /** Reset when this changes (new question). */
  resetKey: string;
  /** Exactly one square: answer on the first pick, no Submit. */
  single?: boolean;
}

/** Pick one or more squares: tap them on a blank board, or type them with a file/rank pad. */
export function SquarePicker({ orientation, onSubmit, resetKey, single }: Props) {
  const { settings } = useData();
  const [picked, setPicked] = useState<Square[]>([]);
  const [file, setFile] = useState<string | null>(null);
  useEffect(() => { setPicked([]); setFile(null); }, [resetKey]);

  const toggle = (sq: Square) => {
    if (single) { setPicked([sq]); onSubmit([sq]); return; }
    setPicked(p => p.includes(sq) ? p.filter(x => x !== sq) : [...p, sq]);
  };

  useEffect(() => {
    if (settings.input !== 'type') return;
    const h = (e: KeyboardEvent) => {
      if (/^[a-h]$/.test(e.key)) setFile(e.key);
      else if (/^[1-8]$/.test(e.key) && file) { toggle(`${file}${e.key}` as Square); setFile(null); }
      else if (e.key === 'Backspace') setPicked(p => p.slice(0, -1));
      else if (e.key === 'Enter') onSubmit(picked);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  return (
    <div className="square-picker">
      {settings.input === 'tap' ? (
        <Board fen={null} orientation={orientation} onTap={toggle}
          marks={Object.fromEntries(picked.map(s => [s, 'pick']))} labels />
      ) : (
        <div className="keypad">
          <div className="krow">{'abcdefgh'.split('').map(f =>
            <button key={f} className={`key ${file === f ? 'on' : ''}`} onClick={() => setFile(f)}>{f}</button>)}</div>
          <div className="krow">{'12345678'.split('').map(r =>
            <button key={r} className="key" disabled={!file}
              onClick={() => { toggle(`${file}${r}` as Square); setFile(null); }}>{r}</button>)}</div>
        </div>
      )}
      {!single && <><div className="chips">
        {picked.length ? picked.map(s => <button key={s} className="chip" onClick={() => toggle(s)}>{s} ×</button>)
          : <span className="muted small">{settings.input === 'tap' ? 'Tap every square that answers the question' : 'Pick a file, then a rank'}</span>}
      </div>
      <button className="btn primary block" onClick={() => onSubmit(picked)}>Submit {picked.length ? `(${picked.length})` : ''}</button></>}
    </div>
  );
}
