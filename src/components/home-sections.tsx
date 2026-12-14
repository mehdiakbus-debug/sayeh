'use client';

// =========================================================================
// بخش‌های صفحه «خلاصه امروز» — طراحی بخشی (غیر کارتی) و جذاب:
//   ۱. MoversSection   — بیشترین رشد کلیک / بیشترین افت کلیک (دو بخش، بالای گروه‌ها)
//   ۲. AlertsSection   — هشدارها به شکل بخش (ردیفی، نه کارت)
//   ۳. TodayTasksSection — تسک‌های امروز به شکل بخش (انتهای صفحه)
// =========================================================================

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle, ArrowLeft, Bell, CalendarCheck, CheckCircle2, ChevronLeft, CircleDot,
  ListTodo, TrendingDown, TrendingUp,
} from 'lucide-react';
import type { Alert, Task } from '@/lib/types';
import { PRIORITY_META } from '@/lib/types';
import type { MoverItem, MoverReason } from '@/lib/smart';
import { faDate, faNum } from '@/lib/calc';
import { Avatar, cx } from '@/components/ui';

// ------------------------------------------------------------------
// دلیل حرکت (چرا این صفحه در رشد/افت است؟)
// ------------------------------------------------------------------
export const REASON_META: Record<MoverReason, { label: string; cls: string }> = {
  annotation: { label: 'Annotation ۱۴ روز اخیر', cls: 'bg-blue-50 text-blue-700' },
  alert: { label: 'Alert باز', cls: 'bg-rose-50 text-rose-700' },
  new: { label: 'صفحه جدید', cls: 'bg-teal-50 text-teal-700' },
};

// ------------------------------------------------------------------
// ۱) بیشترین رشد کلیک / بیشترین افت کلیک — دو بخش با نمایش جذاب
// ------------------------------------------------------------------
export function MoversSection({
  title, sub, tone, items, onOpen,
}: {
  title: string;
  sub: string;
  tone: 'emerald' | 'rose';
  items: MoverItem[];
  onOpen: (url: string) => void;
}) {
  const isUp = tone === 'emerald';
  const top = items.slice(0, 5);
  const max = Math.max(...top.map((m) => Math.abs(m.dClicks)), 1);
  const totalDelta = top.reduce((s, m) => s + m.dClicks, 0);

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      {/* هدر با گرادیان ملایم */}
      <div
        className={cx(
          'flex items-center justify-between gap-3 border-b px-4 py-3.5',
          isUp ? 'border-emerald-100 bg-gradient-to-l from-emerald-50/90 via-emerald-50/40 to-transparent' : 'border-rose-100 bg-gradient-to-l from-rose-50/90 via-rose-50/40 to-transparent',
        )}
      >
        <div className="flex items-center gap-2.5">
          <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl shadow-sm', isUp ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600')}>
            {isUp ? <TrendingUp className="h-4.5 w-4.5" /> : <TrendingDown className="h-4.5 w-4.5" />}
          </span>
          <div>
            <h3 className="text-[15px] font-extrabold text-slate-800">{title}</h3>
            <p className="text-[10px] leading-relaxed text-slate-500">{sub}</p>
          </div>
        </div>
        <div className="shrink-0 text-end">
          <p className="text-[9px] font-bold text-slate-400">جمع ۵ مورد اول</p>
          <p className={cx('text-base font-extrabold tabular-nums leading-tight', isUp ? 'text-emerald-600' : 'text-rose-600')}>
            {totalDelta >= 0 ? '+' : '−'}{faNum(Math.abs(totalDelta))}
            <span className="ms-1 text-[10px] font-bold">کلیک</span>
          </p>
        </div>
      </div>

      {/* ردیف‌ها */}
      <div className="flex-1 divide-y divide-slate-50">
        {top.length === 0 && (
          <p className="p-7 text-center text-xs font-medium text-slate-400">مورد قابل‌توجهی نیست</p>
        )}
        {top.map((m, i) => {
          const hero = i === 0;
          return (
            <button
              key={m.page.url}
              onClick={() => onOpen(m.page.url)}
              className={cx('group flex w-full items-center gap-3 px-4 text-start transition-colors hover:bg-slate-50/80', hero ? 'py-3.5' : 'py-2.5')}
            >
              <span
                className={cx(
                  'flex shrink-0 items-center justify-center rounded-lg font-extrabold tabular-nums',
                  hero
                    ? cx('h-8 w-8 text-[13px]', isUp ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25' : 'bg-rose-600 text-white shadow-md shadow-rose-600/25')
                    : cx('h-6.5 w-6.5 text-[11px]', isUp ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'),
                )}
                style={!hero ? { height: 26, width: 26 } : undefined}
              >
                {faNum(i + 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className={cx('truncate font-bold text-slate-800 transition-colors group-hover:text-emerald-700', hero ? 'text-[13.5px]' : 'text-[12.5px]')}>
                    {m.page.title}
                  </span>
                  <span className={cx('shrink-0 font-extrabold tabular-nums', isUp ? 'text-emerald-600' : 'text-rose-600', hero ? 'text-[15px]' : 'text-[13px]')}>
                    {m.dClicks >= 0 ? '+' : '−'}{faNum(Math.abs(m.dClicks))}
                  </span>
                </span>
                <span className="mt-0.5 block truncate font-mono text-[9.5px] text-slate-400" dir="ltr">{m.page.url}</span>
                <span className={cx('mt-1.5 block overflow-hidden rounded-full bg-slate-100', hero ? 'h-2' : 'h-1.5')}>
                  <span
                    className={cx('block h-full rounded-full transition-all duration-500', isUp ? 'bg-gradient-to-l from-emerald-400 to-emerald-600' : 'bg-gradient-to-l from-rose-400 to-rose-600')}
                    style={{ width: `${Math.max(7, (Math.abs(m.dClicks) / max) * 100)}%` }}
                  />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] tabular-nums text-slate-400">
                  <span>{faNum(m.agg.clicks)} کلیک این دوره</span>
                  <span className="text-slate-200">|</span>
                  <span>دوره قبل: {faNum(m.prev.clicks)}</span>
                  {m.reasons.slice(0, 2).map((r) => (
                    <span key={r} className={cx('rounded-md px-1.5 py-0.5 text-[9px] font-bold', REASON_META[r].cls)}>{REASON_META[r].label}</span>
                  ))}
                </span>
              </span>
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-slate-200 transition-all group-hover:-translate-x-0.5 group-hover:text-emerald-500" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// ۲) هشدارها — بخشی ردیفی (بدون کارت)، با نوار شدت کنار هر ردیف
// ------------------------------------------------------------------
export function AlertsSection({ alerts, limit = 6 }: { alerts: Alert[]; limit?: number }) {
  const sev = (s: Alert['severity']) =>
    s === 'critical' ? { stripe: 'bg-rose-500', icon: 'bg-rose-50 text-rose-600', label: 'بحرانی' }
      : s === 'warning' ? { stripe: 'bg-amber-400', icon: 'bg-amber-50 text-amber-600', label: 'هشدار' }
        : { stripe: 'bg-blue-400', icon: 'bg-blue-50 text-blue-600', label: 'اطلاع' };
  const shown = alerts.slice(0, limit);
  const criticals = alerts.filter((a) => a.severity === 'critical').length;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', alerts.length ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600')}>
            {alerts.length ? <Bell className="h-4.5 w-4.5" /> : <CheckCircle2 className="h-4.5 w-4.5" />}
          </span>
          <div>
            <h3 className="text-[15px] font-extrabold text-slate-800">هشدارها</h3>
            <p className="text-[10px] text-slate-500">
              {alerts.length === 0
                ? 'هیچ هشدار فعالی وجود ندارد'
                : `${faNum(alerts.length)} هشدار فعال${criticals > 0 ? ` · ${faNum(criticals)} مورد بحرانی` : ''}`}
            </p>
          </div>
        </div>
        <Link href="/alerts" className="flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800">
          مشاهده همه <ChevronLeft className="h-3 w-3" />
        </Link>
      </div>

      <div className="divide-y divide-slate-50">
        {shown.length === 0 && (
          <div className="flex items-center justify-center gap-2 px-4 py-8">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <p className="text-[13px] font-bold text-emerald-700">همه‌چیز مرتب است — هیچ هشدار فعالی وجود ندارد</p>
          </div>
        )}
        {shown.map((a) => {
          const s = sev(a.severity);
          return (
            <Link key={a.id} href="/alerts" className="group relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80">
              <span className={cx('absolute inset-y-1.5 start-0 w-[3px] rounded-full', s.stripe)} />
              <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', s.icon)}>
                {a.severity === 'critical' ? <AlertTriangle className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[12.5px] font-bold text-slate-800 transition-colors group-hover:text-emerald-700">{a.title}</span>
                  <span className={cx('rounded-md px-1.5 py-0.5 text-[9px] font-bold', a.severity === 'critical' ? 'bg-rose-50 text-rose-600' : a.severity === 'warning' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700')}>
                    {s.label}
                  </span>
                </span>
                <span className="mt-0.5 line-clamp-1 block text-[11px] leading-relaxed text-slate-500">{a.message}</span>
                <span className="mt-0.5 block text-[9.5px] text-slate-400">{faDate(a.date)}</span>
              </span>
              <ArrowLeft className="mt-1.5 h-3.5 w-3.5 shrink-0 text-slate-200 transition-all group-hover:-translate-x-0.5 group-hover:text-emerald-500" />
            </Link>
          );
        })}
        {alerts.length > limit && (
          <Link href="/alerts" className="block px-4 py-2.5 text-center text-[11px] font-bold text-emerald-700 transition-colors hover:bg-emerald-50/50 hover:text-emerald-800">
            + {faNum(alerts.length - limit)} هشدار دیگر — مشاهده همه
          </Link>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------
// ۳) تسک‌های امروز — بخش جذاب، انتهای صفحه
// ------------------------------------------------------------------
export function TodayTasksSection({ tasks, today, onOpen }: {
  tasks: Task[];
  today: string;
  onOpen: (t: Task) => void;
}) {
  const overdue = tasks.filter((t) => t.due && t.due < today).length;
  const doing = tasks.filter((t) => t.status === 'doing').length;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', tasks.length ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600')}>
            <ListTodo className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-[15px] font-extrabold text-slate-800">تسک‌های امروز</h3>
            <p className="text-[10px] text-slate-500">مهلت رسیده و در حال انجام — عقب‌افتاده‌ها اول</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-bold tabular-nums text-slate-600">{faNum(tasks.length)} فعال</span>
          {doing > 0 && <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-[10px] font-bold tabular-nums text-blue-600">{faNum(doing)} در حال انجام</span>}
          {overdue > 0 && <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-[10px] font-bold tabular-nums text-rose-600">{faNum(overdue)} عقب‌افتاده</span>}
          <Link href="/tasks" className="flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800">
            همه تسک‌ها <ChevronLeft className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="divide-y divide-slate-50">
        {tasks.length === 0 && (
          <div className="flex items-center justify-center gap-2 px-4 py-8">
            <CalendarCheck className="h-5 w-5 text-emerald-500" />
            <p className="text-[13px] font-bold text-emerald-700">امروز تسکی با مهلت نزدیک ندارید — وقت خوبی برای محتواست!</p>
          </div>
        )}
        {tasks.map((t) => {
          const isOverdue = t.due != null && t.due < today;
          const isDoing = t.status === 'doing';
          const pm = PRIORITY_META[t.priority];
          return (
            <button
              key={t.id}
              onClick={() => onOpen(t)}
              className="group flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-slate-50/80"
            >
              <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                {isDoing ? (
                  <>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-40" />
                    <CircleDot className="relative h-4 w-4 text-blue-500" />
                  </>
                ) : (
                  <span className={cx('h-3.5 w-3.5 rounded-full border-2', isOverdue ? 'border-rose-300' : 'border-slate-300')} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="truncate text-[13px] font-bold text-slate-800 transition-colors group-hover:text-emerald-700">{t.title}</span>
                  <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ background: `${pm.color}14`, color: pm.color }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: pm.color }} />
                    {pm.name}
                  </span>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Avatar name={t.assignee} />
                    {t.assignee}
                  </span>
                  <span className={cx(isOverdue && 'font-bold text-rose-500')}>
                    مهلت {t.due ? faDate(t.due) : '—'}{isOverdue && ' · عقب‌افتاده'}
                  </span>
                  <span className={cx('rounded-md px-1.5 py-0.5 font-bold', isDoing ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500')}>
                    {isDoing ? 'در حال انجام' : 'در انتظار'}
                  </span>
                </span>
              </span>
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-slate-200 transition-all group-hover:-translate-x-0.5 group-hover:text-emerald-500" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
