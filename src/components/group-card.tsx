'use client';

// =========================================================================
// کارت گروه — نمایش غنی وضعیت هر گروه (کلیک، روند ۲۸روزه، آمار کلی)
// در «خلاصه امروز» و صفحه «گروه‌بندی صفحات» با همین ظاهر استفاده می‌شود.
// اگر تعداد گروه‌ها بیش از ۱۲ باشد، ادامه کارت‌ها با افکت فید و «نمایش بیشتر» باز می‌شود.
// =========================================================================

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Globe, Pencil, Trash2 } from 'lucide-react';
import type { Group } from '@/lib/types';
import { aggregate, faNum, faPct, windowPair, addDays, dataEnd, deltaView, pageAgg } from '@/lib/calc';
import { groupPages } from '@/lib/smart';
import { clicksSeries } from '@/components/charts';
import { DeltaV, ShowMore, cx } from '@/components/ui';
import type { useProject } from '@/lib/store';

// ------------------------------------------------------------------
// اسپارک‌لاین ۲۸ روزه کلیک گروه — خط + ناحیه گرادیانی + نقطه پایان
// ------------------------------------------------------------------
function GroupSpark({ points, color }: { points: { d: string; v: number }[]; color: string }) {
  const rid = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (points.length < 2) return <div className="h-[44px]" />;
  const w = 260;
  const h = 44;
  const max = Math.max(...points.map((p) => p.v), 1);
  const min = Math.min(...points.map((p) => p.v), 0);
  const span = max - min || 1;
  const xy = points.map((p, i) => [
    (i / (points.length - 1)) * w,
    h - 4 - ((p.v - min) / span) * (h - 10),
  ] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} ${w},${h} 0,${h}`;
  const [ex, ey] = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[44px] w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`gs-${rid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#gs-${rid})`} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={ex} cy={ey} r="2.8" fill={color} />
    </svg>
  );
}

// ------------------------------------------------------------------
// کارت گروه
// ------------------------------------------------------------------
export function GroupCard({
  project, group, today, period, onEdit, onDelete,
}: {
  project: NonNullable<ReturnType<typeof useProject>>;
  group: Group;
  today: string;
  period: 7 | 28 | 90;
  onEdit?: (g: Group) => void;
  onDelete?: (g: Group) => void;
}) {
  const { cur, prev } = windowPair(period, today);
  const E = dataEnd(today);
  const pages = groupPages(project, group, today);
  const a = aggregate(pages, cur[0], cur[1]);
  const b = aggregate(pages, prev[0], prev[1]);
  const color = group.color ?? '#64748b';
  const activePages = pages.filter((p) => pageAgg(p, cur[0], cur[1]).impressions >= 1).length;
  const spark = clicksSeries(pages, addDays(E, -27), addDays(E, 1));

  return (
    <div
      data-group-card
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-12px_rgba(15,23,42,0.22)]"
      style={{ borderColor: undefined }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = `${color}88`; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = ''; }}
    >
      {/* نوار گرادیانی بالای کارت با رنگ گروه */}
      <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${color}, ${color}55 65%, ${color}18)` }} />

      <Link href={`/groups/${group.id}`} className="flex flex-1 flex-col p-4">
        {/* سربرگ: نام + نوع */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-full ring-2" style={{ background: color, boxShadow: `0 0 0 3px ${color}22` }} />
              <span className="truncate text-[15px] font-extrabold text-slate-900 transition-colors group-hover:text-emerald-700">{group.name}</span>
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-bold text-slate-500">
                {group.kind === 'rule' ? 'قانون‌محور' : 'دستی'}
              </span>
              {group.wpSynced && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-teal-50 px-1.5 py-0.5 font-bold text-teal-600">
                  <Globe className="h-2.5 w-2.5" /> سینک وردپرس
                </span>
              )}
              {group.kind === 'rule' && group.rule && (
                <span className="truncate font-mono" dir="ltr">«{group.rule}»</span>
              )}
            </span>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-slate-300 transition-colors group-hover:text-emerald-600">
            <ArrowLeft className="h-4 w-4" />
          </span>
        </div>

        {/* کلیک دوره + دلتا */}
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold text-slate-400">کلیک ({faNum(period)} روز)</p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-[26px] font-extrabold leading-none tabular-nums text-slate-900">{faNum(a.clicks)}</span>
              <DeltaV view={deltaView(a.clicks, b.clicks)} />
            </div>
          </div>
          <div className="text-end">
            <p className="text-[10px] font-bold text-slate-400">صفحات</p>
            <p className="mt-0.5 text-[15px] font-extrabold leading-none tabular-nums text-slate-700">
              {faNum(pages.length)}
              <span className="text-[10px] font-bold text-slate-400"> ({faNum(activePages)} فعال)</span>
            </p>
          </div>
        </div>

        {/* روند ۲۸ روزه */}
        <div className="mt-2.5 -mx-1">
          <GroupSpark points={spark} color={color} />
        </div>

        {/* آمار کلی */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-3 text-center">
          <div className="rounded-lg bg-slate-50/80 px-1 py-1.5">
            <p className="text-[9px] font-bold text-slate-400">ایمپرشن</p>
            <p className="mt-0.5 text-[12px] font-extrabold tabular-nums text-slate-700">{faNum(a.impressions)}</p>
          </div>
          <div className="rounded-lg bg-slate-50/80 px-1 py-1.5">
            <p className="text-[9px] font-bold text-slate-400">CTR</p>
            <p className="mt-0.5 text-[12px] font-extrabold tabular-nums text-slate-700">{faPct(a.ctr)}</p>
          </div>
          <div className="rounded-lg bg-slate-50/80 px-1 py-1.5">
            <p className="text-[9px] font-bold text-slate-400">میانگین پوزیشن</p>
            <p className="mt-0.5 text-[12px] font-extrabold tabular-nums text-slate-700">{a.position != null ? faNum(a.position, 1) : '—'}</p>
          </div>
        </div>
      </Link>

      {/* عملیات ویرایش/حذف — فقط با هاور، روی کارت */}
      {(onEdit || onDelete) && (
        <div className="absolute start-2.5 top-3.5 z-10 flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          {onEdit && (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEdit(group); }}
              title="ویرایش گروه"
              className="rounded-lg border border-slate-200 bg-white/95 p-1.5 text-slate-500 shadow-sm backdrop-blur transition-colors hover:border-emerald-300 hover:text-emerald-700"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(group); }}
              title="حذف گروه"
              className="rounded-lg border border-slate-200 bg-white/95 p-1.5 text-slate-500 shadow-sm backdrop-blur transition-colors hover:border-rose-300 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// شبکه کارت‌های گروه — ۳ کارت در هر ردیف؛ بیش از ۱۲ گروه → فید + نمایش بیشتر
// ------------------------------------------------------------------
const GRID_GAP = 14; // px — gap-3.5
const COLLAPSED_ROWS = 4; // ۴ ردیف × ۳ کارت = ۱۲ کارت اول

export function GroupsGrid({
  project, today, onEdit, onDelete, className,
}: {
  project: NonNullable<ReturnType<typeof useProject>>;
  today: string;
  onEdit?: (g: Group) => void;
  onDelete?: (g: Group) => void;
  className?: string;
}) {
  const period = 28;
  const gridRef = useRef<HTMLDivElement>(null);
  const [rowH, setRowH] = useState(0);

  // ارتفاع واقعی یک ردیف کارت را می‌سنجم تا ارتفاع حالت جمع‌شده دقیقاً ۴ ردیف شود
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const card = el.querySelector<HTMLElement>('[data-group-card]');
      if (card && card.offsetHeight > 0) setRowH(card.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const groups = project.groups;
  const grid = (
    <div ref={gridRef} className={cx('grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3', className)}>
      {groups.map((g) => (
        <GroupCard key={g.id} project={project} group={g} today={today} period={period} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </div>
  );

  if (groups.length <= COLLAPSED_ROWS * 3) return grid;

  const collapsedHeight = rowH > 0 ? rowH * COLLAPSED_ROWS + GRID_GAP * (COLLAPSED_ROWS - 1) : 940;
  return (
    <ShowMore collapsedHeight={collapsedHeight} fadeTo="#ffffff" moreLabel={`نمایش همه ${groups.length} گروه`} lessLabel="نمایش کمتر">
      {grid}
    </ShowMore>
  );
}
