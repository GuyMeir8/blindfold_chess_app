import { SQUARES, type Square } from 'chess.js';
import { fenToPlacement, type Placement } from '../lib/chess';
import { useData } from '../lib/data';

export type Mark = 'sel' | 'last' | 'good' | 'bad' | 'pick' | 'hint';

interface Props {
  /** null = blank board (blindfold). */
  fen: string | null;
  /** Pieces by square; overrides fen. Need not be a legal position (no kings is fine). */
  placement?: Placement;
  orientation?: 'w' | 'b';
  marks?: Partial<Record<Square, Mark | Mark[]>>;
  onTap?: (sq: Square) => void;
  dim?: boolean;
  /** Small square names on every square: helps tapping on a blank board. */
  labels?: boolean;
  /** Overrides the coordinates setting. */
  coords?: boolean;
}

export function Board({ fen, placement, orientation = 'w', marks = {}, onTap, dim, labels, coords }: Props) {
  const { settings } = useData();
  const showCoords = coords ?? settings.showCoords;
  const codes: Placement = placement ?? (fen ? fenToPlacement(fen) : {});
  const order = orientation === 'w' ? SQUARES : [...SQUARES].reverse();
  return (
    <div className={`board theme-${settings.boardTheme}${dim ? ' dim' : ''}${onTap ? ' tappable' : ''}`}>
      {order.map((sq, i) => {
        const code = codes[sq];
        const f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
        const light = (f + r) % 2 === 1;
        const m = marks[sq];
        const ms = m ? (Array.isArray(m) ? m : [m]) : [];
        const col = i % 8, row = Math.floor(i / 8);
        return (
          <div
            key={sq}
            className={`sq ${light ? 'l' : 'd'} ${ms.map(x => 'm-' + x).join(' ')}`}
            onPointerDown={onTap ? (e) => { e.preventDefault(); onTap(sq); } : undefined}
          >
            {code && <div className={`pc ${code}`} />}
            {showCoords && col === 0 && <span className="rank">{sq[1]}</span>}
            {showCoords && row === 7 && <span className="file">{sq[0]}</span>}
            {labels && <span className="lbl">{sq}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function PieceIcon({ code, size = 32 }: { code: string; size?: number }) {
  return <span className={`pc inline ${code}`} style={{ width: size, height: size }} />;
}
