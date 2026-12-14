'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Annotation, Page } from '@/lib/types';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '@/lib/types';
import { addDays, faCompact, faDate, faDateShortFmt, faNum, faPct } from '@/lib/calc';
import { cx } from '@/components/ui';

// ------------------------------------------------------------------
// GSC (Google Search Console) chart palette
// ------------------------------------------------------------------
export const GSC_COLOR = {
  clicks: '#1A73E8',
  impressions: '#A142F4',
  ctr: '#F9AB00',
  position: '#12B5CB',
} as const;

export type GSMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

const GSMETA: { id: GSMetric; label: string; color: string }[] = [
  { id: 'clicks', label: 'کلیک', color: GSC_COLOR.clicks },
  { id: 'impressions', label: 'ایمپرشن', color: GSC_COLOR.impressions },
  { id: 'ctr', label: 'CTR', color: GSC_COLOR.ctr },
  { id: 'position', label: 'میانگین پوزیشن', color: GSC_COLOR.position },
];

// daily aggregation of all four GSC metrics
export function dailyMetrics(pages: Page[], from: string, to: string): { d: string; c: number; i: number; ctr: number; pos: number | null }[] {
  const byDate = new Map<string, { c: number; i: number; wp: number }>();
  for (const p of pages) {
    for (const x of p.daily) {
      if (x.d >= from && x.d < to) {
        const cur = byDate.get(x.d) ?? { c: 0, i: 0, wp: 0 };
        cur.c += x.c;
        cur.i += x.i;
        if (x.p != null && x.i > 0) cur.wp += x.p * x.i;
        byDate.set(x.d, cur);
      }
    }
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({
    d, c: v.c, i: v.i, ctr: v.i > 0 ? v.c / v.i : 0, pos: v.i > 0 && v.wp > 0 ? v.wp / v.i : null,
  }));
}

// Catmull-Rom smoothing, control points clamped inside the plot area
function smoothPath(pts: { x: number; y: number }[], top: number, bottom: number): string {
  const nPts = pts.length;
  if (nPts === 0) return '';
  if (nPts === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (nPts === 2) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  const cl = (v: number) => Math.min(bottom, Math.max(top, v));
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < nPts - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(nPts - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = cl(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = cl(p2.y - (p3.y - p1.y) / 6);
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

// shared annotation markers (subtle feature layer over the GSC-style chart)
function annMarks(
  annotations: Annotation[], domain: string[], x: (i: number) => number,
  padT: number, height: number, padB: number, show: boolean,
  onAnnotationClick?: (a: Annotation) => void,
) {
  if (!show) return null;
  const n = domain.length;
  const domainStart = domain[0] ?? '';
  const domainEnd = domain[n - 1] ?? '';
  const marks = annotations
    .filter((a) => a.date >= domainStart && a.date <= domainEnd)
    .map((a) => {
      const idx = domain.indexOf(a.date);
      if (idx < 0) {
        const nearest = domain.findIndex((d) => d >= a.date);
        if (nearest < 0) return null;
        return { a, idx: nearest };
      }
      return { a, idx };
    })
    .filter(Boolean) as { a: Annotation; idx: number }[];
  const placed: { a: Annotation; idx: number; tier: number }[] = [];
  for (const m of marks) {
    let tier = 0;
    for (const q of placed) {
      if (Math.abs(q.idx - m.idx) <= 1 && q.tier === tier) tier += 1;
    }
    placed.push({ ...m, tier });
  }
  return placed.map(({ a, idx, tier }) => (
    <g
      key={a.id}
      style={{ cursor: onAnnotationClick ? 'pointer' : 'default' }}
      onClick={() => onAnnotationClick?.(a)}
    >
      <line x1={x(idx)} x2={x(idx)} y1={padT - 8 - tier * 13} y2={height - padB} stroke={CATEGORY_COLOR[a.category]} strokeWidth={1} strokeDasharray="2 3" opacity={0.55} />
      <rect x={x(idx) - 5.5} y={padT - 16 - tier * 13} width={11} height={11} transform={`rotate(45 ${x(idx)} ${padT - 10.5 - tier * 13})`} fill="#fff" stroke={CATEGORY_COLOR[a.category]} strokeWidth={1.8} />
      <title>{`${faDate(a.date)} — ${CATEGORY_LABEL[a.category]}: ${a.note}`}</title>
    </g>
  ));
}

function niceStep(range: number): number {
  const raw = Math.max(range, 1e-9) / 4;
  const exp = Math.floor(Math.log10(raw));
  const base = Math.pow(10, exp);
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (raw <= m * base) return m * base;
  }
  return 10 * base;
}

// ------------------------------------------------------------------
// GSCChart — replica of the Google Search Console performance chart
// ------------------------------------------------------------------
export function GSCChart({
  pages, today, annotations = [], showAnnotations = true, onAnnotationClick,
  height = 300, defaultVisible = ['clicks', 'impressions'], showMA = false,
}: {
  pages: Page[];
  today: string;
  annotations?: Annotation[];
  showAnnotations?: boolean;
  onAnnotationClick?: (a: Annotation) => void;
  height?: number;
  defaultVisible?: GSMetric[];
  showMA?: boolean; // میانگین متحرک ۷روزه روی کلیک (§۱.۲ — پیش‌فرض روشن در داشبورد گروه)
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<{ x: number; idx: number } | null>(null);
  const [visible, setVisible] = useState<GSMetric[]>(defaultVisible);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const series = useMemo(() => dailyMetrics(pages, addDays(today, -89), addDays(today, 1)), [pages, today]);
  const totals = useMemo(() => {
    let c = 0, i = 0, wp = 0, iw = 0;
    for (const s of series) {
      c += s.c;
      i += s.i;
      if (s.pos != null) { wp += s.pos * s.i; iw += s.i; }
    }
    return { c, i, ctr: i > 0 ? c / i : 0, pos: iw > 0 ? wp / iw : null };
  }, [series]);

  const toggle = (m: GSMetric) => {
    setVisible((v) => (v.includes(m) ? (v.length > 1 ? v.filter((x) => x !== m) : v) : [...GSMETA.map((g) => g.id)].includes(m) ? [...v, m] : v));
  };

  const n = series.length;
  const countVisible = visible.includes('clicks') || visible.includes('impressions');
  const ctrVisible = visible.includes('ctr');
  const posVisible = visible.includes('position');

  const maxCount = Math.max(1, ...series.map((s) => Math.max(visible.includes('clicks') ? s.c : 0, visible.includes('impressions') ? s.i : 0)));
  const maxCtr = Math.max(0.001, ...series.map((s) => (ctrVisible ? s.ctr : 0)));
  const maxPos = Math.max(1, ...series.map((s) => (posVisible ? (s.pos ?? 0) : 0)));

  const countStep = niceStep(maxCount); const countMax = countStep * 4;
  const ctrStep = niceStep(maxCtr); const ctrMax = ctrStep * 4;
  const posStep = niceStep(maxPos); const posMax = posStep * 4;

  const leftKind: 'count' | 'ctr' | 'pos' | null = countVisible ? 'count' : ctrVisible ? 'ctr' : posVisible ? 'pos' : null;
  let rightKind: 'ctr' | 'pos' | null = null;
  if (leftKind === 'count') rightKind = ctrVisible ? 'ctr' : posVisible ? 'pos' : null;
  else if (leftKind === 'ctr') rightKind = posVisible ? 'pos' : null;

  const padT = 24, padB = 26;
  const padL = leftKind ? 44 : 10;
  const padR = rightKind ? 44 : 10;
  const iw = Math.max(10, width - padL - padR);
  const ih = height - padT - padB;
  const x = (idx: number) => padL + (n <= 1 ? iw / 2 : (idx / (n - 1)) * iw);

  const yCount = (v: number) => padT + ih - (v / countMax) * ih;
  const yCtr = (v: number) => padT + ih - (v / ctrMax) * ih;
  const yPos = (v: number) => padT + (Math.min(v, posMax) / posMax) * ih; // inverted: lower position plots higher

  const gridY = (k: number) => padT + (ih * k) / 4;
  const axisLabel = (kind: 'count' | 'ctr' | 'pos', k: number) => {
    if (kind === 'count') { const v = countMax * (1 - k / 4); return v >= 1000 ? faCompact(v) : faNum(Math.round(v)); }
    if (kind === 'ctr') { const v = ctrMax * (1 - k / 4); return faPct(v); }
    return faNum(Math.round(posMax * (k / 4)));
  };

  const linePts = (m: GSMetric): { x: number; y: number }[] => {
    if (m === 'clicks') return series.map((s, i) => ({ x: x(i), y: yCount(s.c) }));
    if (m === 'impressions') return series.map((s, i) => ({ x: x(i), y: yCount(s.i) }));
    if (m === 'ctr') return series.map((s, i) => ({ x: x(i), y: yCtr(s.ctr) }));
    return series.map((s, i) => ({ x: x(i), y: s.pos != null ? yPos(s.pos) : NaN })).filter((p) => !Number.isNaN(p.y));
  };
  const yAt = (m: GSMetric, idx: number): number | null => {
    const s = series[idx];
    if (!s) return null;
    if (m === 'clicks') return yCount(s.c);
    if (m === 'impressions') return yCount(s.i);
    if (m === 'ctr') return yCtr(s.ctr);
    return s.pos != null ? yPos(s.pos) : null;
  };

  const xLabelIdx = [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => Math.round(f * (n - 1))).filter((v, i, a) => v >= 0 && v < n && a.indexOf(v) === i);
  const lastIdx = xLabelIdx[xLabelIdx.length - 1];
  const xLabelPos = (idx: number): { x: number; anchor: 'start' | 'middle' | 'end' } => {
    if (idx === 0) return { x: padL + 2, anchor: 'start' };
    if (idx === lastIdx) return { x: width - padR - 2, anchor: 'end' };
    return { x: x(idx), anchor: 'middle' };
  };

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const idx = Math.round(((px - padL) / (iw || 1)) * (n - 1));
    if (idx < 0 || idx >= n) { setHover(null); return; }
    setHover({ x: x(idx), idx });
  };

  const domain = series.map((s) => s.d);
  const hoverDate = hover ? domain[hover.idx] : null;
  const nearestAnns = hover && hoverDate ? annotations.filter((a) => a.date === hoverDate) : [];
  const totalLabel = (m: GSMetric): string => {
    if (m === 'clicks') return faCompact(totals.c);
    if (m === 'impressions') return faCompact(totals.i);
    if (m === 'ctr') return faPct(totals.ctr);
    return totals.pos != null ? faNum(totals.pos, 1) : '—';
  };

  if (n === 0) {
    return <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-400" dir="rtl">داده‌ای برای نمایش نمودار موجود نیست.</div>;
  }

  return (
    <div className="w-full" ref={wrapRef}>
      {/* metric toggle cards — GSC header */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4" dir="rtl">
        {GSMETA.map((m) => {
          const on = visible.includes(m.id);
          return (
            <button
              key={m.id}
              onClick={() => toggle(m.id)}
              className={cx(
                'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start transition-colors',
                on ? '' : 'border-transparent bg-transparent',
              )}
              style={on ? { background: `${m.color}0d`, borderColor: `${m.color}3d` } : undefined}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="inline-block h-2 w-2 shrink-0 rounded-[2px]" style={{ background: on ? m.color : '#BDC1C6' }} />
                <span className={cx('truncate text-[11px] font-bold', on ? '' : 'text-[#5F6368]')} style={on ? { color: m.color } : undefined}>{m.label}</span>
              </span>
              <span className={cx('shrink-0 text-sm font-extrabold tabular-nums', on ? '' : 'text-[#9AA0A6]')} style={on ? { color: m.color } : undefined}>
                {totalLabel(m.id)}
              </span>
            </button>
          );
        })}
      </div>

      {/* chart — GSC style */}
      <div className="relative w-full" dir="ltr">
        <svg
          width="100%" height={height} viewBox={`0 0 ${width} ${height}`}
          onMouseMove={onMove} onMouseLeave={() => setHover(null)}
          style={{ fontFamily: 'inherit', display: 'block' }}
        >
          {/* horizontal gridlines + axis labels */}
          {[0, 1, 2, 3, 4].map((k) => (
            <g key={k}>
              <line x1={padL} x2={width - padR} y1={gridY(k)} y2={gridY(k)} stroke="#E8EAED" strokeWidth={1} />
              {leftKind && (
                <text x={padL - 6} y={gridY(k) + 3.5} textAnchor="end" fontSize={10} fill="#70757A">{axisLabel(leftKind, k)}</text>
              )}
              {rightKind && (
                <text x={width - padR + 6} y={gridY(k) + 3.5} textAnchor="start" fontSize={10} fill="#70757A">{axisLabel(rightKind, k)}</text>
              )}
            </g>
          ))}

          {/* x labels */}
          {xLabelIdx.map((idx) => {
            const pos = xLabelPos(idx);
            return (
              <text key={idx} x={pos.x} y={height - 8} textAnchor={pos.anchor} fontSize={10} fill="#70757A" style={{ direction: 'ltr' }}>
                {domain[idx] ? faDateShortFmt(domain[idx]) : ''}
              </text>
            );
          })}

          {/* metric lines */}
          {GSMETA.filter((m) => visible.includes(m.id)).map((m) => (
            <path
              key={m.id}
              d={smoothPath(linePts(m.id), padT, padT + ih)}
              fill="none"
              stroke={m.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* میانگین متحرک ۷روزه کلیک (§۱.۲) — خط‌چین، فقط وقتی کلیک روشن است */}
          {showMA && visible.includes('clicks') && (() => {
            const pts: { x: number; y: number }[] = [];
            for (let i = 0; i < n; i++) {
              let sum = 0, cnt = 0;
              for (let k = Math.max(0, i - 6); k <= i; k++) { sum += series[k].c; cnt++; }
              pts.push({ x: x(i), y: yCount(sum / cnt) });
            }
            return (
              <path
                d={smoothPath(pts, padT, padT + ih)}
                fill="none"
                stroke="#5F6368"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                strokeLinecap="round"
                opacity={0.9}
              />
            );
          })()}

          {/* annotations */}
          {annMarks(annotations, domain, x, padT, height, padB, showAnnotations, onAnnotationClick)}

          {/* hover guide + dots */}
          {hover && (
            <g pointerEvents="none">
              <line x1={hover.x} x2={hover.x} y1={padT - 6} y2={height - padB} stroke="#BDC1C6" strokeWidth={1.5} />
              {GSMETA.filter((m) => visible.includes(m.id)).map((m) => {
                const y = yAt(m.id, hover.idx);
                if (y == null) return null;
                return <circle key={m.id} cx={hover.x} cy={y} r={3.5} fill="#fff" stroke={m.color} strokeWidth={2} />;
              })}
            </g>
          )}
        </svg>

        {/* GSC-style tooltip */}
        {hover && hoverDate && (
          <div
            className="pointer-events-none absolute top-1.5 z-10 min-w-[168px] rounded-lg border border-[#E8EAED] bg-white px-3 py-2 text-[11px] shadow-lg"
            style={{ left: hover.x + 12 > width - 190 ? hover.x - 195 : hover.x + 12 }}
            dir="rtl"
          >
            <p className="mb-1.5 text-[12px] font-bold text-[#202124]">{faDate(hoverDate)}</p>
            {GSMETA.filter((m) => visible.includes(m.id)).map((m) => {
              const s = series[hover.idx];
              const v = m.id === 'clicks' ? faNum(Math.round(s.c))
                : m.id === 'impressions' ? faNum(Math.round(s.i))
                  : m.id === 'ctr' ? faPct(s.ctr)
                    : s.pos != null ? faNum(s.pos, 1) : '—';
              return (
                <div key={m.id} className="flex items-center justify-between gap-4 py-0.5 text-[#5F6368]">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: m.color }} />
                    {m.label}
                  </span>
                  <span className="font-bold tabular-nums text-[#202124]">{v}</span>
                </div>
              );
            })}
            {nearestAnns.length > 0 && (
              <div className="mt-1.5 border-t border-[#E8EAED] pt-1.5">
                {nearestAnns.map((a) => (
                  <p key={a.id} className="flex items-center gap-1.5 text-[10px] font-semibold" style={{ color: CATEGORY_COLOR[a.category] }}>
                    <span className="inline-block h-2 w-2 rotate-45 border border-current bg-white" />
                    {CATEGORY_LABEL[a.category]}: {a.note.slice(0, 46)}{a.note.length > 46 ? '…' : ''}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// TrendChart — same GSC visual style, generic lines (e.g. group compare)
// ------------------------------------------------------------------
export type ChartLine = { name: string; color: string; points: { d: string; v: number }[]; dashed?: boolean };

type Props = {
  lines: ChartLine[];
  annotations?: Annotation[];
  showAnnotations?: boolean;
  height?: number;
  valueFmt?: (n: number) => string;
  onAnnotationClick?: (a: Annotation) => void;
  zeroBased?: boolean;
};

export function TrendChart({ lines, annotations = [], showAnnotations = true, height = 230, valueFmt = faCompact, onAnnotationClick, zeroBased = true }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<{ x: number; idx: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const domain = lines[0]?.points.map((p) => p.d) ?? [];
  const n = domain.length;
  const padL = 46, padR = 12, padT = 24, padB = 26;
  const iw = Math.max(10, width - padL - padR);
  const ih = height - padT - padB;

  const allVals = lines.flatMap((l) => l.points.map((p) => p.v));
  const maxV = Math.max(1, ...allVals);
  const minV = zeroBased ? 0 : Math.min(...allVals, 0);
  const y = (v: number) => padT + ih - ((v - minV) / (maxV - minV || 1)) * ih;
  const x = (idx: number) => padL + (n <= 1 ? iw / 2 : (idx / (n - 1)) * iw);

  const gridCount = 4;
  const gridVals = Array.from({ length: gridCount + 1 }, (_, k) => minV + ((maxV - minV) / gridCount) * k);
  const xLabelIdx = [0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75), n - 1].filter((v, i, a) => v >= 0 && v < n && a.indexOf(v) === i);
  const lastIdx = xLabelIdx[xLabelIdx.length - 1];
  const xLabelPos = (idx: number): { x: number; anchor: string } => {
    if (idx === 0) return { x: padL + 2, anchor: 'start' };
    if (idx === lastIdx) return { x: width - padR - 2, anchor: 'end' };
    return { x: x(idx), anchor: 'middle' };
  };

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const idx = Math.round(((px - padL) / (iw || 1)) * (n - 1));
    if (idx < 0 || idx >= n) { setHover(null); return; }
    setHover({ x: x(idx), idx });
  };

  const hoverDate = hover ? domain[hover.idx] : null;
  const nearestAnns = hover && hoverDate ? annotations.filter((a) => a.date === hoverDate) : [];

  return (
    <div className="relative w-full" dir="ltr" ref={wrapRef}>
      <svg
        width="100%" height={height} viewBox={`0 0 ${width} ${height}`}
        onMouseMove={onMove} onMouseLeave={() => setHover(null)}
        style={{ fontFamily: 'inherit', display: 'block' }}
      >
        {/* grid — GSC style: solid light gray */}
        {gridVals.map((v, i) => (
          <g key={i}>
            <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} stroke="#E8EAED" strokeWidth={1} />
            <text x={padL - 6} y={y(v) + 3.5} textAnchor="end" fontSize={10} fill="#70757A" style={{ direction: 'rtl' }}>
              {valueFmt(v)}
            </text>
          </g>
        ))}

        {/* x labels */}
        {xLabelIdx.map((idx) => {
          const pos = xLabelPos(idx);
          return (
            <text key={idx} x={pos.x} y={height - 8} textAnchor={pos.anchor as 'start' | 'middle' | 'end'} fontSize={10} fill="#70757A" style={{ direction: 'rtl' }}>
              {domain[idx] ? faDateShortFmt(domain[idx]) : ''}
            </text>
          );
        })}

        {/* lines — smooth, GSC style, no area fill */}
        {lines.map((l) => {
          const pts = l.points.map((p, i) => ({ x: x(i), y: y(p.v) }));
          return (
            <path
              key={l.name}
              d={smoothPath(pts, padT, padT + ih)}
              fill="none"
              stroke={l.color}
              strokeWidth={2}
              strokeDasharray={l.dashed ? '6 4' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* annotations */}
        {annMarks(annotations, domain, x, padT, height, padB, showAnnotations, onAnnotationClick)}

        {/* hover guide + dots */}
        {hover && (
          <g pointerEvents="none">
            <line x1={hover.x} x2={hover.x} y1={padT - 6} y2={height - padB} stroke="#BDC1C6" strokeWidth={1.5} />
            {lines.map((l) => l.points[hover.idx] && (
              <circle key={l.name} cx={hover.x} cy={y(l.points[hover.idx].v)} r={3.5} fill="#fff" stroke={l.color} strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>

      {/* tooltip — GSC style */}
      {hover && hoverDate && (
        <div
          className="pointer-events-none absolute top-1.5 z-10 min-w-[150px] rounded-lg border border-[#E8EAED] bg-white px-3 py-2 text-[11px] shadow-lg"
          style={{ left: hover.x + 12 > width - 170 ? hover.x - 175 : hover.x + 12 }}
          dir="rtl"
        >
          <p className="mb-1.5 text-[12px] font-bold text-[#202124]">{faDate(hoverDate)}</p>
          {lines.map((l) => (
            <div key={l.name} className="flex items-center justify-between gap-3 py-0.5 text-[#5F6368]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: l.color }} />
                {l.name}
              </span>
              <span className="font-bold tabular-nums text-[#202124]">{valueFmt(l.points[hover.idx]?.v ?? 0)}</span>
            </div>
          ))}
          {nearestAnns.length > 0 && (
            <div className="mt-1.5 border-t border-[#E8EAED] pt-1.5">
              {nearestAnns.map((a) => (
                <p key={a.id} className="flex items-center gap-1.5 text-[10px] font-semibold" style={{ color: CATEGORY_COLOR[a.category] }}>
                  <span className="inline-block h-2 w-2 rotate-45 border border-current bg-white" />
                  {CATEGORY_LABEL[a.category]}: {a.note.slice(0, 46)}{a.note.length > 46 ? '…' : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* legend */}
      {lines.length > 1 && (
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11px] text-[#5F6368]" dir="rtl">
          {lines.map((l) => (
            <span key={l.name} className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: l.color }} />
              {l.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// series helpers
// ------------------------------------------------------------------
export function clicksSeries(pages: Page[], from: string, to: string): { d: string; v: number }[] {
  const byDate = new Map<string, number>();
  for (const p of pages) {
    for (const x of p.daily) {
      if (x.d >= from && x.d < to) byDate.set(x.d, (byDate.get(x.d) ?? 0) + x.c);
    }
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ d, v }));
}

export function metricSeries(pages: Page[], metric: 'c' | 'i', from: string, to: string): { d: string; v: number }[] {
  const byDate = new Map<string, number>();
  for (const p of pages) {
    for (const x of p.daily) {
      if (x.d >= from && x.d < to) byDate.set(x.d, (byDate.get(x.d) ?? 0) + x[metric]);
    }
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ d, v }));
}

export function avgPosSeries(pages: Page[], from: string, to: string): { d: string; v: number }[] {
  const byDate = new Map<string, { w: number; p: number }>();
  for (const pg of pages) {
    for (const x of pg.daily) {
      if (x.d >= from && x.d < to && x.p != null && x.i > 0) {
        const cur = byDate.get(x.d) ?? { w: 0, p: 0 };
        cur.w += x.i; cur.p += x.p * x.i;
        byDate.set(x.d, cur);
      }
    }
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ d, v: v.w ? v.p / v.w : 0 }));
}
