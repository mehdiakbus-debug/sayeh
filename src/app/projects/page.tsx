'use client';

import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, ListTodo, MinusCircle } from 'lucide-react';
import { useApp } from '@/lib/store';
import { SMART_META } from '@/lib/types';
import { aggregate, delta, addDays, faNum, faPct, faSignedPct, windowPair } from '@/lib/calc';
import { projectHealth, smartMembers } from '@/lib/smart';
import { Badge, Card, Delta, Loader, PageHeader, cx } from '@/components/ui';

export default function ProjectsPage() {
  const { state, today, dispatch } = useApp();
  const { cur, prev } = windowPair(28, today);

  const cards = useMemo(() => (state ? state.projects.map((p) => {
    const a = aggregate(p.pages, cur[0], cur[1]);
    const b = aggregate(p.pages, prev[0], prev[1]);
    return { p, a, b, d: delta(a.clicks, b.clicks) };
  }) : []), [state, cur, prev]);

  if (!state) return <Loader />;

  const statusIcon = (color: string) =>
    color === 'green' ? <CheckCircle2 className="h-4 w-4 text-emerald-500" />
      : color === 'amber' ? <AlertTriangle className="h-4 w-4 text-amber-500" />
        : <AlertTriangle className="h-4 w-4 text-rose-500" />;

  return (
    <div>
      <PageHeader
        title="همه پروژه‌ها"
        sub="برای کسی که چندین سایت دارد — یک نگاه و رنگ وضعیت هر پروژه. کلیک روی هر کارت، پروژه فعال را عوض می‌کند."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ p, a, b, d }) => {
          const health = projectHealth(p, today);
          const activeAlerts = p.alerts.filter((al) => !al.dismissed);
          const criticals = activeAlerts.filter((al) => al.severity === 'critical');
          const openTasks = p.tasks.filter((t) => t.status === 'todo' || t.status === 'doing');
          const zombies = smartMembers(p, 'zombie', today).length;
          const growing = smartMembers(p, 'growing', today).length;
          const posD = a.position != null && b.position != null ? (b.position - a.position) / b.position : undefined;
          return (
            <button
              key={p.id}
              onClick={() => dispatch({ type: 'SET_ACTIVE_PROJECT', id: p.id })}
              className={cx(
                'rounded-2xl border bg-white p-5 text-start shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-all hover:shadow-lg hover:scale-[1.01]',
                state.activeProjectId === p.id ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-slate-200'
              )}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[15px] font-extrabold text-slate-900">{p.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-400" dir="ltr">{p.domain}</p>
                  <span className="mt-1 block text-[10px] text-slate-400">{p.kindLabel}</span>
                </div>
                <span className={cx('flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold',
                  health.color === 'green' ? 'bg-emerald-50 text-emerald-700' : health.color === 'amber' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700')}>
                  {statusIcon(health.color)}
                  {health.color === 'green' ? 'سالم' : health.color === 'amber' ? 'مراقب باش' : 'بحرانی'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] text-slate-400">کلیک ۲۸روزه</p>
                  <p className="text-base font-extrabold tabular-nums text-slate-900">{faNum(a.clicks)}</p>
                  <Delta v={d} size="xs" />
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] text-slate-400">میانگین پوزیشن</p>
                  <p className="text-base font-extrabold tabular-nums text-slate-900">{a.position != null ? faNum(a.position, 1) : '—'}</p>
                  {posD !== undefined && <Delta v={posD} size="xs" />}
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] text-slate-400">CTR</p>
                  <p className="text-base font-extrabold tabular-nums text-slate-900">{faPct(a.ctr)}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Badge tone="slate">{faNum(p.pages.length)} صفحه</Badge>
                {criticals.length > 0 ? <Badge tone="red"><AlertTriangle className="h-3 w-3" /> {faNum(criticals.length)} هشدار بحرانی</Badge>
                  : activeAlerts.length > 0 ? <Badge tone="amber">{faNum(activeAlerts.length)} هشدار</Badge>
                    : <Badge tone="green"><MinusCircle className="h-3 w-3" /> بدون هشدار</Badge>}
                <Badge tone="blue"><ListTodo className="h-3 w-3" /> {faNum(openTasks.length)} تسک باز</Badge>
                {growing > 0 && <Badge tone="green">{faNum(growing)} صفحه در حال رشد</Badge>}
                {zombies > 0 && <Badge tone="slate">{faNum(zombies)} زامبی</Badge>}
              </div>
            </button>
          );
        })}

        {/* add project placeholder */}
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300/70 p-5 text-center">
          <p className="text-sm font-bold text-slate-500">افزودن پروژه جدید</p>
          <p className="max-w-[240px] text-[11px] leading-relaxed text-slate-400">
            پروژه جدید را با اتصال سرچ کنسول یا آپلود خروجی CSV اضافه کنید. هر پروژه داشبورد، گروه‌ها و هشدارهای مستقل خودش را دارد.
          </p>
          <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-500">به‌زودی در نسخه تیمی</span>
        </div>
      </div>

      <p className="mt-4 text-center text-[11px] text-slate-400">
        رنگ وضعیت از ترکیب تغییر کلیک ۲۸روزه و وجود هشدارهای بحرانی محاسبه می‌شود.
      </p>
    </div>
  );
}
