'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeftRight, FileSpreadsheet, FolderPlus, Globe, Search, Sparkles, Trash2, Users, X } from 'lucide-react';
import { useApp, useProject, newId } from '@/lib/store';
import { SMART_META } from '@/lib/types';
import type { Group, SmartType } from '@/lib/types';
import { aggregate, delta, faNum, faPct, faCompact, windowPair, addDays, dataEnd, faDate, pageAgg, deltaView } from '@/lib/calc';
import { groupPages, smartMembers, cannibalization } from '@/lib/smart';
import { clicksSeries, TrendChart } from '@/components/charts';
import { Badge, Btn, Card, CardTitle, DeltaV, Field, Loader, Modal, PageHeader, TableShell, Td, Th, Tr, cx, inputCls } from '@/components/ui';

const COLORS = ['#2563eb', '#ea580c', '#0891b2', '#7c3aed', '#059669', '#db2777', '#d97706', '#64748b'];

export default function GroupsPage() {
  const { state, today, dispatch } = useApp();
  const project = useProject();
  const [createOpen, setCreateOpen] = useState(false);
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

  return (
    <div>
      <PageHeader
        title="گروه‌بندی صفحات"
        sub="اقیانوس داده سرچ کنسول را به بخش‌های قابل‌هضم و بیزینسی تبدیل کنید"
        actions={<Btn onClick={() => setCreateOpen(true)}><FolderPlus className="h-4 w-4" /> گروه جدید</Btn>}
      />

      {/* own groups */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => {
          const pages = groupPages(project, g, today);
          const a = aggregate(pages, cur[0], cur[1]);
          const b = aggregate(pages, prev[0], prev[1]);
          const d = delta(a.clicks, b.clicks);
          return (
            <Card key={g.id} className="group relative">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/groups/${g.id}`} className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: g.color ?? '#64748b' }} />
                    <span className="text-[15px] font-extrabold text-slate-900 group-hover:text-emerald-700">{g.name}</span>
                  </span>
                  <span className="mt-1 block text-[10px] text-slate-400">
                    {g.kind === 'rule' ? `قانون: شامل «${g.rule}»` : 'دستی'} · {faNum(pages.length)} صفحه
                    {g.wpSynced && <span className="ms-1.5 inline-flex items-center gap-0.5 rounded-md bg-teal-50 px-1.5 py-0.5 text-[9px] font-bold text-teal-600"><Globe className="h-2.5 w-2.5" /> سینک وردپرس</span>}
                  </span>
                </Link>
                <div className="flex items-center gap-1">
                  {g.kind === 'manual' && <Badge tone="slate">دستی</Badge>}
                  {g.kind === 'rule' && <Badge tone="blue">قانون‌محور</Badge>}
                  <button onClick={() => setDelId(g.id)} className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600" title="حذف گروه"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[10px]">
                {[
                  ['کلیک', faNum(a.clicks), d],
                  ['ایمپرشن', faNum(a.impressions), undefined],
                  ['CTR', faPct(a.ctr), undefined],
                  ['پوزیشن', a.position != null ? faNum(a.position, 1) : '—', undefined],
                ].map(([l, v], i) => (
                  <div key={l as string} className="rounded-lg bg-slate-50 p-2">
                    <p className="text-slate-400">{l as string}</p>
                    <p className="mt-0.5 font-extrabold tabular-nums text-slate-800">{v as string}</p>
                    {i === 0 && <DeltaV view={deltaView(a.clicks, b.clicks)} size="xs" />}
                  </div>
                ))}
              </div>
              <Link href={`/groups/${g.id}`} className="mt-3 block rounded-xl bg-slate-50 py-2 text-center text-[11px] font-bold text-emerald-700 transition-colors hover:bg-emerald-50">
                داشبورد گروه →
              </Link>
            </Card>
          );
        })}
      </div>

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

      {/* create modal */}
      <CreateGroupModal open={createOpen} onClose={() => setCreateOpen(false)} />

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

// ------------------------------------------------------------------
// Create group modal
// ------------------------------------------------------------------
function CreateGroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch, today } = useApp();
  const project = useProject();
  const [tab, setTab] = useState<'manual' | 'rule'>('manual');
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [paste, setPaste] = useState('');
  const [rule, setRule] = useState('/blog/');
  const [note, setNote] = useState('');

  React.useEffect(() => {
    if (open) { setName(''); setColor(COLORS[0]); setSearch(''); setSelected([]); setPaste(''); setRule('/blog/'); setNote(''); setTab('manual'); }
  }, [open]);

  if (!project) return null;

  const pasteUrls = paste.split(/[\n,;\s]+/).map((s) => s.trim()).filter(Boolean);
  const matched = project.pages.filter((p) => p.url.toLowerCase().includes(rule.toLowerCase()));

  const filtered = project.pages.filter((p) =>
    !search.trim() || p.url.toLowerCase().includes(search.toLowerCase()) || p.title.toLowerCase().includes(search.toLowerCase())
  );

  const submit = () => {
    const id = `g-${newId()}`;
    if (tab === 'manual') {
      const all = Array.from(new Set([...selected, ...pasteUrls]));
      if (!name.trim() || all.length === 0) return;
          const group: Group = { id, name: name.trim(), kind: 'manual', pageIds: all, createdAt: today, color, note: note.trim() || undefined };
      dispatch({ type: 'ADD_GROUP', group });
    } else {
      if (!name.trim() || !rule.trim() || matched.length === 0) return;
      const group: Group = { id, name: name.trim(), kind: 'rule', rule: rule.trim(), pageIds: [], createdAt: today, color, note: note.trim() || undefined };
      dispatch({ type: 'ADD_GROUP', group });
    }
    onClose();
  };

  const toggle = (url: string) => {
    setSelected((s) => (s.includes(url) ? s.filter((u) => u !== url) : [...s, url]));
  };

  return (
    <Modal open={open} onClose={onClose} title="گروه جدید" wide>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Btn variant={tab === 'manual' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('manual')}><Users className="h-3.5 w-3.5" /> گروه‌بندی دستی</Btn>
          <Btn variant={tab === 'rule' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('rule')}><FileSpreadsheet className="h-3.5 w-3.5" /> قانون‌محور (Rule-based)</Btn>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="نام گروه">
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="مثلاً: مقالات پیلار" />
          </Field>
          <Field label="رنگ گروه">
            <div className="flex flex-wrap gap-1.5">
              {COLORS.map((c) => (
                <button key={c} onClick={() => setColor(c)} className={cx('h-6 w-6 rounded-full border-2 transition-transform', color === c ? 'scale-110 border-slate-800' : 'border-transparent')} style={{ background: c }} />
              ))}
            </div>
          </Field>
        </div>

        {tab === 'manual' ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="چسباندن لیست URL (هر خط یک URL)">
                <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} className={inputCls} dir="ltr" placeholder={'/blog/post-1\n/blog/post-2\n…'} />
              </Field>
              <div className="space-y-3">
                <Field label="آپلود CSV/Excel">
                  <input
                    type="file"
                    accept=".csv,.txt,.xlsx"
                    className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-600 file:me-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-[11px] file:font-bold file:text-slate-600"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const text = String(reader.result ?? '');
                        const urls = text.split(/[\n,;\s]+/).map((s) => s.trim()).filter((s) => s.startsWith('/') || s.includes(project.domain));
                        setPaste((p) => (p ? p + '\n' : '') + urls.join('\n'));
                      };
                      reader.readAsText(file);
                    }}
                  />
                </Field>
                <Field label="توضیح (اختیاری)">
                  <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="این گروه برای چیست؟" />
                </Field>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 p-2.5">
                <p className="text-xs font-bold text-slate-600">انتخاب از لیست صفحات</p>
                <div className="relative w-48">
                  <Search className="absolute inset-y-0 end-2.5 my-auto h-3.5 w-3.5 text-slate-400" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pe-8 ps-2.5 text-[11px] outline-none" placeholder="جست‌وجوی صفحه…" />
                </div>
              </div>
              <div className="max-h-44 overflow-y-auto p-1">
                {filtered.slice(0, 60).map((p) => (
                  <label key={p.url} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                    <input type="checkbox" checked={selected.includes(p.url)} onChange={() => toggle(p.url)} className="accent-emerald-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-semibold text-slate-700">{p.title}</span>
                      <span className="block truncate font-mono text-[9px] text-slate-400" dir="ltr">{p.url}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500">صفحات انتخابی: {faNum(selected.length + pasteUrls.length)}</span>
              {(selected.length > 0 || pasteUrls.length > 0) && (
                <button onClick={() => { setSelected([]); setPaste(''); }} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                  <X className="h-3 w-3" /> پاک‌کردن همه
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <Field label="قانون عضویت — URL شامل این متن باشد">
              <input value={rule} onChange={(e) => setRule(e.target.value)} className={inputCls} dir="ltr" placeholder="/blog/ یا /product/ یا /landing/" />
            </Field>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-xs font-bold text-emerald-700">پیش‌نمایش زنده: <span className="tabular-nums">{faNum(matched.length)}</span> صفحه با این قانون هم‌خوانی دارد</p>
              <div className="mt-1.5 max-h-28 overflow-y-auto">
                {matched.slice(0, 12).map((p) => (
                  <p key={p.url} className="truncate font-mono text-[10px] text-emerald-800/80" dir="ltr">{p.url}</p>
                ))}
              </div>
            </div>
            <Field label="توضیح (اختیاری)">
              <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="مثلاً: تکسونومی وردپرس — دسته مقالات" />
            </Field>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>انصراف</Btn>
          <Btn onClick={submit} disabled={!name.trim() || (tab === 'manual' ? selected.length + pasteUrls.length === 0 : matched.length === 0)}>
            ساخت گروه
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
