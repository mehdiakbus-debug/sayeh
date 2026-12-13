'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell, CalendarCheck, LayoutGrid, LineChart, ListTodo, PenLine, RefreshCw, Settings, Sidebar as SidebarIcon, Tag, Table2,
} from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { faNum, faDate, faWeekdayFmt } from '@/lib/calc';
import { cx } from '@/components/ui';

const NAV = [
  { href: '/', label: 'خلاصه امروز', icon: CalendarCheck },
  { href: '/projects', label: 'همه پروژه‌ها', icon: LayoutGrid },
  { href: '/pages', label: 'صفحات', icon: Table2 },
  { href: '/groups', label: 'گروه‌بندی صفحات', icon: Tag },
  { href: '/annotations', label: 'حاشیه‌نویسی‌ها', icon: PenLine },
  { href: '/alerts', label: 'هشدارها', icon: Bell, badge: 'alerts' as const },
  { href: '/tasks', label: 'تسک‌ها', icon: ListTodo, badge: 'tasks' as const },
  { href: '/settings', label: 'تنظیمات و اتصال‌ها', icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { state, today } = useApp();
  const project = useProject();
  const pathname = usePathname();
  if (!state) return <>{children}</>;

  const activeAlerts = project ? project.alerts.filter((a) => !a.dismissed) : [];
  const openTasks = project ? project.tasks.filter((t) => t.status === 'todo' || t.status === 'doing') : [];

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[230px] shrink-0 flex-col bg-slate-900 md:flex">
        <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <LineChart className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[17px] font-extrabold text-white">سئویار</p>
            <p className="-mt-0.5 text-[10px] text-slate-400">پایش هوشمند سئو</p>
          </div>
        </div>
        <div className="mx-4 mb-3 rounded-xl bg-white/5 p-3 text-center">
          <p className="text-[11px] text-slate-400">امروز</p>
          <p className="mt-0.5 text-xs font-bold text-slate-200">{faDate(today)}</p>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((item) => {
            const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            const count = item.badge === 'alerts' ? activeAlerts.length : item.badge === 'tasks' ? openTasks.length : undefined;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  'group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors',
                  active ? 'bg-emerald-600/15 text-emerald-300' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {count !== undefined && count > 0 && (
                  <span className={cx('rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums', item.badge === 'alerts' ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-600/50 text-slate-300')}>
                    {faNum(count)}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="mt-2 border-t border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-xs font-bold text-white">س</div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-200">سارا رستمی</p>
              <p className="text-[10px] text-slate-500">کارشناس ارشد سئو</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TopBar */}
        <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-[#f6f8fb]/85 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 md:px-7">
            <ProjectSwitcher />
            <div className="hidden items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-medium text-slate-500 shadow-sm md:flex">
              <RefreshCw className="h-3.5 w-3.5 text-emerald-500" />
              <span>سینک سرچ کنسول: امروز ۰۶:۳۰</span>
            </div>
            <div className="ms-auto flex items-center gap-2">
              <PeriodSelector />
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 pb-14 pt-6 md:px-7">
          <div className="mx-auto max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

function ProjectSwitcher() {
  const { state, today, dispatch } = useApp();
  const project = useProject();
  if (!state || !project) return null;
  return (
    <div className="flex items-center gap-2">
      <SidebarIcon className="h-4 w-4 text-slate-400 md:hidden" />
      <div className="relative">
        <select
          value={state.activeProjectId}
          onChange={(e) => dispatch({ type: 'SET_ACTIVE_PROJECT', id: e.target.value })}
          className="appearance-none rounded-xl border border-slate-200 bg-white py-1.5 pe-7 ps-3 text-[13px] font-bold text-slate-800 shadow-sm outline-none focus:border-emerald-400"
        >
          {state.projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name} — {p.domain}</option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 end-2.5 flex items-center text-[10px] text-slate-400">▾</span>
      </div>
    </div>
  );
}

function PeriodSelector() {
  const { state, today, dispatch } = useApp();
  if (!state) return null;
  const periods: { v: 7 | 28 | 90; label: string }[] = [
    { v: 7, label: '۷ روز' },
    { v: 28, label: '۲۸ روز' },
    { v: 90, label: '۹۰ روز' },
  ];
  return (
    <div className="inline-flex rounded-xl bg-white p-0.5 shadow-sm">
      {periods.map((p) => (
        <button
          key={p.v}
          onClick={() => dispatch({ type: 'SET_PERIOD', period: p.v })}
          className={cx(
            'rounded-[10px] px-2.5 py-1 text-[11px] font-bold transition-colors',
            state.period === p.v ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

export function todayLine(today: string): string {
  return `${faWeekdayFmt(today)} — ${faDate(today)}`;
}
