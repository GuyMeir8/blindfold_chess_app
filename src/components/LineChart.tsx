import { useEffect, useRef, useState } from 'react';

export interface Series {
  name: string;
  color: string;
  points: { x: number; y: number; shape?: 'filled' | 'hollow' | 'half'; note?: string }[];
  /** No axis of its own: drawn to fill the plot height, read against itself. Values show in labels and the tooltip. */
  relative?: boolean;
  format?: (v: number) => string;
}

interface Props {
  series: Series[];
  height?: number;
  yFormat?: (v: number) => string;
  xFormat?: (v: number) => string;
  /** Show markers on every point (for sparse data such as games). */
  dots?: boolean;
  yMin?: number;
  yMax?: number;
}

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function niceTicks(lo: number, hi: number, n = 4) {
  const span = hi - lo || 1;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) ?? step0;
  const start = Math.ceil(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

export function LineChart({ series, height = 200, yFormat = v => String(Math.round(v)), xFormat: xFormatIn, dots, yMin, yMax }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const all = series.flatMap(s => s.points);
  if (!all.length) return <div className="chart-empty">No data yet</div>;
  const named = series.filter(s => s.points.length);
  const endLabelW = named.length > 1 ? 44 : 8;
  const pad = { l: 40, r: endLabelW, t: 10, b: 22 };
  const xs = all.map(p => p.x);
  const axisSeries = named.filter(s => !s.relative);
  const ys = (axisSeries.length ? axisSeries : named).flatMap(s => s.points.map(p => p.y));
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 86400000; x1 += 86400000; }
  let y0 = yMin ?? Math.min(...ys), y1 = yMax ?? Math.max(...ys);
  if (yMin === undefined || yMax === undefined) { const m = (y1 - y0) * 0.1 || 20; if (yMin === undefined) y0 -= m; if (yMax === undefined) y1 += m; }
  const xFormat = xFormatIn ?? (x1 - x0 < 2 * 86400000
    ? (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : fmtDate);
  const X = (v: number) => pad.l + (v - x0) / (x1 - x0) * (w - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * (height - pad.t - pad.b);
  const yt = axisSeries.length ? niceTicks(y0, y1) : [];
  // A relative series spans 10-90% of the plot height, from its own min to max.
  const SY = (s: Series, v: number) => {
    if (!s.relative) return Y(v);
    const vs = s.points.map(p => p.y);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    if (lo === hi) { lo -= 1; hi += 1; }
    return Y(y0 + (0.1 + 0.8 * (v - lo) / (hi - lo)) * (y1 - y0));
  };
  const fmt = (s: Series, v: number) => (s.format ?? yFormat)(v);
  // Time axis: evenly spaced ticks, dropping repeats of the same label.
  const nx = Math.max(2, Math.min(5, Math.floor((w - pad.l - pad.r) / 70)));
  const xt = Array.from({ length: nx }, (_, i) => x0 + (x1 - x0) * i / (nx - 1))
    .filter((v, i, a) => i === 0 || xFormat(v) !== xFormat(a[i - 1]));

  // Crosshair: nearest x among all points.
  const uniqX = [...new Set(xs)].sort((a, b) => a - b);
  const onMove = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const px = clientX - r.left;
    let best = uniqX[0];
    for (const x of uniqX) if (Math.abs(X(x) - px) < Math.abs(X(best) - px)) best = x;
    setHover(best);
  };

  // End labels, nudged apart so they don't collide.
  const ends = named.map(s => ({ s, y: SY(s, s.points[s.points.length - 1].y) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;

  const hovered = hover === null ? [] : named.map(s => {
    const pts = s.points.filter(p => p.x <= hover);
    return pts.length ? { s, p: pts[pts.length - 1] } : null;
  }).filter(Boolean) as { s: Series; p: Series['points'][number] }[];

  return (
    <div className="chart" ref={ref}
      onPointerMove={e => onMove(e.clientX)} onPointerDown={e => onMove(e.clientX)} onPointerLeave={() => setHover(null)}>
      {named.length > 1 && (
        <div className="legend">{named.map(s => <span key={s.name}><i className={s.relative ? 'rel' : ''} style={{ background: s.color }} />{s.name}</span>)}</div>
      )}
      <svg width={w} height={height}>
        {yt.map(v => (
          <g key={v}>
            <line x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} className="grid" />
            <text x={pad.l - 6} y={Y(v) + 4} className="axis" textAnchor="end">{yFormat(v)}</text>
          </g>
        ))}
        {xt.map(v => <text key={v} x={X(v)} y={height - 5} className="axis" textAnchor={v === x0 ? 'start' : v === x1 ? 'end' : 'middle'}>{xFormat(v)}</text>)}
        {named.map(s => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              points={s.points.map(p => `${X(p.x)},${SY(s, p.y)}`).join(' ')} strokeDasharray={s.relative ? '5 4' : undefined} />
            {(dots || s.points.length === 1) && s.points.map((p, i) => (
              <circle key={i} cx={X(p.x)} cy={SY(s, p.y)} r={4.5}
                fill={p.shape === 'hollow' ? 'var(--surface)' : p.shape === 'half' ? 'var(--muted)' : s.color}
                stroke={p.shape === 'hollow' || p.shape === 'half' ? s.color : 'var(--surface)'} strokeWidth={2} />
            ))}
          </g>
        ))}
        {named.length > 1 && ends.map(({ s, y }) => (
          <text key={s.name} x={w - pad.r + 6} y={y + 4} className="end-label">{fmt(s, s.points[s.points.length - 1].y)}</text>
        ))}
        {hover !== null && (
          <g>
            <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={height - pad.b} className="crosshair" />
            {hovered.map(({ s, p }) => <circle key={s.name} cx={X(p.x)} cy={SY(s, p.y)} r={5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)}
          </g>
        )}
      </svg>
      {hover !== null && hovered.length > 0 && (
        <div className="tooltip" style={{ left: Math.min(Math.max(X(hover) - 70, 0), w - 150) }}>
          <div className="tt-head">{xFormat(hover)}</div>
          {hovered.map(({ s, p }) => (
            <div key={s.name} className="tt-row"><i style={{ background: s.color }} />{named.length > 1 ? s.name : ''}<b>{fmt(s, p.y)}</b>{p.note && <span className="muted"> {p.note}</span>}</div>
          ))}
        </div>
      )}
    </div>
  );
}
