'use client';

import React, { useState } from 'react';
import { ArrowDownRight, Bell, BellOff, CircleAlert, Eye, Plus, Skull, TriangleAlert, Wand2 } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import type { Alert as AlertT, AlertSeverity } from '@/lib/types';
import { faDate, faNum } from '@/lib/calc';
import { Badge, Btn, Loader, PageHeader, Tabs, cx } from '@/components/ui';
import { PageDrawer } from '@/components/page-drawer';
import { CreateTaskModal } from '@/components/task';

const TYPE_META: Record<AlertT['type'], { label: string; icon: React.ReactNode }> = {
  drop_sudden: { label: 'افت ناگهانی', icon: <ArrowDownRight className="h-4 w-4" /> },
  decay: { label: 'افت تدریجی', icon: <Skull className="h-4 w-4" /> },
  deindex: { label: 'خروج از ایندکس', icon: <CircleAlert className="h-4 w-4" /> },
  tech: { label: 'تغییر تکنیکال', icon: <Wand2 className="h-4 w-4" /> },
  ctr: { label: 'هشدار CTR', icon: <Eye className="h-4 w-4" /> },
  money: { label: 'کلمه پولساز', icon: <TriangleAlert className="h-4 w-4" /> },
};

export default function AlertsPage() {
  const { state, dispatch } = useApp();
  const project = useProject();
  const [severity, setSeverity] = useState<'all' | AlertSeverity | 'dismissed'>('all');
  const [drawerUrl, setDrawerUrl] = useState<string | null>(null);
  const [taskCtx, setTaskCtx] = useState<{ alert: AlertT } | null>(null);

  if (!state || !project) return <Loader />;

  const active = project.alerts.filter((a) => !a.dismissed);
  let items = severity === 'dismissed' ? project.alerts.filter((a) => a.dismissed)
    : severity === 'all' ? active
      : active.filter((a) => a.severity === severity);

  const sevTone = (s: AlertSeverity) => s === 'critical' ? 'border-rose-200 bg-rose-50/50' : s === 'warning' ? 'border-amber-200 bg-amber-50/50' : 'border-blue-200 bg-blue-50/50';
  const sevText = (s: AlertSeverity) => s === 'critical' ? 'text-rose-700' : s === 'warning' ? 'text-amber-700' : 'text-blue-700';

  return (
    <div>
      <PageHeader
        title="آلارم هوشمند"
        sub="بحران‌ها را قبل از اینکه کارفرما متوجه شود ببینید — افت‌ها، خروج از ایندکس، تغییرات تکنیکال و کلمات پولساز"
      />

      <div className="mb-4">
        <Tabs
          tabs={[
            { id: 'all', label: 'همه فعال', count: active.length },
            { id: 'critical', label: 'بحرانی', count: active.filter((a) => a.severity === 'critical').length },
            { id: 'warning', label: 'هشدار', count: active.filter((a) => a.severity === 'warning').length },
            { id: 'info', label: 'اطلاع', count: active.filter((a) => a.severity === 'info').length },
            { id: 'dismissed', label: 'بسته‌شده', count: project.alerts.filter((a) => a.dismissed).length },
          ]}
          value={severity}
          onChange={setSeverity}
        />
      </div>

      <div className="space-y-3">
        {items.map((a) => (
          <div key={a.id} className={cx('rounded-2xl border p-4 transition-shadow hover:shadow-sm', sevTone(a.severity), a.dismissed && 'opacity-60')}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cx('flex items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-[11px] font-bold shadow-sm', sevText(a.severity))}>
                    {TYPE_META[a.type].icon}
                    {TYPE_META[a.type].label}
                  </span>
                  {a.severity === 'critical' && <Badge tone="red">بحرانی</Badge>}
                  {a.severity === 'warning' && <Badge tone="amber">هشدار</Badge>}
                  {a.severity === 'info' && <Badge tone="blue">اطلاع</Badge>}
                  <span className="text-[10px] text-slate-400">{faDate(a.date)}</span>
                </div>
                <p className={cx('mt-2 text-[14px] font-extrabold', a.dismissed ? 'text-slate-500 line-through' : 'text-slate-900')}>{a.title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{a.message}</p>
                {a.pageUrl && (
                  <button onClick={() => setDrawerUrl(a.pageUrl!)} className="mt-1.5 font-mono text-[10px] text-slate-400 underline-offset-2 hover:text-emerald-600 hover:underline" dir="ltr">
                    {a.pageUrl}
                  </button>
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                <Btn size="sm" onClick={() => setTaskCtx({ alert: a })}><Plus className="h-3.5 w-3.5" /> ساخت تسک</Btn>
                {a.pageUrl && <Btn size="sm" variant="outline" onClick={() => setDrawerUrl(a.pageUrl!)}>بررسی صفحه</Btn>}
                {a.dismissed ? (
                  <Btn size="sm" variant="ghost" onClick={() => dispatch({ type: 'RESTORE_ALERT', id: a.id })}><BellOff className="h-3.5 w-3.5" /> بازگردانی</Btn>
                ) : (
                  <Btn size="sm" variant="ghost" onClick={() => dispatch({ type: 'DISMISS_ALERT', id: a.id })}><Bell className="h-3.5 w-3.5" /> بستن</Btn>
                )}
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-8 text-center">
            <p className="text-sm font-bold text-emerald-700">هیچ هشداری در این دسته نیست</p>
            <p className="mt-1 text-xs text-emerald-600/80">همه‌چیز آرام است؛ برای آپدیت بعدی گوگل آماده باشید.</p>
          </div>
        )}
      </div>

      <PageDrawer url={drawerUrl} onClose={() => setDrawerUrl(null)} />
      <CreateTaskModal
        open={!!taskCtx}
        onClose={() => setTaskCtx(null)}
        defaultTitle={taskCtx?.alert.title.startsWith('افت ناگهانی') ? `بررسی ${taskCtx.alert.title}` : taskCtx?.alert.title}
        pageUrl={taskCtx?.alert.pageUrl}
        source="alert"
        alertRef={taskCtx?.alert.id}
      />
    </div>
  );
}
