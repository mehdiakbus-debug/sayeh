'use client';

import React, { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronRight, Info, Plus, Swords, Trash2 } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { SMART_META } from '@/lib/types';
import type { Group, SmartType } from '@/lib/types';
import { aggregate, delta, pageAgg, pageMovers, topQueries, faNum, faPct, windowPair, addDays, faDate } from '@/lib/calc';
import { groupPages, smartMembers, cannibalization, moversOf } from '@/lib/smart';
import { GSCChart } from '@/components/charts';
import { Badge, Btn, Card, CardTitle, Delta, Loader, PageHeader, TableShell, Td, Th, Tr, cx } from '@/components/ui';
import { PageDrawer } from '@/components/page-drawer';
import { CreateTaskModal } from '@/components/task';

export default function GroupPage() {
  const { state, today } = useApp();
  const project = useProject();
  const params = useParams<{ id: string }>();
  const id = params?.id as string;
  const [showAnn, setShowAnn] = useState(true);
  const [drawerUrl, setDrawerUrl] = useState<string | null>(null);
  const [taskCtx, setTaskCtx] = useState<{ pageUrl: string | null; title?: string; queries?: string[] | null } | null>(null);

  const period = state?.period ?? 28;
  const { cur, prev } = windowPair(period, today);

  const isSmart = id.startsWith('smart-');
  const smartType = isSmart ? (id.slice(6) as SmartType) : null;
  const group: Group | undefined = !isSmart ? project?.groups.find((g) => g.id === id) : undefined;

  const pages = useMemo(
    () => (project ? (smartType ? smartMembers(project, smartType, today) : group ? groupPages(project, group, today) : []) : []),
    [project, smartType, group, today]
  );

  if (!state || !project || (!isSmart && !group)) {
    return (
      <div className="py-10 text-center">
        <p className="text-sm text-slate-500">گروه پیدا نشد. <Link href="/groups" className="font-bold text-emerald-700">بازگشت به گروه‌ها</Link></p>
      </div>
    );
  }

  const name = smartType ? SMART_META[smartType].name : group!.name;
  const color = smartType ? SMART_META[smartType].color : group!.color ?? '#2563eb';
  const anns = project.annotations.filter((a) => a.scope === 'site' || (a.pageUrl && pages.some((p) => p.url === a.pageUrl)));

  return (
    <div>
      <PageHeader
        title={name}
        sub={
          smartType
            ? `${SMART_META[smartType].desc} — خودکار هر روز به‌روز می‌شود`
            : `${group!.kind === 'rule' ? `قانون: URL شامل «${group!.rule}»` : 'گروه دستی'} · ${faNum(pages.length)} صفحه${group!.note ? ` · ${group!.note}` : ''}`
        }
        actions={<Link href="/groups" className="flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800"><ChevronRight className="h-3.5 w-3.5" /> همه گروه‌ها</Link>}
      />

      {smartType && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border p-3.5" style={{ borderColor: `${color}44`, background: `${color}0d` }}>
          <Info className="h-4 w-4 shrink-0" style={{ color }} />
          <p className="text-xs leading-relaxed text-slate-600">
            {SMART_META[smartType].desc}.
            {smartType === 'cannibal'
              ? <> تعداد کوئری‌های درگیر: <b className="tabular-nums">{faNum(cannibalization(project).length)}</b> — اثر رتبه‌ها تقسیم می‌شود.</>
              : <> تعداد اعضا فعلی: <b className="tabular-nums">{faNum(pages.length)}</b></>}
          </p>
        </div>
      )}

      {smartType === 'cannibal' ? (
        <CannibalBody project={project} onTask={(pageUrl, q) => setTaskCtx({ pageUrl, title: `رفع کانیبالیزیشن کوئری «${q}»`, queries: [q] })} onOpen={setDrawerUrl} />
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiRow pages={pages} cur={cur} prev={prev} />
          </div>

          {/* chart */}
          <Card className="mt-4">
            <CardTitle
              sub="مطابق نمودار Search Console — ۹۰ روز اخیر، با لایه حاشیه‌نویسی"
              action={
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <input type="checkbox" checked={showAnn} onChange={(e) => setShowAnn(e.target.checked)} className="accent-emerald-600" />
                  حاشیه‌نویسی‌ها
                </label>
              }
            >
              نمودار روند گروه
            </CardTitle>
            <GSCChart
n              pages={pages}
              today={today}
              annotations={anns}
              showAnnotations={showAnn}
              height={280}
            />
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* winners / losers */}
            <Card>
              <CardTitle sub="بزرگ‌ترین تغییر کلیک نسبت به دوره قبل">برنده‌ها و بازنده‌های گروه</CardTitle>
              <WinnersLosers project={project} pages={pages} today={today} onOpen={setDrawerUrl} />
            </Card>

            {/* top queries */}
            <Card>
              <CardTitle sub="جمع کوئری‌های اعضای گروه (۲۸ روز اخیر)">برترین کوئری‌های گروه</CardTitle>
              <TableShell>
                <thead className="bg-slate-50/60">
                  <tr>
                    <Th>کوئری</Th>
                    <Th>کلیک</Th>
                    <Th>ایمپرشن</Th>
                    <Th>پوزیشن</Th>
                  </tr>
                </thead>
                <tbody>
                  {topQueries(pages, cur[0], cur[1], 8).map((q) => (
                    <Tr key={q.q}>
                      <Td className="font-semibold">
                        {q.q}{q.money && <Badge tone="amber" className="ms-1">پولساز</Badge>}
                      </Td>
                      <Td className="font-bold tabular-nums">{faNum(q.clicks)}</Td>
                      <Td className="tabular-nums">{faNum(q.impressions)}</Td>
                      <Td className="tabular-nums font-bold">{faNum(q.position, 1)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableShell>
            </Card>
          </div>

          {/* members table */}
          <Card className="mt-4">
            <CardTitle
              sub={smartType ? 'محاسبه‌شده از روی داده‌ها — اعضا با شروط گروه هم‌خوانی دارند' : 'صفحات عضو گروه'}
              action={
                group && group.kind === 'manual' && <Btn size="sm" variant="outline" onClick={() => setTaskCtx(null)}><Plus className="h-3.5 w-3.5" /> مدیریت اعضا از طریق ویرایش</Btn>
              }
            >
              اعضای گروه ({faNum(pages.length)} صفحه)
            </CardTitle>
            <MembersTable
              project={project}
              pages={pages}
              today={today}
              smartType={smartType}
              group={group}
              onOpen={setDrawerUrl}
              onTask={(pageUrl, title, queries) => setTaskCtx({ pageUrl, title, queries })}
            />
          </Card>
        </>
      )}

      <PageDrawer url={drawerUrl} onClose={() => setDrawerUrl(null)} />
      <CreateTaskModal
        open={!!taskCtx}
        onClose={() => setTaskCtx(null)}
        defaultTitle={taskCtx?.title}
        pageUrl={taskCtx?.pageUrl}
        queries={taskCtx?.queries}
        source="smart"
      />
    </div>
  );
}

function KpiRow({ pages, cur, prev }: { pages: import('@/lib/types').Page[]; cur: [string, string]; prev: [string, string] }) {
  const a = aggregate(pages, cur[0], cur[1]);
  const b = aggregate(pages, prev[0], prev[1]);
  const items = [
    { l: 'کلیک', v: faNum(a.clicks), d: delta(a.clicks, b.clicks) },
    { l: 'ایمپرشن', v: faNum(a.impressions), d: delta(a.impressions, b.impressions) },
    { l: 'CTR', v: faPct(a.ctr), d: delta(a.ctr, b.ctr) },
    { l: 'میانگین پوزیشن', v: a.position != null ? faNum(a.position, 1) : '—', d: a.position != null && b.position != null ? (b.position - a.position) / b.position : undefined },
  ];
  return (
    <>
      {items.map((k) => (
        <div key={k.l} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-500">{k.l}</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900">{k.v}</span>
            {k.d !== undefined && <Delta v={k.d} />}
          </div>
          <p className="mt-0.5 text-[10px] text-slate-400">مقایسه با دوره قبل</p>
        </div>
      ))}
    </>
  );
}

function WinnersLosers({ project, pages, today, onOpen }: { project: NonNullable<ReturnType<typeof useProject>>; pages: import('@/lib/types').Page[]; today: string; onOpen: (u: string) => void }) {
  const { gainers, losers } = moversOf(pages, today);
  void project;
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <p className="mb-2 flex items-center gap-1 text-[11px] font-bold text-emerald-700"><ArrowUp className="h-3.5 w-3.5" /> برنده‌ها</p>
        <div className="space-y-1.5">
          {gainers.slice(0, 4).map((m) => (
            <button key={m.page.url} onClick={() => onOpen(m.page.url)} className="flex w-full items-center justify-between gap-2 rounded-lg bg-emerald-50/60 px-2.5 py-2 text-start hover:bg-emerald-50">
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-slate-700">{m.page.title}</span>
              <Delta v={m.delta} size="xs" />
            </button>
          ))}
          {gainers.length === 0 && <p className="rounded-lg bg-slate-50 p-2.5 text-center text-[11px] text-slate-400">برنده‌ای نیست</p>}
        </div>
      </div>
      <div>
        <p className="mb-2 flex items-center gap-1 text-[11px] font-bold text-rose-700"><ArrowDown className="h-3.5 w-3.5" /> بازنده‌ها</p>
        <div className="space-y-1.5">
          {losers.slice(0, 4).map((m) => (
            <button key={m.page.url} onClick={() => onOpen(m.page.url)} className="flex w-full items-center justify-between gap-2 rounded-lg bg-rose-50/60 px-2.5 py-2 text-start hover:bg-rose-50">
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-slate-700">{m.page.title}</span>
              <Delta v={m.delta} size="xs" />
            </button>
          ))}
          {losers.length === 0 && <p className="rounded-lg bg-slate-50 p-2.5 text-center text-[11px] text-slate-400">بازنده‌ای نیست</p>}
        </div>
      </div>
    </div>
  );
}

function MembersTable({ project, pages, today, smartType, group, onOpen, onTask }: {
  project: NonNullable<ReturnType<typeof useProject>>;
  pages: import('@/lib/types').Page[];
  today: string;
  smartType: SmartType | null;
  group: Group | undefined;
  onOpen: (u: string) => void;
  onTask: (pageUrl: string, title?: string, queries?: string[]) => void;
}) {
  const { state, dispatch } = useApp();
  const movers = pageMovers(pages, 28, today);
  void state;
  return (
    <TableShell>
      <thead className="bg-slate-50/60">
        <tr>
          <Th className="min-w-[240px]">صفحه</Th>
          <Th>کلیک ۲۸روزه</Th>
          {smartType === 'potential' || smartType === 'striking' ? <Th>ایمپرشن</Th> : null}
          <Th>CTR</Th>
          <Th>پوزیشن</Th>
          <Th>تغییر</Th>
          <Th>عملیات</Th>
        </tr>
      </thead>
      <tbody>
        {movers.map((m) => {
          const last60 = pageAgg(m.page, addDays(today, -59), addDays(today, 1));
          return (
            <Tr key={m.page.url}>
              <Td>
                <button onClick={() => onOpen(m.page.url)} className="block max-w-[300px] text-start">
                  <span className="block truncate text-[12px] font-bold text-slate-800">{m.page.title}</span>
                  <span className="mt-0.5 block truncate font-mono text-[9px] text-slate-400" dir="ltr">{m.page.url}</span>
                </button>
              </Td>
              <Td className="font-bold tabular-nums">{smartType === 'zombie' ? faNum(last60.clicks) : faNum(m.agg.clicks)}</Td>
              {(smartType === 'potential' || smartType === 'striking') && <Td className="tabular-nums">{faNum(m.agg.impressions)}</Td>}
              <Td className="tabular-nums">{faPct(m.agg.ctr)}</Td>
              <Td className="tabular-nums font-bold">{m.agg.position != null ? faNum(m.agg.position, 1) : '—'}</Td>
              <Td><Delta v={m.delta} size="xs" /></Td>
              <Td>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onTask(m.page.url, `بهبود: ${m.page.title}`)}
                    className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                  >
                    + تسک
                  </button>
                  {group?.kind === 'manual' && (
                    <button
                      onClick={() => dispatch({ type: 'REMOVE_PAGE_FROM_GROUP', id: group.id, url: m.page.url })}
                      className="rounded-lg p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                      title="حذف از گروه"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </Td>
            </Tr>
          );
        })}
        {movers.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-400">صفحه‌ای با شروط این گروه هم‌خوانی ندارد</td></tr>}
      </tbody>
    </TableShell>
  );
}

function CannibalBody({ project, onTask, onOpen }: {
  project: NonNullable<ReturnType<typeof useProject>>;
  onTask: (pageUrl: string | null, q: string) => void;
  onOpen: (u: string) => void;
}) {
  const entries = cannibalization(project);
  return (
    <div className="space-y-4">
      {entries.length === 0 && <Card><p className="p-4 text-center text-sm text-slate-400">کوئری با کانیبالیزیشن پیدا نشد</p></Card>}
      {entries.map((e) => (
        <Card key={e.query}>
          <CardTitle
            sub={`${e.pages.length} صفحه برای همین کوئری رتبه دارند — رتبه‌ها تقسیم شده‌اند`}
            action={
              <Btn size="sm" variant="soft" onClick={() => onTask(e.pages[0]?.url ?? null, e.query)}>
                <Swords className="h-3.5 w-3.5" /> ساخت تسک رفع
              </Btn>
            }
          >
            <span className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-amber-500" />
              «{e.query}»
              {e.money && <Badge tone="amber">کوئری پولساز</Badge>}
            </span>
          </CardTitle>
          <TableShell>
            <thead className="bg-slate-50/60">
              <tr>
                <Th>صفحه رقیب</Th>
                <Th>رتبه</Th>
                <Th>کلیک ۲۸روزه</Th>
                <Th>ایمپرشن</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {e.pages.map((p) => (
                <Tr key={p.url}>
                  <Td>
                    <button onClick={() => onOpen(p.url)} className="text-start">
                      <span className="block max-w-[300px] truncate text-[12px] font-bold text-slate-800">{p.title}</span>
                      <span className="block truncate font-mono text-[9px] text-slate-400" dir="ltr">{p.url}</span>
                    </button>
                  </Td>
                  <Td><Badge tone={p.position <= 5 ? 'green' : p.position <= 10 ? 'amber' : 'red'}>{faNum(p.position, 1)}</Badge></Td>
                  <Td className="tabular-nums font-bold">{faNum(p.clicks)}</Td>
                  <Td className="tabular-nums">{faNum(p.impressions)}</Td>
                </Tr>
              ))}
            </tbody>
          </TableShell>
          <p className="mt-2.5 rounded-xl bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-amber-800">
            پیشنهاد سئویار: تعیین صفحه canonical برای این کوئری؛ از دیگر صفحات به آن لینک داخلی بدهید یا محتوایشان را متمایز کنید.
          </p>
        </Card>
      ))}
    </div>
  );
}
