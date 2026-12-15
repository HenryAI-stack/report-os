import React, { useEffect, useRef, useState } from 'react';

// Colors follow the entity, never its rank: a center keeps its color whatever the filter.
const CENTER_COLOR = { Bangalore: 'var(--viz-1)', Warsaw: 'var(--viz-2)', 'Mexico City': 'var(--viz-3)' };
const EXTRA_COLORS = ['var(--viz-4)', 'var(--viz-5)'];
const ABSENCE_COLOR = { vacation: 'var(--viz-abs-1)', sick: 'var(--viz-abs-2)', other: 'var(--viz-abs-3)' };

export const seriesColor = (name, i = 0) =>
  name.startsWith('All centers') ? 'var(--viz-ink)' : CENTER_COLOR[name] || EXTRA_COLORS[i % EXTRA_COLORS.length];

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceTicks(min, max, count = 5) {
  const span = max - min || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || pow * 10;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const fmt = (v, unit) => (v == null ? '—' : `${Number.isInteger(v) ? v : v.toFixed(1)}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`);

function Tooltip({ x, y, width, children }) {
  if (x == null) return null;
  const left = Math.min(Math.max(8, x + 14), width - 220);
  return <div className="viz-tip" style={{ left, top: Math.max(0, y - 10) }} role="status">{children}</div>;
}

function Legend({ items, kind = 'line' }) {
  return (
    <div className="viz-legend">
      {items.map((it) => (
        <span key={it.name} className="viz-legend-item">
          {kind === 'line'
            ? <svg width="16" height="8" aria-hidden="true"><line x1="3" y1="4" x2="13" y2="4" stroke={it.color} strokeWidth={it.emphasis ? 7 : 2} strokeOpacity={it.emphasis ? 0.3 : 1} strokeLinecap="round" /></svg>
            : <svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill={it.color} /></svg>}
          {it.name}
        </span>
      ))}
    </div>
  );
}

// ---------- line chart (weekly coverage) ----------
export function LineChart({ chart }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 240;
  const m = { t: 14, r: 76, b: 30, l: 44 };
  const n = chart.categories.length;
  const iw = width - m.l - m.r;
  const ih = H - m.t - m.b;
  const yMin = chart.yMin ?? 0;
  const yMax = chart.yMax ?? 100;
  const x = (i) => m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v) => m.t + ih - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin || 1)) * ih;
  const ticks = niceTicks(yMin, yMax, 4);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
  const series = chart.series.map((s, i) => ({ ...s, color: s.color ? `var(--${s.color})` : seriesColor(s.name, i) }));
  // the emphasised (overall) series is a wide translucent band underneath, so the center lines stay visible on top
  const ordered = [...series.filter((s) => s.emphasis), ...series.filter((s) => !s.emphasis)];

  const path = (vals) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const pick = (clientX) => {
    const box = ref.current.getBoundingClientRect();
    const px = clientX - box.left;
    const i = Math.round(((px - m.l) / (iw || 1)) * (n - 1));
    return Math.max(0, Math.min(n - 1, i));
  };
  const lastIdx = (vals) => { for (let i = vals.length - 1; i >= 0; i--) if (vals[i] != null) return i; return -1; };

  return (
    <div className="viz">
      {series.length > 1 && <Legend items={[...series.filter((s) => !s.emphasis), ...series.filter((s) => s.emphasis)]} />}
      <div className="viz-plot" ref={ref}>
        <svg width={width} height={H} role="img" aria-label={`Line chart: ${series.map((s) => s.name).join(', ')} by week`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} className="viz-grid" />
              <text x={m.l - 8} y={y(t)} className="viz-tick" textAnchor="end" dominantBaseline="middle">{fmt(t, chart.unit)}</text>
            </g>
          ))}
          {chart.categories.map((c, i) => (n - 1 - i) % every === 0 && (
            <text key={c} x={x(i)} y={H - 10} className="viz-tick" textAnchor="middle">{c.split(' · ')[0]}</text>
          ))}
          {(chart.reference || []).map((r) => (
            <g key={r.label}>
              <line x1={m.l} x2={m.l + iw} y1={y(r.value)} y2={y(r.value)} className={r.kind === 'limit' ? 'viz-ref limit' : 'viz-ref'} />
              <text x={m.l + iw + 6} y={y(r.value)} className="viz-ref-label" dominantBaseline="middle">{r.label}</text>
            </g>
          ))}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} className="viz-crosshair" />}
          {ordered.map((s) => (
            <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={s.emphasis ? 7 : 2} strokeOpacity={s.emphasis ? 0.3 : 1} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {ordered.map((s) => {
            const li = lastIdx(s.values);
            if (li < 0) return null;
            return <circle key={s.name} cx={x(li)} cy={y(s.values[li])} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2" />;
          })}
          {hover != null && ordered.map((s) => s.values[hover] != null && (
            <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2" />
          ))}
          <rect
            x={m.l - 10} y={m.t} width={iw + 20} height={ih} fill="transparent" tabIndex={0}
            aria-label="Chart data — use the arrow keys to move between weeks"
            onPointerMove={(e) => setHover(pick(e.clientX))}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover((h) => h ?? n - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1));
              if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
            }}
          />
        </svg>
        {hover != null && (
          <Tooltip x={x(hover)} y={m.t} width={width}>
            <div className="viz-tip-title">{chart.categories[hover]}</div>
            {series.map((s) => (
              <div key={s.name} className="viz-tip-row">
                <svg width="12" height="8" aria-hidden="true"><line x1="1" y1="4" x2="11" y2="4" stroke={s.color} strokeWidth="2" strokeLinecap="round" /></svg>
                <strong>{fmt(s.values[hover], chart.unit)}</strong>
                <span>{s.name}</span>
              </div>
            ))}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

// ---------- shared: rows grouped by center ----------
function groupRows(items) {
  const out = [];
  let last = null;
  items.forEach((it) => {
    if (it.group !== last) { if (it.group) out.push({ header: it.group }); last = it.group; }
    out.push({ item: it });
  });
  return out;
}

// ---------- range chart (workload min / avg / max per person) ----------
export function RangeChart({ chart }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const rows = groupRows(chart.items);
  const ROW = 28, HEAD = 26, AXIS = 26;
  const labelW = Math.min(160, Math.max(110, width * 0.22));
  const valueW = 92;
  const m = { l: labelW, r: valueW };
  const iw = width - m.l - m.r;
  const refs = chart.reference || [];
  const top = Math.max(...chart.items.map((i) => i.max), ...refs.map((r) => r.value), 8);
  const xMax = Math.ceil((top + 4) / 8) * 8;
  const x = (v) => m.l + (v / xMax) * iw;
  const ticks = niceTicks(0, xMax, Math.min(6, Math.floor(iw / 60)));
  let yPos = 18;
  const layout = rows.map((r) => { const y0 = yPos; yPos += r.header ? HEAD : ROW; return { ...r, y: y0 }; });
  const H = yPos + AXIS;
  const cap = refs.find((r) => r.kind === 'limit')?.value;

  return (
    <div className="viz">
      <div className="viz-legend">
        <span className="viz-legend-item"><svg width="34" height="10" aria-hidden="true"><line x1="5" y1="5" x2="29" y2="5" stroke="var(--viz-ink)" strokeWidth="4" strokeLinecap="round" opacity="0.45" /><circle cx="5" cy="5" r="4" fill="var(--viz-ink)" /><circle cx="29" cy="5" r="4" fill="var(--viz-ink)" /></svg>{chart.rangeLabel || 'min – max hours per week'}</span>
        <span className="viz-legend-item"><svg width="10" height="12" aria-hidden="true"><line x1="5" y1="1" x2="5" y2="11" stroke="var(--viz-ink)" strokeWidth="2" /></svg>average</span>
        {cap != null && <span className="viz-legend-item"><span className="viz-flag">⚠</span>above {cap} h</span>}
      </div>
      <div className="viz-plot" ref={ref}>
        <svg width={width} height={H} role="img" aria-label="Weekly hours per person: minimum, average and maximum">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={10} y2={H - AXIS} className="viz-grid" />
              <text x={x(t)} y={H - 8} className="viz-tick" textAnchor="middle">{t} h</text>
            </g>
          ))}
          {refs.map((r) => (
            <g key={r.label}>
              <line x1={x(r.value)} x2={x(r.value)} y1={10} y2={H - AXIS} className={r.kind === 'limit' ? 'viz-ref limit' : 'viz-ref'} />
              <text x={x(r.value)} y={8} className="viz-ref-label" textAnchor="middle">{r.label}</text>
            </g>
          ))}
          {layout.map((r) => {
            if (r.header) return <text key={`h-${r.header}`} x={0} y={r.y + 17} className="viz-group">{r.header}</text>;
            const it = r.item;
            const cy = r.y + ROW / 2;
            const color = seriesColor(it.group);
            const over = cap != null && it.max > cap;
            const active = hover === it;
            return (
              <g key={`${it.group}-${it.label}`} className={`viz-row ${active ? 'is-active' : ''}`}
                onPointerEnter={() => setHover(it)} onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(it)} onBlur={() => setHover(null)} tabIndex={0}
                aria-label={`${it.label}: min ${it.min} h, average ${it.avg} h, max ${it.max} h per week`}>
                <rect x={0} y={r.y} width={width} height={ROW} className="viz-row-hit" />
                <text x={10} y={cy} className="viz-row-label" dominantBaseline="middle">{it.label}</text>
                <line x1={x(it.min)} x2={x(it.max)} y1={cy} y2={cy} stroke={color} strokeWidth="4" strokeLinecap="round" opacity="0.45" />
                <line x1={x(it.avg)} x2={x(it.avg)} y1={cy - 6} y2={cy + 6} stroke="var(--viz-ink)" strokeWidth="2" strokeLinecap="round" />
                <circle cx={x(it.min)} cy={cy} r="4" fill={color} stroke="var(--surface)" strokeWidth="2" />
                <circle cx={x(it.max)} cy={cy} r="4" fill={over ? 'var(--status-critical)' : color} stroke="var(--surface)" strokeWidth="2" />
                <text x={width - valueW + 10} y={cy} className="viz-row-value" dominantBaseline="middle">
                  {it.min === it.max ? `${it.max} h` : `${it.min}–${it.max} h`}{over ? ' ⚠' : ''}
                </text>
              </g>
            );
          })}
        </svg>
        {hover && (
          <Tooltip x={x(hover.max)} y={layout.find((r) => r.item === hover).y} width={width}>
            <div className="viz-tip-title">{hover.label} · {hover.group}</div>
            <div className="viz-tip-row"><strong>{hover.min} h</strong><span>lowest</span></div>
            <div className="viz-tip-row"><strong>{hover.avg} h</strong><span>average</span></div>
            <div className="viz-tip-row"><strong>{hover.max} h</strong><span>highest ({hover.maxWeek})</span></div>
            <div className="viz-tip-row"><strong>{hover.total} h</strong><span>in total ({hover.weeks} periods)</span></div>
            {cap != null && hover.overCap > 0 && <div className="viz-tip-row warn">⚠ {hover.overCap} week{hover.overCap > 1 ? 's' : ''} above {cap} h</div>}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

// ---------- stacked horizontal bars (absence per person) ----------
/** Value label of a bar: after the bar; inside the bar end when it doesn't fit there (long bars); else cut with … */
function RowValue({ text, x0, end, y, width }) {
  const cw = 7.2; // IBM Plex Mono 12px
  const need = text.length * cw;
  if (end + 6 + need <= width - 2) return <text x={end + 6} y={y} className="viz-row-value" dominantBaseline="middle">{text}</text>;
  if (end - x0 >= need + 14) return <text x={end - 7} y={y} className="viz-row-value is-inside" textAnchor="end" dominantBaseline="middle">{text}</text>;
  const room = Math.max(2, Math.floor((width - 2 - end - 6) / cw));
  return (
    <text x={end + 6} y={y} className="viz-row-value" dominantBaseline="middle">
      <title>{text}</title>{text.length > room ? `${text.slice(0, room - 1)}…` : text}
    </text>
  );
}

export function StackedBarChart({ chart }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null); // { item, key }
  const rows = groupRows(chart.items);
  const ROW = 26, HEAD = 26, AXIS = 24, BAR = 14, GAP = 2;
  const labelW = Math.min(160, Math.max(110, width * 0.22));
  const m = { l: labelW, r: 48 };
  const iw = width - m.l - m.r;
  const maxTotal = Math.max(1, ...chart.items.map((i) => i.total));
  const ticks = niceTicks(0, maxTotal, Math.min(5, Math.floor(iw / 70)));
  const xMax = Math.max(maxTotal, ticks[ticks.length - 1]);
  const x = (v) => m.l + (v / xMax) * iw;
  let yPos = 6;
  const layout = rows.map((r) => { const y0 = yPos; yPos += r.header ? HEAD : ROW; return { ...r, y: y0 }; });
  const H = yPos + AXIS;
  const keys = chart.keys.map((k) => ({ ...k, color: k.color ? `var(--${k.color})` : ABSENCE_COLOR[k.key] || 'var(--viz-4)' }));

  // last segment: square at the baseline, 4px rounded data-end
  const endPath = (x0, x1, y0, h) => {
    const r = Math.min(4, (x1 - x0) / 2, h / 2);
    return `M${x0},${y0}H${x1 - r}Q${x1},${y0} ${x1},${y0 + r}V${y0 + h - r}Q${x1},${y0 + h} ${x1 - r},${y0 + h}H${x0}Z`;
  };

  return (
    <div className="viz">
      <Legend items={keys.map((k) => ({ name: k.label, color: k.color }))} kind="rect" />
      <div className="viz-plot" ref={ref}>
        <svg width={width} height={H} role="img" aria-label={`Stacked bars: ${keys.map((k) => k.label).join(', ')} per row`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={4} y2={H - AXIS} className="viz-grid" />
              <text x={x(t)} y={H - 7} className="viz-tick" textAnchor="middle">{t}</text>
            </g>
          ))}
          <line x1={x(0)} x2={x(0)} y1={4} y2={H - AXIS} className="viz-baseline" />
          {layout.map((r) => {
            if (r.header) return <text key={`h-${r.header}`} x={0} y={r.y + 17} className="viz-group">{r.header}</text>;
            const it = r.item;
            const y0 = r.y + (ROW - BAR) / 2;
            const segs = keys.filter((k) => it.values[k.key] > 0);
            let acc = 0;
            return (
              <g key={`${it.group}-${it.label}`}>
                <text x={10} y={r.y + ROW / 2} className="viz-row-label" dominantBaseline="middle">{it.label}</text>
                {segs.map((k, si) => {
                  const v = it.values[k.key];
                  const x0 = x(acc) + (si > 0 ? GAP / 2 : 0);
                  acc += v;
                  const x1 = x(acc) - (si < segs.length - 1 ? GAP / 2 : 0);
                  const active = hover?.item === it && hover?.key === k.key;
                  const props = {
                    fill: k.color, className: `viz-seg ${active ? 'is-active' : ''}`, tabIndex: 0,
                    'aria-label': `${it.label}: ${it.valueText?.[k.key] ?? `${v} ${chart.unit || 'days'}`} ${k.label}`,
                    onPointerEnter: () => setHover({ item: it, key: k.key, x: x1, y: r.y }),
                    onPointerLeave: () => setHover(null),
                    onFocus: () => setHover({ item: it, key: k.key, x: x1, y: r.y }),
                    onBlur: () => setHover(null),
                  };
                  return si === segs.length - 1
                    ? <path key={k.key} d={endPath(x0, Math.max(x0 + 1, x1), y0, BAR)} {...props} />
                    : <rect key={k.key} x={x0} y={y0} width={Math.max(1, x1 - x0)} height={BAR} {...props} />;
                })}
                <RowValue text={String(it.valueLabel ?? it.total)} x0={x(0)} end={x(it.total)} y={r.y + ROW / 2} width={width} />
              </g>
            );
          })}
        </svg>
        {hover && (
          <Tooltip x={hover.x} y={hover.y} width={width}>
            <div className="viz-tip-title">{hover.item.title || hover.item.label}{hover.item.group ? ` · ${hover.item.group}` : ''}</div>
            {keys.filter((k) => !chart.hideZero || hover.item.values[k.key]).map((k) => (
              <div key={k.key} className={`viz-tip-row ${k.key === hover.key ? 'is-current' : ''}`}>
                <svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill={k.color} /></svg>
                <strong>{hover.item.valueText?.[k.key] ?? `${hover.item.values[k.key]} ${chart.unit || 'days'}`}</strong><span>{k.label}</span>
              </div>
            ))}
            {hover.item.tip?.length > 0 && (
              <dl className="viz-tip-kv">
                {hover.item.tip.map((t) => <React.Fragment key={t.label}><dt>{t.label}</dt><dd>{t.value}</dd></React.Fragment>)}
              </dl>
            )}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

// ---------- stacked columns (monthly absence trend) ----------
// Optional chart.beside = { label, color }: a second, half-width bar right of each column (items[].beside),
// e.g. Major Incident candidates proposed next to the Major Incidents declared.
export function ColumnChart({ chart }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 210;
  const m = { t: 18, r: 12, b: 28, l: 40 };
  const n = chart.items.length;
  const iw = width - m.l - m.r;
  const ih = H - m.t - m.b;
  const slot = iw / Math.max(1, n);
  const beside = chart.beside ? { ...chart.beside, color: `var(--${chart.beside.color || 'viz-1'})` } : null;
  const bw = beside ? Math.min(24, (slot * 0.62) / 1.5) : Math.min(24, slot * 0.55);
  const sw = bw / 2;
  const maxTotal = Math.max(1, ...chart.items.map((i) => Math.max(i.total, beside ? i.beside || 0 : 0)));
  const ticks = niceTicks(0, maxTotal, 4);
  const yMax = Math.max(maxTotal, ticks[ticks.length - 1]);
  const y = (v) => m.t + ih - (v / yMax) * ih;
  const keys = chart.keys.map((k) => ({ ...k, color: k.color ? `var(--${k.color})` : ABSENCE_COLOR[k.key] || 'var(--viz-4)' }));
  const GAP = 2;
  const legend = [...keys.map((k) => ({ name: k.label, color: k.color })), ...(beside ? [{ name: beside.label, color: beside.color }] : [])];
  // top segment: square at the baseline side, 4px rounded data-end on top
  const topPath = (x0, w, yTop, yBot) => {
    const r = Math.min(4, w / 2, (yBot - yTop) / 2);
    return `M${x0},${yBot}V${yTop + r}Q${x0},${yTop} ${x0 + r},${yTop}H${x0 + w - r}Q${x0 + w},${yTop} ${x0 + w},${yTop + r}V${yBot}Z`;
  };

  return (
    <div className="viz">
      <Legend items={legend} kind="rect" />
      <div className="viz-plot" ref={ref}>
        <svg width={width} height={H} role="img" aria-label={`Stacked columns per month: ${legend.map((k) => k.name).join(', ')}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} className={t === 0 ? 'viz-baseline' : 'viz-grid'} />
              <text x={m.l - 8} y={y(t)} className="viz-tick" textAnchor="end" dominantBaseline="middle">{t}</text>
            </g>
          ))}
          {chart.items.map((it, i) => {
            const sc = m.l + slot * i + slot / 2;
            // with a beside bar the pair (column + gap + half-width bar) is centred in the slot
            const x0 = beside ? sc - (bw + GAP + sw) / 2 : sc - bw / 2;
            const cx = x0 + bw / 2;
            const sv = beside ? it.beside || 0 : 0;
            const segs = keys.filter((k) => it.values[k.key] > 0);
            let acc = 0;
            const active = hover === i;
            return (
              <g key={it.label} className={`viz-col ${active ? 'is-active' : ''}`} tabIndex={0}
                aria-label={`${it.label}: ${keys.map((k) => `${it.values[k.key]} ${k.label.toLowerCase()}`).join(', ')} ${chart.unit || ''}${beside ? `; ${sv} ${beside.label.toLowerCase()}` : ''}`}
                onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
                <rect x={m.l + slot * i} y={m.t} width={slot} height={ih} className="viz-row-hit" />
                {segs.map((k, si) => {
                  const v = it.values[k.key];
                  const yBot = y(acc) - (si > 0 ? GAP / 2 : 0);
                  acc += v;
                  const yTop = y(acc) + (si < segs.length - 1 ? GAP / 2 : 0);
                  return si === segs.length - 1
                    ? <path key={k.key} d={topPath(x0, bw, Math.min(yTop, yBot - 1), yBot)} fill={k.color} />
                    : <rect key={k.key} x={x0} y={yTop} width={bw} height={Math.max(1, yBot - yTop)} fill={k.color} />;
                })}
                {sv > 0 && <path d={topPath(x0 + bw + GAP, sw, Math.min(y(sv), y(0) - 1), y(0))} fill={beside.color} />}
                {it.total > 0 && <text x={cx} y={y(it.total) - 6} className="viz-row-value" textAnchor="middle">{it.total}</text>}
                <text x={sc} y={H - 9} className="viz-tick" textAnchor="middle">{it.label}</text>
              </g>
            );
          })}
        </svg>
        {hover != null && (
          <Tooltip x={m.l + slot * hover + slot / 2} y={m.t} width={width}>
            <div className="viz-tip-title">{chart.items[hover].label}</div>
            {keys.map((k) => (
              <div key={k.key} className="viz-tip-row">
                <svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill={k.color} /></svg>
                <strong>{chart.items[hover].values[k.key]} {chart.unit || ''}</strong><span>{k.label}</span>
              </div>
            ))}
            {beside && (
              <div className="viz-tip-row">
                <svg width="10" height="10" aria-hidden="true"><rect x="2.5" width="5" height="10" rx="1.5" fill={beside.color} /></svg>
                <strong>{chart.items[hover].beside || 0}</strong><span>{beside.label}</span>
              </div>
            )}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

// ---------- horizontal bars (utilization per person) ----------
export function BarChart({ chart }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const rows = groupRows(chart.items);
  const ROW = 26, HEAD = 26, AXIS = 24, BAR = 14;
  const labelW = Math.min(160, Math.max(110, width * 0.22));
  const m = { l: labelW, r: 74 };
  const iw = width - m.l - m.r;
  const refs = chart.reference || [];
  const top = Math.max(100, ...chart.items.map((i) => i.value), chart.band?.to || 0);
  const xMax = Math.ceil((top + 5) / 20) * 20;
  const x = (v) => m.l + (Math.max(0, v) / xMax) * iw;
  const ticks = niceTicks(0, xMax, Math.min(6, Math.floor(iw / 60)));
  let yPos = 18;
  const layout = rows.map((r) => { const y0 = yPos; yPos += r.header ? HEAD : ROW; return { ...r, y: y0 }; });
  const H = yPos + AXIS;
  const unit = chart.unit === '%' ? '%' : ` ${chart.unit || ''}`;
  const barPath = (x0, x1, y0, h) => {
    const r = Math.min(4, (x1 - x0) / 2, h / 2);
    return `M${x0},${y0}H${x1 - r}Q${x1},${y0} ${x1},${y0 + r}V${y0 + h - r}Q${x1},${y0 + h} ${x1 - r},${y0 + h}H${x0}Z`;
  };

  return (
    <div className="viz">
      <div className="viz-legend">
        {chart.band && <span className="viz-legend-item"><svg width="14" height="10" aria-hidden="true"><rect width="14" height="10" rx="2" className="viz-band" /></svg>{chart.band.label}</span>}
        <span className="viz-legend-item"><span className="viz-flag">⚠</span>outside the amber range</span>
        <span className="viz-legend-item"><span className="viz-flag warn">▲</span>outside the target</span>
      </div>
      <div className="viz-plot" ref={ref}>
        <svg width={width} height={H} role="img" aria-label="Utilization per person">
          {chart.band && <rect x={x(chart.band.from)} y={10} width={Math.max(0, x(chart.band.to) - x(chart.band.from))} height={H - AXIS - 10} className="viz-band" />}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={10} y2={H - AXIS} className="viz-grid" />
              <text x={x(t)} y={H - 7} className="viz-tick" textAnchor="middle">{t}{unit}</text>
            </g>
          ))}
          <line x1={x(0)} x2={x(0)} y1={10} y2={H - AXIS} className="viz-baseline" />
          {refs.map((r) => (
            <g key={r.label}>
              <line x1={x(r.value)} x2={x(r.value)} y1={10} y2={H - AXIS} className="viz-ref" />
              <text x={x(r.value)} y={8} className="viz-ref-label" textAnchor="middle">{r.label}</text>
            </g>
          ))}
          {layout.map((r) => {
            if (r.header) return <text key={`h-${r.header}`} x={0} y={r.y + 17} className="viz-group">{r.header}</text>;
            const it = r.item;
            const y0 = r.y + (ROW - BAR) / 2;
            const active = hover === it;
            const mark = it.flag === 'bad' ? ' ⚠' : it.flag === 'warn' ? ' ▲' : '';
            return (
              <g key={`${it.group}-${it.label}`} className={`viz-row ${active ? 'is-active' : ''}`} tabIndex={0}
                aria-label={`${it.label}: ${it.value}${unit}. ${it.detail || ''}`}
                onPointerEnter={() => setHover(it)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(it)} onBlur={() => setHover(null)}>
                <rect x={0} y={r.y} width={width} height={ROW} className="viz-row-hit" />
                <text x={10} y={r.y + ROW / 2} className="viz-row-label" dominantBaseline="middle">{it.label}</text>
                {it.value > 0 && <path d={barPath(x(0), Math.max(x(0) + 2, x(it.value)), y0, BAR)} fill={seriesColor(it.group)} />}
                <text x={x(it.value) + 6} y={r.y + ROW / 2} className={`viz-row-value ${it.flag === 'bad' ? 'is-bad' : ''}`} dominantBaseline="middle">{it.value}{unit}{mark}</text>
              </g>
            );
          })}
        </svg>
        {hover && (
          <Tooltip x={x(hover.value)} y={layout.find((r) => r.item === hover).y} width={width}>
            <div className="viz-tip-title">{hover.label} · {hover.group}</div>
            <div className="viz-tip-row"><strong>{hover.value}{unit}</strong><span>utilization</span></div>
            {hover.detail && <div className="viz-tip-row"><span>{hover.detail}</span></div>}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

// ---------- pie (share of a whole: the year counters by OPS center) ----------
// A donut: one slice per part in the same colors as the KPI's columns (color follows the entity), a 2px surface gap
// between slices, the total in the middle; the legend carries name, count and share, so identity is never color alone.
export function PieChart({ chart }) {
  const [hover, setHover] = useState(null);
  const items = chart.items.filter((i) => i.value > 0).map((i) => ({ ...i, color: i.color ? `var(--${i.color})` : 'var(--viz-4)' }));
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!total) return <p className="muted small">{chart.empty || 'Nothing counted yet.'}</p>;
  const S = 168, R = 78, r0 = 48, c = S / 2;
  const pct = (v) => Math.round((v / total) * 100); // whole percent, like the facts list
  const pt = (a, rad) => [c + rad * Math.cos(a), c + rad * Math.sin(a)];
  let a0 = -Math.PI / 2;
  const slices = items.map((it) => {
    const a1 = a0 + (it.value / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const d = items.length === 1
      // a single part: a full ring (two half arcs)
      ? `M${c},${c - R}A${R},${R} 0 1 1 ${c},${c + R}A${R},${R} 0 1 1 ${c},${c - R}M${c},${c - r0}A${r0},${r0} 0 1 0 ${c},${c + r0}A${r0},${r0} 0 1 0 ${c},${c - r0}Z`
      : (() => { const [x1, y1] = pt(a0, R), [x2, y2] = pt(a1, R), [x3, y3] = pt(a1, r0), [x4, y4] = pt(a0, r0); return `M${x1},${y1}A${R},${R} 0 ${large} 1 ${x2},${y2}L${x3},${y3}A${r0},${r0} 0 ${large} 0 ${x4},${y4}Z`; })();
    const out = { ...it, d, mid: (a0 + a1) / 2 };
    a0 = a1;
    return out;
  });
  const active = hover != null ? slices[hover] : null;
  return (
    <div className="viz viz-pie">
      {chart.title && <h4 className="kpi-chart-title">{chart.title}</h4>}
      <div className="viz-pie-body">
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={`${chart.title || 'Share'}: ${items.map((i) => `${i.label} ${i.value} (${pct(i.value)}%)`).join(', ')}`}>
          {slices.map((s, i) => (
            <path key={s.key} d={s.d} fill={s.color} stroke="var(--surface)" strokeWidth="2" fillRule="evenodd"
              className={`viz-pie-slice${hover != null && hover !== i ? ' is-dim' : ''}`} tabIndex={0}
              aria-label={`${s.label}: ${s.value} (${pct(s.value)}%)`}
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          ))}
          <text x={c} y={c - 4} textAnchor="middle" className="viz-pie-total">{active ? `${pct(active.value)}%` : total}</text>
          <text x={c} y={c + 15} textAnchor="middle" className="viz-pie-caption">{active ? active.label : chart.unit || 'total'}</text>
        </svg>
        <ul className="viz-pie-legend">
          {slices.map((s, i) => (
            <li key={s.key} className={hover === i ? 'is-active' : ''} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill={s.color} /></svg>
              <span className="viz-pie-name">{s.label}</span>
              <strong>{pct(s.value)}%</strong>
              <span className="viz-pie-count">{s.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function KpiChart({ chart }) {
  if (!chart) return null;
  if (chart.kind === 'pie') return <PieChart chart={chart} />;
  if (chart.kind === 'line') return <LineChart chart={chart} />;
  if (chart.kind === 'range') return chart.items.length ? <RangeChart chart={chart} /> : <p className="muted small">No shifts in this period.</p>;
  if (chart.kind === 'columns') return <ColumnChart chart={chart} />;
  if (chart.kind === 'bars') return chart.items.length ? <BarChart chart={chart} /> : <p className="muted small">Nobody on the schedule this month.</p>;
  if (chart.kind === 'stacked') return chart.items.length ? <StackedBarChart chart={chart} /> : <p className="muted small">Nobody in scope.</p>;
  return null;
}
