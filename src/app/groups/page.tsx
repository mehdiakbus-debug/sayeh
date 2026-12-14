'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeftRight, FolderPlus, Sparkles } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { SMART_META } from '@/lib/types';
import type { Group, SmartType } from '@/lib/types';
import { aggregate, delta, faNum, faPct, faCompact, windowPair, addDays, dataEnd, faDate, pageAgg, deltaView } from '@/lib/calc';
import { groupPages, smartMembers, cannibalization } from '@/lib/smart';
import { clicksSeries, TrendChart } from '@/components/charts';
import { Btn, Card, CardTitle, DeltaV, Loader, Modal, PageHeader, TableShell, Td, Th, Tr, cx } from '@/components/ui';
import { GroupsGrid } from '@/components/group-card';
import { GroupFormModal } from '@/components/group-form';

export default function GroupsPage() {
  const { state, today, dispatch } = useApp();
  const project = useProject();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Group | null>(null);
  const [delId, setDelId] = useState<string | null>(null);
  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');

  const period = state?.period ?? 28;
  const { cur, prev } = windowPair(period, today);

  const smartCounts = useMemo(() => {
    if (!project) return {} as Record<SmartType, number>;
    const counts = {} as Record<SmartType, number>;
    (['growing', 'decaying', 'potential', 'striking', 'zombie', 'new'] as SmartType[]).forEach((st) => {
      counts[st] = smartMembers(project, st, today).length;
    });
    counts.cannibal = cannibalization(project).length;
    return counts;
  }, [project, today]);

  if (!state || !project) return <Loader />;

  const groups = project.groups;
  const defaultA = compareA || groups[0]?.id || '';
  const defaultB = compareB || groups[1]?.id || '';

  const openCreate = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (g: Group) => { setEditing(g); setFormOpen(true); };

  return (
    <div>
      <PageHeader
        title="گروه‌بندی صفحات"
        sub="اقیانوس داده سرچ کنسول را به بخش‌های قابل‌هضم و بیزینسی تبدیل کنید"
        actions={<Btn onClick={openCreate}><FolderPlus className="h-4 w-4" /> گروه جدید</Btn>}
      />

      {/* own groups — کارت‌های غنی ۳تایی (همان کارت‌های خلاصه امروز) */}
      <GroupsGrid
        project={project}
        today={today}
        onEdit={openEdit}
        onDelete={(g) => setDelId(g.id)}
      />

      {/* smart groups */}
      <Card className="mt-5">
        <CardTitle sub="خودکار، هر روز از روی داده‌های واقعی سرچ کنسول محاسبه می‌شوند — بدون نیاز به ساخت">
          <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-amber-500" /> گروه‌های هوشمند</span>
        </CardTitle>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(['growing', 'decaying', 'potential', 'striking', 'cannibal', 'zombie', 'new'] as SmartType[]).map((st) => (
            <Link
              key={st}
              href={`/groups/smart-${st}`}
              className="group rounded-xl border border-slate-200 p-3.5 transition-all hover:shadow-md"
              style={{ borderColor: `${SMART_META[st].color}33` }}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[13px] font-bold" style={{ color: SMART_META[st].color }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: SMART_META[st].color }} />
                  {SMART_META[st].name}
                </span>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-slate-600">{faNum(smartCounts[st] ?? 0)}</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{SMART_META[st].desc}</p>
            </Link>
          ))}
        </div>
      </Card>

      {/* compare */}
      <Card className="mt-5">
        <CardTitle sub="مثلاً «مقالات» در برابر «محصولات» — کدام بخش سایت موتور رشد است؟">
          <span className="flex items-center gap-1.5"><ArrowLeftRight className="h-4 w-4 text-slate-400" /> مقایسه گروه‌ها با هم</span>
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <select value={defaultA} onChange={(e) => setCompareA(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none">
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <span className="text-xs font-bold text-slate-400">در برابر</span>
          <select value={defaultB} onChange={(e) => setCompareB(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none">
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        {defaultA && defaultB && defaultA !== defaultB && (
          <CompareBody
            project={project}
            a={groups.find((g) => g.id === defaultA)!}
            b={groups.find((g) => g.id === defaultB)!}
            cur={cur}
            prev={prev}
            today={today}
          />
        )}
      </Card>

      {/* create / edit modal — همان فرم برای ساخت و ویرایش */}
      <GroupFormModal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} editing={editing} />

      {/* delete confirm */}
      <Modal open={!!delId} onClose={() => setDelId(null)} title="حذف گروه">
        <p className="text-sm text-slate-600">
          گروه «{groups.find((g) => g.id === delId)?.name}» حذف شود؟ صفحات حذف نمی‌شوند و فقط از این گروه خارج می‌شوند.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setDelId(null)}>انصراف</Btn>
          <Btn variant="danger" onClick={() => { dispatch({ type: 'DELETE_GROUP', id: delId! }); setDelId(null); }}>حذف گروه</Btn>
        </div>
      </Modal>
    </div>
  );
}

function CompareBody({ project, a, b, cur, prev, today }: {
  project: ReturnType<typeof useProject>; a: Group; b: Group; cur: [string, string]; prev: [string, string]; today: string;
}) {
  const [mode, setMode] = useState<'abs' | 'idx'>('abs');
  const E = dataEnd(today);
  const pagesA = groupPages(project!, a, today);
  const pagesB = groupPages(project!, b, today);
  const aggA = aggregate(pagesA, cur[0], cur[1]);
  const aggB = aggregate(pagesB, cur[0], cur[1]);
  const prevA = aggregate(pagesA, prev[0], prev[1]);
  const prevB = aggregate(pagesB, prev[0], prev[1]);
  const series = (pages: typeof pagesA) => clicksSeries(pages, addDays(E, -89), addDays(E, 1));

  // §۱.۳: هشدار همپوشانی — «X٪ از صفحات این دو گروه مشترک است»
  const setA = new Set(pagesA.map((p) => p.url));
  const shared = pagesB.filter((p) => setA.has(p.url)).length;
  const overlapPct = pagesA.length > 0 ? shared / pagesA.length : 0;

  // حالت ایندکس‌شده: روز اول = ۱۰۰ — گروه‌های با حجم متفاوت قابل مقایسه می‌شوند (§۱.۳)
  const mkPoints = (pages: typeof pagesA) => {
    const raw = series(pages);
    if (mode === 'abs') return raw;
    const base = raw[0]?.v || 1;
    return raw.map((pt) => ({ d: pt.d, v: (pt.v / base) * 100 }));
  };

  // «کلیک به ازای هر صفحه» — نرمال‌سازی اندازه گروه (§۱.۳)
  const activeA = pagesA.filter((p) => pageAgg(p, cur[0], cur[1]).impressions >= 1).length || 1;
  const activeB = pagesB.filter((p) => pageAgg(p, cur[0], cur[1]).impressions >= 1).length || 1;

  return (
    <div className="mt-4">
      {shared > 0 && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] font-bold text-amber-800">
          هشدار همپوشانی: {faNum(Math.round(overlapPct * 100))}٪ از صفحات این دو گروه مشترک است — مقایسه را با احتیاط تفسیر کنید.
        </div>
      )}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button onClick={() => setMode('abs')} className={cx('rounded-lg px-3 py-1 text-[11px] font-bold', mode === 'abs' ? 'bg-white shadow-sm' : 'text-slate-500')}>مقدار مطلق</button>
          <button onClick={() => setMode('idx')} className={cx('rounded-lg px-3 py-1 text-[11px] font-bold', mode === 'idx' ? 'bg-white shadow-sm' : 'text-slate-500')}>ایندکس‌شده (روز اول = ۱۰۰)</button>
        </div>
        <span className="text-[10px] font-bold text-slate-400">داده تا {faDate(E)}</span>
      </div>
      <TrendChart
        height={240}
        valueFmt={mode === 'idx' ? (x: number) => faNum(Math.round(x)) : faCompact}
        lines={[
          { name: a.name, color: a.color ?? '#2563eb', points: mkPoints(pagesA) },
          { name: b.name, color: b.color ?? '#ea580c', points: mkPoints(pagesB) },
        ]}
      />
      <div className="mt-4">
      <TableShell>
        <thead className="bg-slate-50/60">
          <tr>
            <Th>متریک ({faNum(28)} روز)</Th>
            <Th>{a.name}</Th>
            <Th>{b.name}</Th>
            <Th>برنده</Th>
          </tr>
        </thead>
        <tbody>
          {[
            { l: 'کلیک', va: aggA.clicks, vb: aggB.clicks, da: delta(aggA.clicks, prevA.clicks), db: delta(aggB.clicks, prevB.clicks), fmt: faNum },
            { l: 'ایمپرشن', va: aggA.impressions, vb: aggB.impressions, da: delta(aggA.impressions, prevA.impressions), db: delta(aggB.impressions, prevB.impressions), fmt: faNum },
            { l: 'CTR', va: aggA.ctr, vb: aggB.ctr, da: delta(aggA.ctr, prevA.ctr), db: delta(aggB.ctr, prevB.ctr), fmt: (x: number) => faPct(x) },
            { l: 'میانگین پوزیشن', va: aggA.position ?? 0, vb: aggB.position ?? 0, da: undefined, db: undefined, fmt: (x: number) => faNum(x, 1) },
            { l: 'کلیک به ازای هر صفحه', va: aggA.clicks / activeA, vb: aggB.clicks / activeB, da: undefined, db: undefined, fmt: (x: number) => faNum(x, 1) },
          ].map((row) => (
            <Tr key={row.l}>
              <Td className="font-semibold">{row.l}</Td>
              <Td className="tabular-nums"><b>{row.fmt(row.va)}</b> {row.da !== undefined && <DeltaV view={deltaViewFromRaw(row.da)} size="xs" />}</Td>
              <Td className="tabular-nums"><b>{row.fmt(row.vb)}</b> {row.db !== undefined && <DeltaV view={deltaViewFromRaw(row.db)} size="xs" />}</Td>
              <Td>
                <span className={cx('rounded-lg px-2 py-0.5 text-[11px] font-bold', row.va >= row.vb ? 'bg-blue-50 text-blue-700' : 'bg-orange-50 text-orange-700')}>
                  {row.va >= row.vb ? a.name : b.name}
                </span>
              </Td>
            </Tr>
          ))}
        </tbody>
      </TableShell>
      </div>
    </div>
  );
}

// Δ خام (عدد اعشاری ±) → DeltaV (قواعد نمایش §۰.۳)
function deltaViewFromRaw(d: number) {
  return { kind: 'pct' as const, v: d };
}
