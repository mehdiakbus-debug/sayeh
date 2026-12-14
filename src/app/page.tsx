'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, Sparkles } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { SMART_META } from '@/lib/types';
import type { Annotation, SmartType, Task } from '@/lib/types';
import { aggregate, faDate, faNum, faPct, faWeekdayFmt, windowPair, dataEnd, deltaView, posDeltaView } from '@/lib/calc';
import { projectHealth, smartMembers, moversOf, cannibalization } from '@/lib/smart';
import { GscPerformance } from '@/components/gsc-performance';
import { Card, CardTitle, DeltaV, Loader, PageHeader, cx } from '@/components/ui';
import { AnnotationIconLegend, EffectModal } from '@/components/annotation';
import { PageDrawer } from '@/components/page-drawer';
import { GroupsGrid } from '@/components/group-card';
import { MoversSection, AlertsSection, TodayTasksSection } from '@/components/home-sections';
import { TaskDetailModal } from '@/components/task';

export default function Home() {
  const { state, today } = useApp();
  const project = useProject();
  const [drawerUrl, setDrawerUrl] = useState<string | null>(null);
  const [effectAnn, setEffectAnn] = useState<Annotation | null>(null);
  const [openTask, setOpenTask] = useState<Task | null>(null);

  const period = state?.period ?? 28;
  // §۰.۳: همه بازه‌ها به E ختم می‌شوند (E = امروز منهای تأخیر داده GSC)
  const E = dataEnd(today);
  const { cur, prev } = windowPair(period, today);

  const agg = useMemo(() => (project ? aggregate(project.pages, cur[0], cur[1]) : null), [project, cur]);
  const prevAgg = useMemo(() => (project ? aggregate(project.pages, prev[0], prev[1]) : null), [project, prev]);
  const movers = useMemo(
    () => (project ? moversOf(project.pages, today, { annotations: project.annotations, alerts: project.alerts }) : null),
    [project, today]
  );

  if (!state || !project || !agg || !prevAgg || !movers) return <Loader />;

  const health = projectHealth(project, today);
  const gainers = movers.gainers.slice(0, 5);
  const losers = movers.losers.slice(0, 5);
  // §۲.۲: تسک‌های امروز — due_date ≤ today و status ≠ Done؛ مرتب‌سازی: عقب‌افتاده‌ها، سپس اولویت
  const todayTasks = project.tasks
    .filter((t) => (t.status === 'doing') || (t.status === 'todo' && t.due && t.due <= today))
    .sort((a, b) => {
      const ao = a.due && a.due < today ? 0 : 1;
      const bo = b.due && b.due < today ? 0 : 1;
      if (ao !== bo) return ao - bo;
      return ['urgent', 'high', 'medium', 'low'].indexOf(a.priority) - ['urgent', 'high', 'medium', 'low'].indexOf(b.priority);
    })
    .slice(0, 5);
  const activeAlerts = project.alerts.filter((a) => !a.dismissed);
  const openTaskLive = openTask ? project.tasks.find((t) => t.id === openTask.id) ?? openTask : null;

  return (
    <div>
      <PageHeader
        title={`خلاصه امروز — ${project.name}`}
        sub={`${faWeekdayFmt(today)} ${faDate(today)} · دوره ${faNum(period)}روزه در مقایسه با ${faNum(period)} روز قبلش`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* §۰.۱: در UI همیشه نوشته شود «داده تا تاریخ X» + زمان آخرین sync */}
            <span className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-600" title={`تأخیر داده GSC: ${faNum(2)} روز — تمام بازه‌ها به E ختم می‌شوند`}>
              داده تا {faDate(E)}
              <span className="text-slate-300">|</span>
              <span className="font-medium text-slate-400">آخرین سینک: {faDate(project.gsc.lastSync)}</span>
            </span>
            <span
              className={cx('flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold',
                health.color === 'green' ? 'bg-emerald-50 text-emerald-700' : health.color === 'amber' ? 'bg-amber-50 text-amber-700' : health.color === 'red' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500')}
              title={health.note}
            >
              <span className={cx('h-2 w-2 rounded-full', health.color === 'green' ? 'bg-emerald-500' : health.color === 'amber' ? 'bg-amber-500' : health.color === 'red' ? 'bg-rose-500' : 'bg-slate-400')} />
              وضعیت کلی: {health.color === 'green' ? 'خوب' : health.color === 'amber' ? 'قابل‌قبول' : health.color === 'red' ? 'نیازمند بررسی' : 'بدون داده'}
              <DeltaV view={deltaView(agg.clicks, prevAgg.clicks)} size="xs" />
            </span>
          </div>
        }
      />

      {/* KPI strip — §۲.۲ */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-500">کلیک</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900">{faNum(agg.clicks)}</span>
            <DeltaV view={deltaView(agg.clicks, prevAgg.clicks)} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-500">ایمپرشن</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900">{faNum(agg.impressions)}</span>
            <DeltaV view={deltaView(agg.impressions, prevAgg.impressions)} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-500">CTR</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900">{faPct(agg.ctr)}</span>
            <DeltaV view={deltaView(agg.ctr, prevAgg.ctr)} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-500">میانگین پوزیشن</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900">{agg.position != null ? faNum(agg.position, 1) : '—'}</span>
            <DeltaV view={posDeltaView(agg.position, prevAgg.position)} />
          </div>
          <p className="mt-0.5 text-[10px] text-slate-400">کاهش رتبه عددی = بهبود</p>
        </div>
      </div>

      {/* GSC Performance — exact Search Console experience (chart, filters, compare, table) */}
      <div className="mt-4">
        <GscPerformance
          pages={project.pages}
          today={E}
          lastSync={project.gsc.lastSync}
          annotations={project.annotations.filter((a) => a.scope !== 'group')}
          onAnnotationClick={setEffectAnn}
        />
        <div className="mt-3">
          <AnnotationIconLegend />
        </div>
      </div>

      {/* بیشترین رشد کلیک / بیشترین افت کلیک — دو بخش جذاب، بالای گروه‌ها */}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <MoversSection
          title="بیشترین رشد کلیک"
          sub="قدر مطلق Δclicks (۲۸ روز اخیر در برابر قبلش) · شرط max(prev,cur) ≥ ۱۰ کلیک"
          tone="emerald"
          items={gainers}
          onOpen={setDrawerUrl}
        />
        <MoversSection
          title="بیشترین افت کلیک"
          sub="قدر مطلق Δclicks (۲۸ روز اخیر در برابر قبلش) · شرط max(prev,cur) ≥ ۱۰ کلیک"
          tone="rose"
          items={losers}
          onOpen={setDrawerUrl}
        />
      </div>

      {/* وضعیت گروه‌ها — کارت‌های غنی ۳تایی؛ بیش از ۱۲ گروه با فید و نمایش بیشتر */}
      <Card className="mt-5">
        <CardTitle
          sub={`کلیک ${faNum(period)}روزه، روند ۲۸روزه و آمار کلی هر گروه — داده تا ${faDate(E)}`}
          action={<Link href="/groups" className="flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800">مدیریت گروه‌ها <ChevronLeft className="h-3 w-3" /></Link>}
        >
          وضعیت گروه‌ها
        </CardTitle>
        <GroupsGrid project={project} today={today} />
        {/* گروه‌های هوشمند — میان‌بر */}
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3">
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" /> گروه‌های هوشمند (خودکار — بدون نیاز به ساخت)
          </p>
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
      </Card>

      {/* هشدارها — بخش ردیفی (نه کارت) */}
      <div className="mt-5">
        <AlertsSection alerts={activeAlerts} />
      </div>

      {/* تسک‌های امروز — بخش جذاب، انتهای صفحه */}
      <div className="mt-5">
        <TodayTasksSection tasks={todayTasks} today={today} onOpen={setOpenTask} />
      </div>

      <PageDrawer url={drawerUrl} onClose={() => setDrawerUrl(null)} />
      <EffectModal ann={effectAnn} onClose={() => setEffectAnn(null)} />
      <TaskDetailModal task={openTaskLive} onClose={() => setOpenTask(null)} />
    </div>
  );
}
