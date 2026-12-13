'use client';

import React, { useMemo, useState } from 'react';
import { Download, Search, SlidersHorizontal } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import type { PageKind } from '@/lib/types';
import { pageMovers, faNum, faPct, addDays } from '@/lib/calc';
import { groupPages, smartMembers } from '@/lib/smart';
import { Btn, Card, Delta, Loader, PageHeader, Sparkline, TableShell, Tabs, Td, Th, Tr, cx, inputCls } from '@/components/ui';
import { PageDrawer } from '@/components/page-drawer';

type SortKey = 'clicks' | 'impressions' | 'ctr' | 'position' | 'delta';

export default function PagesPage() {
  const { state, today } = useApp();
  const project = useProject();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('clicks');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [drawerUrl, setDrawerUrl] = useState<string | null>(null);

  const period = state?.period ?? 28;
  const movers = useMemo(() => (project ? pageMovers(project.pages, period, today) : []), [project, period, today]);

  if (!state || !project) return <Loader />;

  const filterTabs = [
    { id: 'all', label: 'همه', count: project.pages.length },
    ...project.groups.map((g) => ({ id: g.id, label: g.name, count: groupPages(project, g, today).length })),
    { id: 'smart-zombie', label: 'زامبی', count: smartMembers(project, 'zombie', today).length },
    { id: 'smart-growing', label: 'در حال رشد', count: smartMembers(project, 'growing', today).length },
  ];

  let rows = movers;
  if (groupFilter === 'all') rows = movers;
  else if (groupFilter.startsWith('smart-')) {
    const set = new Set(smartMembers(project, groupFilter.slice(6), today).map((p) => p.url));
    rows = movers.filter((m) => set.has(m.page.url));
  } else {
    const g = project.groups.find((x) => x.id === groupFilter);
    const set = new Set(groupPages(project, g ?? { kind: 'manual', pageIds: [] }, today).map((p) => p.url));
    rows = movers.filter((m) => set.has(m.page.url));
  }

  if (q.trim()) {
    const s = q.trim().toLowerCase();
    rows = rows.filter((m) => m.page.title.toLowerCase().includes(s) || m.page.url.toLowerCase().includes(s) || m.page.queries.some((qq) => qq.q.includes(s)));
  }

  rows = [...rows].sort((a, b) => {
    switch (sort) {
      case 'clicks': return b.agg.clicks - a.agg.clicks;
      case 'impressions': return b.agg.impressions - a.agg.impressions;
      case 'ctr': return b.agg.ctr - a.agg.ctr;
      case 'position': return (a.agg.position ?? 99) - (b.agg.position ?? 99);
      default: return b.delta - a.delta;
    }
  });

  const exportCsv = () => {
    const header = 'url,title,clicks,impressions,ctr,position,delta28\n';
    const lines = rows.map((r) => `${project.domain}${r.page.url},"${r.page.title}",${r.agg.clicks},${r.agg.impressions},${(r.agg.ctr * 100).toFixed(1)}%,${r.agg.position?.toFixed(1) ?? ''},${(r.delta * 100).toFixed(0)}%`);
    const blob = new Blob([header + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `seoyar-pages-${project.domain}.csv`;
    a.click();
  };

  return (
    <div>
      <PageHeader
        title="همه صفحات"
        sub={`${faNum(project.pages.length)} صفحه ایندکس‌شده · متریک‌ها برای ${faNum(period)} روز اخیر و مقایسه با دوره قبل`}
        actions={<Btn variant="outline" size="sm" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> خروجی CSV</Btn>}
      />

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute inset-y-0 end-3 my-auto h-4 w-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در URL، عنوان یا کوئری…" className={cx(inputCls, 'pe-9')} />
          </div>
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-4 w-4 text-slate-400" />
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 outline-none">
              <option value="clicks">مرتب‌سازی: کلیک</option>
              <option value="impressions">مرتب‌سازی: ایمپرشن</option>
              <option value="ctr">مرتب‌سازی: CTR</option>
              <option value="position">مرتب‌سازی: پوزیشن</option>
              <option value="delta">مرتب‌سازی: تغییر</option>
            </select>
          </div>
        </div>

        <Tabs className="mb-3" tabs={filterTabs} value={groupFilter} onChange={setGroupFilter} />

        <TableShell>
          <thead className="bg-slate-50/60">
            <tr>
              <Th className="min-w-[260px]">صفحه</Th>
              <Th>کلیک</Th>
              <Th>ایمپرشن</Th>
              <Th>CTR</Th>
              <Th>پوزیشن</Th>
              <Th>تغییر {faNum(period)}روزه</Th>
              <Th>روند ۲۸ روزه</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const spark = m.page.daily.filter((x) => x.d >= addDays(today, -27)).map((x) => x.c);
              return (
                <Tr key={m.page.url} onClick={() => setDrawerUrl(m.page.url)}>
                  <Td>
                    <span className="block max-w-[340px] truncate text-[13px] font-bold text-slate-800">{m.page.title}</span>
                    <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-400" dir="ltr">{m.page.url}</span>
                  </Td>
                  <Td className="font-bold tabular-nums">{faNum(m.agg.clicks)}</Td>
                  <Td className="tabular-nums">{faNum(m.agg.impressions)}</Td>
                  <Td className="tabular-nums">{faPct(m.agg.ctr)}</Td>
                  <Td className="font-bold tabular-nums">{m.agg.position != null ? faNum(m.agg.position, 1) : '—'}</Td>
                  <Td><Delta v={m.delta} size="xs" /></Td>
                  <Td><div dir="ltr"><Sparkline points={spark} color={m.delta >= 0 ? '#10b981' : '#f43f5e'} /></div></Td>
                </Tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-400">صفحه‌ای پیدا نشد</td></tr>
            )}
          </tbody>
        </TableShell>

        <p className="mt-3 text-[10px] text-slate-400">
          روی هر سطر کلیک کنید: نمودار ۹۰ روزه، کوئری‌ها، حاشیه‌نویسی‌ها و ساخت تسک ۱-کلیکی همان‌جا در دسترس است.
        </p>
      </Card>

      <PageDrawer url={drawerUrl} onClose={() => setDrawerUrl(null)} />
    </div>
  );
}
