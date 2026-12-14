'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import type { Chart as ChartInstance, ChartConfiguration, ChartDataset, Plugin } from 'chart.js';
import { Check, HelpCircle } from 'lucide-react';
import type { Annotation, Page } from '@/lib/types';
import { CATEGORY_COLOR } from '@/lib/types';
import { addDays, faCompact } from '@/lib/calc';
import { cx } from '@/components/ui';

// ------------------------------------------------------------------
// GSC Performance chart — exact port of Google Search Console
// (colors, dual axes, reversed position axis, custom tooltip,
//  vertical hover line, Daily/Weekly grouping, metric cards)
// ------------------------------------------------------------------
export const GSC_COLOR = {
  clicks: '#4285f4',
  impressions: '#5e35b1',
  ctr: '#00897b',
  position: '#e8710a',
} as const;

export type GSMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

export const METRICS_CONFIG: Record<GSMetric, {
  label: string; fullLabel: string; color: string; yAxisID: string; help: string;
}> = {
  clicks: {
    label: 'Clicks', fullLabel: 'Total clicks', color: GSC_COLOR.clicks, yAxisID: 'yClicks',
    help: 'Total clicks is how many times a user clicked through to your site. How this is counted depends on the search result type.',
  },
  impressions: {
    label: 'Impressions', fullLabel: 'Total impressions', color: GSC_COLOR.impressions, yAxisID: 'yImpressions',
    help: 'Total impressions is how many times a user saw a link to your site in search results.',
  },
  ctr: {
    label: 'CTR', fullLabel: 'Average CTR', color: GSC_COLOR.ctr, yAxisID: 'yCtr',
    help: 'Average click-through rate (CTR) is the percentage of impressions that resulted in a click.',
  },
  position: {
    label: 'Position', fullLabel: 'Average position', color: GSC_COLOR.position, yAxisID: 'yPosition',
    help: 'Average position is the average position of your site in search results, based on its highest position whenever it appeared.',
  },
};

export const GSMETRIC_ORDER: GSMetric[] = ['clicks', 'impressions', 'ctr', 'position'];

// Standard GSC compact formatting (en-US, like Search Console)
export function formatCompactNumber(num: number): string {
  if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return Math.round(num).toLocaleString('en-US');
}

export function formatExactNumber(num: number): string {
  return Math.round(num).toLocaleString('en-US');
}

// A single day (or week) of GSC data
export type GscPoint = {
  key: string;        // ISO date (first day of chunk for weekly)
  shortDate: string;  // e.g. "Dec 3"
  fullDate: string;   // e.g. "Tuesday, December 3, 2025"
  clicks: number;
  impressions: number;
  ctr: number;        // percent (0-100)
  position: number | null;
};

function enDateFmt(d: Date): { shortDate: string; fullDate: string } {
  return {
    shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    fullDate: d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
  };
}

// Aggregate real project pages into a daily GSC series
export function buildDailySeries(pages: Page[], from: string, to: string, scale = 1, posOffset = 0): GscPoint[] {
  const byDate = new Map<string, { c: number; i: number; wp: number }>();
  for (const p of pages) {
    for (const x of p.daily) {
      if (x.d >= from && x.d < to) {
        const cur = byDate.get(x.d) ?? { c: 0, i: 0, wp: 0 };
        cur.c += x.c; cur.i += x.i;
        if (x.p != null && x.i > 0) cur.wp += x.p * x.i;
        byDate.set(x.d, cur);
      }
    }
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => {
    const labels = enDateFmt(new Date(d + 'T00:00:00Z'));
    const clicks = Math.max(0, Math.round(v.c * scale));
    const impressions = Math.max(0, Math.round(v.i * scale));
    const rawPos = v.i > 0 && v.wp > 0 ? v.wp / v.i + posOffset : null;
    return {
      key: d,
      shortDate: labels.shortDate,
      fullDate: labels.fullDate,
      clicks,
      impressions,
      ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(1)) : 0,
      position: rawPos != null ? Number(Math.max(1.1, rawPos).toFixed(1)) : null,
    };
  });
}

// Exact GSC weekly grouping (chunks of 7 days)
export function weeklyGroupSeries(data: GscPoint[]): GscPoint[] {
  if (data.length <= 14) return data;
  const weekly: GscPoint[] = [];
  for (let i = 0; i < data.length; i += 7) {
    const chunk = data.slice(i, i + 7);
    const sumClicks = chunk.reduce((s, d) => s + d.clicks, 0);
    const sumImp = chunk.reduce((s, d) => s + d.impressions, 0);
    const posVals = chunk.filter((d) => d.position != null).map((d) => d.position as number);
    weekly.push({
      key: chunk[0].key,
      shortDate: chunk[0].shortDate,
      fullDate: `Week of ${chunk[0].shortDate} – ${chunk[chunk.length - 1].shortDate}`,
      clicks: sumClicks,
      impressions: sumImp,
      ctr: Number(((sumClicks / sumImp) * 100).toFixed(1)),
      position: posVals.length ? Number((posVals.reduce((s, x) => s + x, 0) / posVals.length).toFixed(1)) : null,
    });
  }
  return weekly;
}

// legacy daily aggregation (kept for compatibility)
export function dailyMetrics(pages: Page[], from: string, to: string): { d: string; c: number; i: number; ctr: number; pos: number | null }[] {
  const byDate = new Map<string, { c: number; i: number; wp: number }>();
  for (const p of pages) {
    for (const x of p.daily) {
      if (x.d >= from && x.d < to) {
        const cur = byDate.get(x.d) ?? { c: 0, i: 0, wp: 0 };
        cur.c += x.c; cur.i += x.i;
        if (x.p != null && x.i > 0) cur.wp += x.p * x.i;
        byDate.set(x.d, cur);
      }
    }
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({
    d, c: v.c, i: v.i, ctr: v.i > 0 ? v.c / v.i : 0, pos: v.i > 0 && v.wp > 0 ? v.wp / v.i : null,
  }));
}

// ------------------------------------------------------------------
// Chart.js plugins — vertical hover line + annotation markers
// ------------------------------------------------------------------
const verticalHoverLinePlugin: Plugin<'line'> = {
  id: 'verticalHoverLine',
  afterDatasetsDraw(chart) {
    const { ctx, tooltip, chartArea: { top, bottom } } = chart;
    if (tooltip && tooltip.getActiveElements().length) {
      const x = tooltip.getActiveElements()[0].element.x;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#bdc1c6';
      ctx.stroke();
      ctx.restore();
    }
  },
};

type AnnHit = { x: number; y: number; ann: Annotation };

function annPlugin(annotations: Annotation[], domain: string[], onAnnotationClick?: (a: Annotation) => void): Plugin<'line'> {
  return {
    id: 'annMarks',
    afterDatasetsDraw(chart) {
      if (!annotations.length) return;
      const { ctx, chartArea: { top, bottom }, scales } = chart;
      const xs = scales.x as unknown as { getPixelForValue: (v: number) => number };
      const marks = annotations
        .map((a) => {
          let idx = domain.indexOf(a.date);
          if (idx < 0) {
            const nearest = domain.findIndex((d) => d >= a.date);
            if (nearest < 0) return null;
            idx = nearest;
          }
          return { a, idx };
        })
        .filter(Boolean) as { a: Annotation; idx: number }[];
      if (!marks.length) { (chart as unknown as { $annHits?: AnnHit[] }).$annHits = []; return; }
      // اگر چند نشانگر روی روزهای مجاور افتادند، پله‌پله پایین‌تر می‌روند تا روی هم نیفتند
      const placed: { idx: number; tier: number }[] = [];
      for (const m of marks) {
        let tier = 0;
        for (const q of placed) {
          if (Math.abs(q.idx - m.idx) <= 1 && q.tier === tier) tier += 1;
        }
        placed.push({ idx: m.idx, tier });
      }
      const hits: AnnHit[] = [];
      marks.forEach(({ a, idx }, i) => {
        const tier = Math.min(placed[i].tier, 3);
        const x = xs.getPixelForValue(idx);
        if (!Number.isFinite(x)) return;
        const y = top + 15 + tier * 17;
        // خط‌چین راهنما از نشانگر تا پایین نمودار
        ctx.save();
        ctx.strokeStyle = CATEGORY_COLOR[a.category];
        ctx.globalAlpha = 0.45;
        ctx.setLineDash([2, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.restore();
        // نشانگر لوزی: زمینه سفید + قاب رنگ دسته — همیشه داخل ناحیه نمودار
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.shadowColor = 'rgba(60, 64, 67, 0.28)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.rect(-6.5, -6.5, 13, 13);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = CATEGORY_COLOR[a.category];
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
        hits.push({ x, y, ann: a });
      });
      (chart as unknown as { $annHits?: AnnHit[] }).$annHits = hits;
    },
    // کلیک دقیق روی خود نشانگر (نه فقط روی نقطه‌های داده)
    afterEvent(chart, args) {
      if (!onAnnotationClick) return;
      const evt = (args as unknown as { event?: { type: string; x: number; y: number } }).event;
      if (!evt || evt.type !== 'click') return;
      const hits = (chart as unknown as { $annHits?: AnnHit[] }).$annHits ?? [];
      for (const h of hits) {
        if (Math.abs(evt.x - h.x) <= 11 && Math.abs(evt.y - h.y) <= 11) {
          onAnnotationClick(h.ann);
          return;
        }
      }
    },
  };
}

// ------------------------------------------------------------------
// GscChartCard — 4 metric cards + Chart.js canvas + custom tooltip
// (exact GSC structure from the reference implementation)
// ------------------------------------------------------------------
type GscDataset = ChartDataset<'line'> & { metricKey?: GSMetric; isCompareSeries?: boolean };

export function GscChartCard({
  series, compareSeries = [], visible, onToggleMetric, grouping = 'day', onSetGrouping,
  annotations = [], showAnnotations = true, onAnnotationClick,
  height = 300, showMA = false, onNotify, compareLabels,
}: {
  series: GscPoint[];
  compareSeries?: GscPoint[];
  visible: GSMetric[];
  onToggleMetric: (m: GSMetric) => void;
  grouping?: 'day' | 'week';
  onSetGrouping?: (g: 'day' | 'week') => void;
  annotations?: Annotation[];
  showAnnotations?: boolean;
  onAnnotationClick?: (a: Annotation) => void;
  height?: number;
  showMA?: boolean;
  onNotify?: (msg: string) => void;
  compareLabels?: [string, string];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<ChartInstance | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipDateRef = useRef<HTMLDivElement>(null);
  const tooltipBodyRef = useRef<HTMLDivElement>(null);
  const [internalToast, setInternalToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((msg: string) => {
    if (onNotify) { onNotify(msg); return; }
    setInternalToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setInternalToast(null), 3000);
  }, [onNotify]);

  const hasCompare = compareSeries.length > 0;

  // totals for the 4 metric cards
  const totals = useMemo(() => {
    const calc = (arr: GscPoint[]) => {
      const clicks = arr.reduce((s, d) => s + d.clicks, 0);
      const imp = arr.reduce((s, d) => s + d.impressions, 0);
      const posVals = arr.filter((d) => d.position != null);
      return {
        clicks,
        imp,
        ctr: imp > 0 ? Number(((clicks / imp) * 100).toFixed(1)) : 0,
        pos: posVals.length ? Number((posVals.reduce((s, d) => s + (d.position as number), 0) / posVals.length).toFixed(1)) : 0,
      };
    };
    return { p: calc(series), c: compareSeries.length ? calc(compareSeries) : null };
  }, [series, compareSeries]);

  const domain = useMemo(() => series.map((d) => d.key), [series]);

  const toggle = (key: GSMetric) => {
    if (visible.includes(key) && visible.length === 1) {
      notify('At least one metric must remain selected.');
      return;
    }
    onToggleMetric(key);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const labels = series.map((d) => d.shortDate);
    const datasets: GscDataset[] = [];

    for (const key of GSMETRIC_ORDER) {
      const cfg = METRICS_CONFIG[key];
      if (visible.includes(key)) {
        datasets.push({
          label: cfg.label,
          metricKey: key,
          isCompareSeries: false,
          data: series.map((d) => d[key] ?? null),
          borderColor: cfg.color,
          backgroundColor: cfg.color,
          borderWidth: 2.2,
          tension: 0,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: cfg.color,
          pointHoverBorderColor: '#ffffff',
          pointHoverBorderWidth: 2,
          yAxisID: cfg.yAxisID,
          fill: false,
        });
        if (hasCompare) {
          datasets.push({
            label: `${cfg.label} (Compare)`,
            metricKey: key,
            isCompareSeries: true,
            data: compareSeries.map((d) => d[key] ?? null),
            borderColor: cfg.color,
            backgroundColor: cfg.color,
            borderWidth: 1.8,
            borderDash: [5, 4],
            tension: 0,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: '#ffffff',
            pointHoverBorderColor: cfg.color,
            pointHoverBorderWidth: 2,
            yAxisID: cfg.yAxisID,
            fill: false,
          });
        }
      }
    }

    // 7-day moving average on clicks (app feature — dashed gray)
    if (showMA && visible.includes('clicks') && series.length > 0) {
      const ma: (number | null)[] = [];
      for (let i = 0; i < series.length; i++) {
        let sum = 0, cnt = 0;
        for (let k = Math.max(0, i - 6); k <= i; k++) { sum += series[k].clicks; cnt++; }
        ma.push(sum / cnt);
      }
      datasets.push({
        label: 'Clicks (7-day avg)',
        data: ma,
        borderColor: '#5f6368',
        backgroundColor: '#5f6368',
        borderWidth: 1.5,
        borderDash: [5, 4],
        tension: 0,
        pointRadius: 0,
        pointHoverRadius: 0,
        yAxisID: 'yClicks',
        fill: false,
      });
    }

    const activeKeys = GSMETRIC_ORDER.filter((k) => visible.includes(k));
    const leftAxisKey = activeKeys[0] ?? null;
    const rightAxisKey = activeKeys[1] ?? null;

    const externalTooltip = (context: { chart: ChartInstance; tooltip: { opacity: number; dataPoints: { dataIndex: number }[]; caretX: number; caretY: number } }) => {
      const { chart, tooltip } = context;
      const tooltipEl = tooltipRef.current;
      if (!tooltipEl) return;
      if (tooltip.opacity === 0) {
        tooltipEl.classList.add('hidden');
        return;
      }
      const idx = tooltip.dataPoints[0]?.dataIndex;
      if (idx == null) return;
      const item1 = series[idx];
      const item2 = compareSeries[idx];
      if (!item1) return;

      if (tooltipDateRef.current) {
        tooltipDateRef.current.textContent = item2 ? `${item1.shortDate} vs ${item2.shortDate}` : item1.fullDate;
      }

      let rowsHtml = '';
      for (const key of GSMETRIC_ORDER) {
        const cfg = METRICS_CONFIG[key];
        if (!visible.includes(key)) continue;
        const fmt = (val: number | null | undefined): string => {
          if (val == null) return '—';
          if (key === 'clicks' || key === 'impressions') return formatExactNumber(val);
          if (key === 'ctr') return val + '%';
          return String(val);
        };
        const val1Str = fmt(item1[key]);
        const val2Str = item2 ? `<span class="text-[#5f6368] font-normal ml-1.5">(${fmt(item2[key])})</span>` : '';
        rowsHtml += `
          <div class="flex items-center justify-between gap-6">
            <div class="flex items-center gap-2 text-[#5f6368]">
              <span class="w-2.5 h-2.5 rounded-full inline-block" style="background-color: ${cfg.color}"></span>
              <span>${cfg.label}</span>
            </div>
            <div class="font-medium text-[#202124]">${val1Str}${val2Str}</div>
          </div>
        `;
      }
      if (tooltipBodyRef.current) tooltipBodyRef.current.innerHTML = rowsHtml;
      tooltipEl.classList.remove('hidden');

      const chartWidth = chart.width;
      const tooltipWidth = tooltipEl.offsetWidth || 230;
      let leftPos = tooltip.caretX + 16;
      if (leftPos + tooltipWidth > chartWidth) leftPos = tooltip.caretX - tooltipWidth - 16;
      if (leftPos < 10) leftPos = 10;
      tooltipEl.style.left = leftPos + 'px';
      tooltipEl.style.top = Math.max(12, Math.min(tooltip.caretY - 20, chart.height - tooltipEl.offsetHeight - 10)) + 'px';
    };

    const plugins: Plugin<'line'>[] = [verticalHoverLinePlugin];
    if (showAnnotations && annotations.length) plugins.push(annPlugin(annotations, domain, onAnnotationClick));

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: { labels, datasets: datasets as ChartDataset<'line'>[] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        onClick: (_e, els, chart) => {
          if (!onAnnotationClick || !els.length) return;
          const idx = els[0].index;
          const date = domain[idx];
          const target = annotations.find((a) => a.date === date);
          if (target) onAnnotationClick(target);
        },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false, external: externalTooltip as never },
        },
        scales: {
          x: {
            grid: { display: false, color: '#dadce0' },
            border: { color: '#dadce0' },
            ticks: {
              color: '#5f6368',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: window.innerWidth < 640 ? 5 : 9,
              padding: 8,
            },
          },
          yClicks: {
            type: 'linear',
            display: leftAxisKey === 'clicks' || rightAxisKey === 'clicks',
            position: leftAxisKey === 'clicks' ? 'left' : 'right',
            beginAtZero: true,
            border: { display: false },
            grid: { display: leftAxisKey === 'clicks', color: '#e8eaed', drawTicks: false },
            ticks: {
              color: '#4285f4',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxTicksLimit: 5,
              padding: 8,
              callback: (val) => formatCompactNumber(Number(val)),
            },
          },
          yImpressions: {
            type: 'linear',
            display: leftAxisKey === 'impressions' || rightAxisKey === 'impressions',
            position: leftAxisKey === 'impressions' ? 'left' : 'right',
            beginAtZero: true,
            border: { display: false },
            grid: { display: leftAxisKey === 'impressions', color: '#e8eaed', drawTicks: false },
            ticks: {
              color: '#5e35b1',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxTicksLimit: 5,
              padding: 8,
              callback: (val) => formatCompactNumber(Number(val)),
            },
          },
          yCtr: {
            type: 'linear',
            display: leftAxisKey === 'ctr' || rightAxisKey === 'ctr',
            position: leftAxisKey === 'ctr' ? 'left' : 'right',
            beginAtZero: true,
            border: { display: false },
            grid: { display: leftAxisKey === 'ctr', color: '#e8eaed', drawTicks: false },
            ticks: {
              color: '#00897b',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxTicksLimit: 5,
              padding: 8,
              callback: (val) => val + '%',
            },
          },
          yPosition: {
            type: 'linear',
            display: leftAxisKey === 'position' || rightAxisKey === 'position',
            position: leftAxisKey === 'position' ? 'left' : 'right',
            reverse: true,
            min: 1,
            border: { display: false },
            grid: { display: leftAxisKey === 'position', color: '#e8eaed', drawTicks: false },
            ticks: {
              color: '#e8710a',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxTicksLimit: 5,
              padding: 8,
            },
          },
        },
      },
      plugins,
    };

    chartRef.current = new Chart(ctx, config);

    const onResize = () => {
      const inst = chartRef.current;
      if (inst) {
        const xScale = inst.options.scales?.x as { ticks?: { maxTicksLimit?: number } } | undefined;
        if (xScale?.ticks) xScale.ticks.maxTicksLimit = window.innerWidth < 640 ? 5 : 9;
        inst.update('none');
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (tooltipRef.current) tooltipRef.current.classList.add('hidden');
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [series, compareSeries, visible, annotations, showAnnotations, onAnnotationClick, showMA, hasCompare, domain]);

  const cardVal = (key: GSMetric): string => {
    if (key === 'clicks') return formatCompactNumber(totals.p.clicks);
    if (key === 'impressions') return formatCompactNumber(totals.p.imp);
    if (key === 'ctr') return totals.p.ctr + '%';
    return String(totals.p.pos);
  };
  const cardCmp = (key: GSMetric): string | null => {
    if (!totals.c) return null;
    if (key === 'clicks') return `vs ${formatCompactNumber(totals.c.clicks)}`;
    if (key === 'impressions') return `vs ${formatCompactNumber(totals.c.imp)}`;
    if (key === 'ctr') return `vs ${totals.c.ctr}%`;
    return `vs ${totals.c.pos}`;
  };

  if (series.length === 0) {
    return <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-400" dir="rtl">داده‌ای برای نمایش نمودار موجود نیست.</div>;
  }

  return (
    <div className="w-full" dir="ltr">
      {/* 4 Metric Selector Cards — exact GSC */}
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {GSMETRIC_ORDER.map((key, i) => {
          const cfg = METRICS_CONFIG[key];
          const on = visible.includes(key);
          const cmp = cardCmp(key);
          return (
            <div
              key={key}
              onClick={() => toggle(key)}
              className={cx(
                'metric-tab p-4 sm:p-5',
                i === 0 && 'border-b lg:border-b-0 border-r border-[#dadce0]',
                i === 1 && 'border-b lg:border-b-0 lg:border-r border-[#dadce0]',
                i === 2 && 'border-r border-[#dadce0]',
                on ? 'text-white' : 'bg-white text-[#3c4043]',
              )}
              style={on ? { backgroundColor: cfg.color } : { backgroundColor: '#ffffff' }}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cx('gsc-checkbox', on && 'checked')}
                    style={on
                      ? { backgroundColor: 'rgba(255, 255, 255, 0.28)', borderColor: 'transparent' }
                      : { backgroundColor: 'transparent', borderColor: cfg.color }}
                  >
                    {on && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                  </span>
                  <span className={cx('text-xs sm:text-[13px] font-medium', on ? 'opacity-95' : 'text-[#5f6368]')}>
                    {cfg.fullLabel}
                  </span>
                </div>
                <span className="group relative" onClick={(e) => e.stopPropagation()}>
                  <HelpCircle className={cx('w-3.5 h-3.5', on ? 'opacity-75 hover:opacity-100' : 'text-[#5f6368] opacity-75 hover:opacity-100')} />
                  <span className="pointer-events-none hidden group-hover:block absolute right-0 top-5 w-56 p-2.5 bg-[#202124] text-white text-[11px] rounded shadow-lg z-40 leading-relaxed font-normal">
                    {cfg.help}
                  </span>
                </span>
              </div>
              <div className={cx('text-2xl sm:text-[32px] font-normal tracking-tight leading-tight', !on && 'text-[#202124]')}>
                {cardVal(key)}
              </div>
              {cmp && (
                <div className={cx('text-xs mt-1 font-normal', on ? 'opacity-90' : 'text-[#5f6368]')}>{cmp}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Chart Sub-header Controls (hint / compare legend + Daily-Weekly grouping) */}
      <div className="px-4 sm:px-6 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f6368]">
        <div className="flex items-center gap-4">
          {hasCompare ? (
            <>
              <span className="inline-flex items-center gap-2 text-[#202124] font-medium">
                <span className="w-4 h-0.5 bg-[#5f6368] inline-block" />
                <span className="persian-text">{compareLabels?.[0] ?? 'Current'}</span>
              </span>
              <span className="inline-flex items-center gap-2 text-[#5f6368]">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#5f6368] inline-block" />
                <span className="persian-text">{compareLabels?.[1] ?? 'Compare'}</span>
              </span>
            </>
          ) : (
            <span className="text-[#5f6368]">Hover over chart to inspect daily metrics</span>
          )}
        </div>
        {onSetGrouping && (
          <div className="flex items-center gap-2 ml-auto">
            <div className="inline-flex rounded border border-[#dadce0] overflow-hidden">
              <button
                onClick={() => onSetGrouping('day')}
                className={cx('px-2.5 py-1 transition', grouping === 'day' ? 'bg-[#e8f0fe] text-[#1967d2] font-medium' : 'bg-white text-[#5f6368] hover:bg-[#f1f3f4]')}
              >
                Daily
              </button>
              <button
                onClick={() => onSetGrouping('week')}
                className={cx('px-2.5 py-1 transition border-l border-[#dadce0]', grouping === 'week' ? 'bg-[#e8f0fe] text-[#1967d2] font-medium' : 'bg-white text-[#5f6368] hover:bg-[#f1f3f4]')}
              >
                Weekly
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Chart Canvas Container */}
      <div className="relative px-2 sm:px-6 pt-2 pb-5">
        <div className="relative w-full" style={{ height: `max(270px, ${height - 45}px)` }}>
          <canvas ref={canvasRef} />
        </div>
        <div ref={tooltipRef} className="gsc-tooltip hidden absolute p-3 text-xs" style={{ left: 0, top: 0 }}>
          <div ref={tooltipDateRef} className="font-medium text-[#202124] pb-2 mb-2 border-b border-[#e8eaed] text-[13px]" />
          <div ref={tooltipBodyRef} className="space-y-1.5" />
        </div>
      </div>

      {/* Internal snackbar toast (exact GSC) */}
      {internalToast && (
        <div className="fixed bottom-5 left-5 bg-[#323232] text-white text-xs sm:text-sm px-4 py-3 rounded shadow-lg z-50 flex items-center gap-2.5 animate-fade-up">
          <span>{internalToast}</span>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// GSCChart — the exact GSC performance chart, fed with real pages
// (drop-in replacement; same props as before)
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
  showMA?: boolean;
}) {
  const [visible, setVisible] = useState<GSMetric[]>(defaultVisible);
  const [grouping, setGrouping] = useState<'day' | 'week'>('day');

  const daily = useMemo(() => buildDailySeries(pages, addDays(today, -89), addDays(today, 1)), [pages, today]);
  const series = useMemo(() => (grouping === 'week' ? weeklyGroupSeries(daily) : daily), [daily, grouping]);

  return (
    <div className="gsc-card overflow-hidden">
      <GscChartCard
        series={series}
        visible={visible}
        onToggleMetric={(m) => setVisible((v) => (v.includes(m) ? v.filter((x) => x !== m) : [...v, m]))}
        grouping={grouping}
        onSetGrouping={setGrouping}
        annotations={annotations}
        showAnnotations={showAnnotations}
        onAnnotationClick={onAnnotationClick}
        height={height}
        showMA={showMA}
      />
    </div>
  );
}

// ------------------------------------------------------------------
// TrendChart — same exact GSC chart style, generic lines (group compare)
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<ChartInstance | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipDateRef = useRef<HTMLDivElement>(null);
  const tooltipBodyRef = useRef<HTMLDivElement>(null);

  const domain = lines[0]?.points.map((p) => p.d) ?? [];
  const labels = useMemo(
    () => domain.map((d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })),
    [domain],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!lines.length || !domain.length) return;

    const externalTooltip = (context: { chart: ChartInstance; tooltip: { opacity: number; dataPoints: { dataIndex: number }[]; caretX: number; caretY: number } }) => {
      const { chart, tooltip } = context;
      const tooltipEl = tooltipRef.current;
      if (!tooltipEl) return;
      if (tooltip.opacity === 0) {
        tooltipEl.classList.add('hidden');
        return;
      }
      const idx = tooltip.dataPoints[0]?.dataIndex;
      if (idx == null) return;
      const d = domain[idx];
      if (!d) return;
      if (tooltipDateRef.current) {
        tooltipDateRef.current.textContent = new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      }
      let rowsHtml = '';
      for (const l of lines) {
        const p = l.points[idx];
        if (!p) continue;
        rowsHtml += `
          <div class="flex items-center justify-between gap-6">
            <div class="flex items-center gap-2 text-[#5f6368]">
              <span class="w-2.5 h-2.5 rounded-full inline-block" style="background-color: ${l.color}"></span>
              <span>${l.name}</span>
            </div>
            <div class="font-medium text-[#202124]">${valueFmt(p.v)}</div>
          </div>
        `;
      }
      if (tooltipBodyRef.current) tooltipBodyRef.current.innerHTML = rowsHtml;
      tooltipEl.classList.remove('hidden');

      const chartWidth = chart.width;
      const tooltipWidth = tooltipEl.offsetWidth || 230;
      let leftPos = tooltip.caretX + 16;
      if (leftPos + tooltipWidth > chartWidth) leftPos = tooltip.caretX - tooltipWidth - 16;
      if (leftPos < 10) leftPos = 10;
      tooltipEl.style.left = leftPos + 'px';
      tooltipEl.style.top = Math.max(12, Math.min(tooltip.caretY - 20, chart.height - tooltipEl.offsetHeight - 10)) + 'px';
    };

    const plugins: Plugin<'line'>[] = [verticalHoverLinePlugin];
    if (showAnnotations && annotations.length) plugins.push(annPlugin(annotations, domain, onAnnotationClick));

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: {
        labels,
        datasets: lines.map((l) => ({
          label: l.name,
          data: l.points.map((p) => p.v),
          borderColor: l.color,
          backgroundColor: l.color,
          borderWidth: 2.2,
          borderDash: l.dashed ? [5, 4] : undefined,
          tension: 0,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: l.color,
          pointHoverBorderColor: '#ffffff',
          pointHoverBorderWidth: 2,
          fill: false,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        onClick: (_e, els) => {
          if (!onAnnotationClick || !els.length) return;
          const date = domain[els[0].index];
          const target = annotations.find((a) => a.date === date);
          if (target) onAnnotationClick(target);
        },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false, external: externalTooltip as never },
        },
        scales: {
          x: {
            grid: { display: false, color: '#dadce0' },
            border: { color: '#dadce0' },
            ticks: {
              color: '#5f6368',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: window.innerWidth < 640 ? 5 : 9,
              padding: 8,
            },
          },
          y: {
            beginAtZero: zeroBased,
            border: { display: false },
            grid: { color: '#e8eaed', drawTicks: false },
            ticks: {
              color: '#5f6368',
              font: { family: 'Roboto, sans-serif', size: 11 },
              maxTicksLimit: 5,
              padding: 8,
              callback: (val) => valueFmt(Number(val)),
            },
          },
        },
      },
      plugins,
    };

    chartRef.current = new Chart(ctx, config);
    const onResize = () => {
      const inst = chartRef.current;
      if (inst) {
        const xScale = inst.options.scales?.x as { ticks?: { maxTicksLimit?: number } } | undefined;
        if (xScale?.ticks) xScale.ticks.maxTicksLimit = window.innerWidth < 640 ? 5 : 9;
        inst.update('none');
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (tooltipRef.current) tooltipRef.current.classList.add('hidden');
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [lines, labels, domain, annotations, showAnnotations, onAnnotationClick, valueFmt, zeroBased]);

  if (!lines.length || !domain.length) {
    return <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-400" dir="rtl">داده‌ای برای نمایش نمودار موجود نیست.</div>;
  }

  return (
    <div className="relative w-full" dir="ltr">
      <div className="relative w-full" style={{ height }}>
        <canvas ref={canvasRef} />
      </div>
      <div ref={tooltipRef} className="gsc-tooltip hidden absolute p-3 text-xs" style={{ left: 0, top: 0 }}>
        <div ref={tooltipDateRef} className="font-medium text-[#202124] pb-2 mb-2 border-b border-[#e8eaed] text-[13px]" />
        <div ref={tooltipBodyRef} className="space-y-1.5" />
      </div>

      {/* legend */}
      {lines.length > 1 && (
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[11px] text-[#5f6368]" dir="rtl">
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
