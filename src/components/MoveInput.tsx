import { useEffect, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import { Board, PieceIcon } from './Board';
import { parseTyped } from '../lib/chess';
import { useData } from '../lib/data';

interface Props {
  /** Real position (never shown here): used only to check legality. */
  fen: string;
  orientation: 'w' | 'b';
  onMove: (m: Move) => void;
  disabled?: boolean;
}

/** Enter a move without seeing pieces: tap squares on a blank board, or type it. */
export function MoveInput(props: Props) {
  const { settings } = useData();
  return settings.input === 'tap' ? <TapMove {...props} /> : <TypeMove {...props} />;
}

function TapMove({ fen, orientation, onMove, disabled }: Props) {
  const [from, setFrom] = useState<Square | null>(null);
  const [promo, setPromo] = useState<Move[] | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { setFrom(null); setPromo(null); setMsg(''); }, [fen]);

  const tap = (sq: Square) => {
    if (disabled || promo) return;
    setMsg('');
    if (!from) { setFrom(sq); return; }
    if (from === sq) { setFrom(null); return; }
    const legal = new Chess(fen).moves({ verbose: true }).filter(m => m.from === from && m.to === sq);
    if (!legal.length) {
      setMsg(`${from}–${sq} is not legal here. Try again.`);
      setFrom(null);
      return;
    }
    if (legal.length > 1) { setPromo(legal); return; }
    setFrom(null);
    onMove(legal[0]);
  };

  const color = fen.split(' ')[1];
  return (
    <div className="move-input">
      <Board fen={null} orientation={orientation} onTap={tap} marks={from ? { [from]: 'sel' } : {}} labels />
      <div className={`hint-line ${msg ? 'warn' : ''}`}>{msg || (from ? `From ${from}: tap the target square` : 'Tap the piece’s square, then where it goes')}</div>
      {promo && (
        <div className="promo">
          <span>Promote to</span>
          {(['q', 'r', 'b', 'n'] as const).map(p => (
            <button key={p} className="promo-btn" onClick={() => {
              const m = promo.find(x => x.promotion === p)!;
              setPromo(null); setFrom(null); onMove(m);
            }}><PieceIcon code={`${color}${p.toUpperCase()}`} size={40} /></button>
          ))}
          <button className="btn ghost small" onClick={() => { setPromo(null); setFrom(null); }}>Cancel</button>
        </div>
      )}
    </div>
  );
}

const KEYS_PIECES = ['K', 'Q', 'R', 'B', 'N', 'x'];
const KEYS_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const KEYS_RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'];

function TypeMove({ fen, onMove, disabled }: Props) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { setText(''); setMsg(''); }, [fen]);

  const submit = (t = text) => {
    if (disabled || !t.trim()) return;
    const m = parseTyped(fen, t);
    if (!m) { setMsg(`“${t}” is not a legal move here.`); return; }
    setText(''); setMsg('');
    onMove(m);
  };
  const press = (k: string) => { if (!disabled) { setMsg(''); setText(t => t + k); } };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (disabled || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter') { submit(); e.preventDefault(); }
      else if (e.key === 'Backspace') { setText(t => t.slice(0, -1)); e.preventDefault(); }
      else if (/^[a-hKQRBNOx1-8=+#\-]$/.test(e.key) || e.key === 'k' || e.key === 'q' || e.key === 'r' || e.key === 'n') {
        const k = 'kqrn'.includes(e.key) ? e.key.toUpperCase() : e.key;
        setMsg(''); setText(t => t + k);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  return (
    <div className="move-input">
      <div className={`typed ${msg ? 'warn' : ''}`}>
        <span>{text || <span className="placeholder">Type your move</span>}</span>
        <span className="caret" />
      </div>
      <div className="hint-line warn">{msg}</div>
      <div className="keypad">
        <div className="krow">{KEYS_PIECES.map(k => (
          <button key={k} className="key piece" onClick={() => press(k)}>
            {k === 'x' ? '×' : <PieceIcon code={`w${k}`} size={26} />}
          </button>))}
        </div>
        <div className="krow">{KEYS_FILES.map(k => <button key={k} className="key" onClick={() => press(k)}>{k}</button>)}</div>
        <div className="krow">{KEYS_RANKS.map(k => <button key={k} className="key" onClick={() => press(k)}>{k}</button>)}</div>
        <div className="krow">
          <button className="key wide" onClick={() => submit('O-O')}>O-O</button>
          <button className="key wide" onClick={() => submit('O-O-O')}>O-O-O</button>
          <button className="key" onClick={() => press('=')}>=</button>
          <button className="key" onClick={() => setText(t => t.slice(0, -1))}>⌫</button>
          <button className="key go" onClick={() => submit()}>Play</button>
        </div>
      </div>
    </div>
  );
}
