'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Bell, ChevronLeft, ListTodo, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { SMART_META } from '@/lib/types';
import type { Alert, Annotation, SmartType } from '@/lib/types';
import { aggregate, delta, faDate, faNum, faPct, faSignedPct, faWeekdayFmt, windowPair } from '@/lib/calc';
import { groupPages, projectHealth, smartMembers, moversOf, cannibalization } from '@/lib/smart';
import { GSCChart } from '@/components/charts';
import { Badge, Card, CardTitle, Delta, Loader, PageHeader, cx } from '@/components/ui';
import { AnnotationIconLegend, EffectModal } from '@/components/annotation';
import { PageDrawer } from '@/components/page-drawer';
import { PRIORITY_META } from '@/lib/types';

export default function Home() {
  const { state, today } = useApp();
  const project = useProject();
  const [showAnn, setShowAnn] = useState(true);
  const [drawerUrl, setDrawerUrl] = useState<string | null>(null);
  const [effectAnn, setEffectAnn] = useState<Annotation | null>(null);

  const period = state?.period ?? 28;
  const { cur, prev } = windowPair(period, today);

  const agg = useMemo(() => (project ? aggregate(project.pages, cur[0], cur[1]) : null), [project, cur]);
  const prevAgg = useMemo(() => (project ? aggregate(project.pages, prev[0], prev[1]) : null), [project, prev]);
  const movers = useMemo(() => (project ? moversOf(project.pages, today) : null), [project, today]);

  if (!state || !project || !agg || !prevAgg || !movers) return <Loader />;

  const health = projectHealth(project, today);
  const gainers = movers.gainers.filter((m) => m.delta > 0.1).slice(0, 3);
  const losers = movers.losers.filter((m) => m.delta < -0.1).slice(0, 3);
  const todayTasks = project.tasks.filter((t) => (t.status === 'doing') || (t.status === 'todo' && t.due && t.due <= today)).slice(0, 4);
  const activeAlerts = project.alerts.filter((a) => !a.dismissed);

  return (
    <div>
      <PageHeader
        title={`خلاصه امروز — ${project.name}`}
        sub={`${faWeekdayFmt(today)} ${faDate(today)} · دوره انتخابی: ${faNum(period)} روز اخیر در مقایسه با ${faNum(period)} روز قبلش`}
        actions={
          <div className="flex items-center gap-2">
            <span className={cx('flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold',
              health.color === 'green' ? 'bg-emerald-50 text-emerald-700' : health.color === 'amber' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700')}>
              <span className={cx('h-2 w-2 rounded-full', health.color === 'green' ? 'bg-emerald-500' : health.color === 'amber' ? 'bg-amber-500' : 'bg-rose-500')} />
              وضعیت کلی: {health.color === 'green' ? 'خوب' : health.color === 'amber' ? 'قابل‌قبول' : 'نیازمند بررسی'}
              <Delta v={health.delta} size="xs" />
            </span>
          </div>
        }
      />

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: 'کلیک', v: faNum(agg.clicks), d: delta(agg.clicks, prevAgg.clicks) },
          { l: 'ایمپرشن', v: faNum(agg.impressions), d: delta(agg.impressions, prevAgg.impressions) },
          { l: 'CTR', v: faPct(agg.ctr), d: delta(agg.ctr, prevAgg.ctr) },
          { l: 'میانگین پوزیشن', v: agg.position != null ? faNum(agg.position, 1) : '—', d: agg.position != null && prevAgg.position != null ? (prevAgg.position - agg.position) / prevAgg.position : undefined },
        ].map((k) => (
          <div key={k.l} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-medium text-slate-500">{k.l}</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold tabular-nums text-slate-900">{k.v}</span>
              {k.d !== undefined && <Delta v={k.d} />}
            </div>
          </div>
        ))}
      </div>

      {/* chart + alerts */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle
            sub="مطابق نمودار Search Console — ۹۰ روز اخیر؛ روی هر کارت متریک کلیک کنید تا خطش روشن/خاموش شود"
            action={
              <div className="flex items-center gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <input type="checkbox" checked={showAnn} onChange={(e) => setShowAnn(e.target.checked)} className="accent-emerald-600" />
                  حاشیه‌نویسی‌ها
                </label>
              </div>
            }
          >
            روند عملکرد سایت
          </CardTitle>
          <GSCChart
            pages={project.pages}
            today={today}
            annotations={project.annotations}
            showAnnotations={showAnn}
            onAnnotationClick={setEffectAnn}
            height={300}
          />
          <div className="mt-3 border-t border-slate-100 pt-3">
            <AnnotationIconLegend />
          </div>
        </Card>

        {/* alerts */}
        <Card>
          <CardTitle
            sub="بحران‌های فعال پروژه"
            action={<Link href="/alerts" className="flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800">همه هشدارها <ChevronLeft className="h-3 w-3" /></Link>}
          >
            هشدارها
          </CardTitle>
          <div className="space-y-2.5">
            {activeAlerts.length === 0 && <p className="rounded-xl bg-emerald-50 p-3 text-center text-xs font-bold text-emerald-700">هیچ هشدار فعالی وجود ندارد</p>}
            {activeAlerts.slice(0, 3).map((a) => (
              <AlertMini key={a.id} a={a} />
            ))}
          </div>
        </Card>
      </div>

      {/* groups status */}
      <Card className="mt-4">
        <CardTitle
          sub="هر گروه با یک فلش و درصد تغییر کلیک نسبت به دوره قبل"
          action={<Link href="/groups" className="flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800">مدیریت گروه‌ها <ChevronLeft className="h-3 w-3" /></Link>}
        >
          وضعیت گروه‌ها
        </CardTitle>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {project.groups.map((g) => {
            const pages = groupPages(project, g, today);
            const a = aggregate(pages, cur[0], cur[1]);
            const b = aggregate(pages, prev[0], prev[1]);
            const d = delta(a.clicks, b.clicks);
            return (
              <Link key={g.id} href={`/groups/${g.id}`} className="group rounded-xl border border-slate-200 p-3 transition-all hover:border-emerald-300 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13px] font-bold text-slate-800">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.color ?? '#64748b' }} />
                    {g.name}
                    {g.wpSynced && <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[9px] font-bold text-teal-600">سینک وردپرس</span>}
                  </span>
                  <Delta v={d} size="xs" />
                </div>
                <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                  <span>{faNum(a.clicks)} کلیک</span>
                  <span>· {faNum(a.impressions)} ایمپرشن</span>
                  <span>· {a.position != null ? faNum(a.position, 1) : '—'} پوزیشن</span>
                </div>
              </Link>
            );
          })}
          {/* smart groups quick chips */}
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3">
            <p className="mb-1.5 text-[11px] font-bold text-slate-500">گروه‌های هوشمند</p>
            <div className="flex flex-wrap gap-1.5">
              {(['growing', 'decaying', 'potential', 'striking', 'cannibal', 'zombie', 'new'] as SmartType[]).map((st) => {
                const count = st === 'cannibal' ? cannibalization(project).length : smartMembers(project, st, today).length;
                return (
                  <Link key={st} href={`/groups/smart-${st}`} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700">
                    {SMART_META[st].name} <span className="tabular-nums text-slate-400">({faNum(count)})</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* movers + tasks */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <MoverCard title="بیشترین رشد کلیک" icon={<TrendingUp className="h-4 w-4 text-emerald-600" />} items={gainers} tone="emerald" onOpen={setDrawerUrl} />
        <MoverCard title="بیشترین سقوط کلیک" icon={<TrendingDown className="h-4 w-4 text-rose-600" />} items={losers} tone="rose" onOpen={setDrawerUrl} />
        <Card>
          <CardTitle
            sub="تسک‌های در جریان یا با مهلت امروز"
            action={<Link href="/tasks" className="flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800">همه تسک‌ها <ChevronLeft className="h-3 w-3" /></Link>}
          >
            تسک‌های امروز
          </CardTitle>
          <div className="space-y-2">
            {todayTasks.length === 0 && <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-400">امروز تسکی با مهلت نزدیک ندارید</p>}
            {todayTasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-800">{t.title}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {t.assignee} · {t.status === 'doing' ? 'در حال انجام' : 'در انتظار'}{t.due ? ` · مهلت ${faDate(t.due)}` : ''}
                  </p>
                </div>
                <span className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: `${PRIORITY_META[t.priority].color}14`, color: PRIORITY_META[t.priority].color }}>
                  {PRIORITY_META[t.priority].name}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <PageDrawer url={drawerUrl} onClose={() => setDrawerUrl(null)} />
      <EffectModal ann={effectAnn} onClose={() => setEffectAnn(null)} />
    </div>
  );
}

function AlertMini({ a }: { a: Alert }) {
  const tone = a.severity === 'critical' ? 'border-rose-200 bg-rose-50/60' : a.severity === 'warning' ? 'border-amber-200 bg-amber-50/60' : 'border-blue-200 bg-blue-50/60';
  const t = a.severity === 'critical' ? 'text-rose-700' : a.severity === 'warning' ? 'text-amber-700' : 'text-blue-700';
  return (
    <Link href="/alerts" className={cx('block rounded-xl border p-3 transition-transform hover:scale-[1.01]', tone)}>
      <p className={cx('flex items-center gap-1.5 text-xs font-bold', t)}>
        {a.severity === 'critical' ? <AlertTriangle className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
        {a.title}
      </p>
      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{a.message}</p>
    </Link>
  );
}

function MoverCard({ title, icon, items, tone, onOpen }: {
  title: string; icon: React.ReactNode; items: { page: { url: string; title: string }; agg: { clicks: number }; delta: number }[];
  tone: 'emerald' | 'rose'; onOpen: (url: string) => void;
}) {
  return (
    <Card>
      <CardTitle sub="مقایسه ۲۸ روز اخیر با دوره قبل">{title}</CardTitle>
      <div className="space-y-2">
        {items.length === 0 && <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-400">مورد قابل‌توجهی نیست</p>}
        {items.map((m, i) => (
          <button
            key={m.page.url}
            onClick={() => onOpen(m.page.url)}
            className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-2.5 text-start transition-colors hover:bg-slate-50"
          >
            <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold tabular-nums',
              tone === 'emerald' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600')}>{faNum(i + 1)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-slate-800">{m.page.title}</span>
              <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-400" dir="ltr">{m.page.url}</span>
            </span>
            <span className="shrink-0 text-end">
              <Delta v={m.delta} size="xs" />
              <span className="block text-[10px] text-slate-400 tabular-nums">{faNum(m.agg.clicks)} کلیک</span>
            </span>
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          </button>
        ))}
      </div>
    </Card>
  );
}
