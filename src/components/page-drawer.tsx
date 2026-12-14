'use client';

import React, { useMemo, useState } from 'react';
import { ExternalLink, Globe, PenLine, Plus, Tag as TagIcon, X, Zap } from 'lucide-react';
import type { Annotation, Page } from '@/lib/types';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '@/lib/types';
import { useApp, useProject } from '@/lib/store';
import { pageAgg, aggregate, faDate, faNum, faPct, windowPair, dataEnd, deltaView } from '@/lib/calc';
import { GSCChart } from '@/components/charts';
import { AnnotationEffect, AnnotationForm, EffectModal } from '@/components/annotation';
import { CreateTaskModal } from '@/components/task';
import { Badge, Btn, DeltaV, Modal, PosDelta, TableShell, Td, Th, Tr, cx } from '@/components/ui';

export function PageDrawer({ url, onClose }: { url: string | null; onClose: () => void }) {
  const { state, today } = useApp();
  const project = useProject();
  const [showAnn, setShowAnn] = useState(true);
  const [annForm, setAnnForm] = useState(false);
  const [taskForm, setTaskForm] = useState(false);
  const [effectAnn, setEffectAnn] = useState<Annotation | null>(null);

  const page = project?.pages.find((p) => p.url === url) ?? null;
  const period = state?.period ?? 28;
  const { cur, prev } = windowPair(period, today);
  const agg = useMemo(() => (page ? pageAgg(page, cur[0], cur[1]) : null), [page, cur]);
  const prevAgg = useMemo(() => (page ? pageAgg(page, prev[0], prev[1]) : null), [page, prev]);
  const siteEx = useMemo(() => (project ? aggregate(project.pages.filter((p) => p.url !== url), cur[0], cur[1]) : null), [project, url, cur]);
  const siteExPrev = useMemo(() => (project ? aggregate(project.pages.filter((p) => p.url !== url), prev[0], prev[1]) : null), [project, url, prev]);

  if (!project || !url || !page || !agg || !prevAgg || !siteEx || !siteExPrev) return null;
  const pageAnn = project.annotations.filter((a) => a.pageUrl === url || a.scope === 'site');

  return (
    <>
      <div className="fixed inset-0 z-40 flex justify-start bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose}>
        <div
          className="h-full w-full max-w-[560px] overflow-y-auto bg-[#f8fafc] shadow-2xl animate-fade-up"
          onClick={(e) => e.stopPropagation()}
        >
          {/* header */}
          <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 px-5 py-4 backdrop-blur">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-base font-extrabold text-slate-900">{page.title}</h2>
                  <KindBadge page={page} />
                </div>
                <a href={`https://${project.domain}${page.url}`} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 font-mono text-[11px] text-slate-400 hover:text-emerald-600" dir="ltr">
                  {project.domain}{page.url} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => setAnnForm(true)}><PenLine className="h-3.5 w-3.5" /> حاشیه‌نویسی</Btn>
              <Btn size="sm" variant="soft" onClick={() => setTaskForm(true)}><Plus className="h-3.5 w-3.5" /> ساخت تسک</Btn>
              {page.wp && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-700">
                  <Globe className="h-3.5 w-3.5" /> وردپرس #{page.wp.postId}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-4 p-5">
          {/* KPIs — §۰.۳: «جدید» بدون درصد؛ «—» وقتی هر دو صفر؛ پوزیشن با اختلاف رتبه */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">کلیک <span className="text-[9px]">({faNum(period)} روز)</span></p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-extrabold tabular-nums text-slate-900">{faNum(agg.clicks)}</span>
                <DeltaV view={deltaView(agg.clicks, prevAgg.clicks)} size="xs" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">ایمپرشن <span className="text-[9px]">({faNum(period)} روز)</span></p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-extrabold tabular-nums text-slate-900">{faNum(agg.impressions)}</span>
                <DeltaV view={deltaView(agg.impressions, prevAgg.impressions)} size="xs" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">CTR <span className="text-[9px]">({faNum(period)} روز)</span></p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-extrabold tabular-nums text-slate-900">{faPct(agg.ctr)}</span>
                <DeltaV view={deltaView(agg.ctr, prevAgg.ctr)} size="xs" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] text-slate-500">پوزیشن <span className="text-[9px]">({faNum(period)} روز)</span></p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-extrabold tabular-nums text-slate-900">{agg.position != null ? faNum(agg.position, 1) : '—'}</span>
                <PosDelta cur={agg.position} prev={prevAgg.position} size="xs" />
              </div>
            </div>
          </div>

            {/* site control hint */}
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <span className="text-[11px] font-bold text-slate-600">
                <Zap className="me-1 inline h-3.5 w-3.5 text-amber-500" />
                مقایسه با بقیه سایت در همین دوره:
              </span>
              <span className="flex items-center gap-3 text-[11px] text-slate-500">
                این صفحه <DeltaV view={deltaView(agg.clicks, prevAgg.clicks)} size="xs" />
                <span className="text-slate-300">|</span>
                بقیه سایت <DeltaV view={deltaView(siteEx.clicks, siteExPrev.clicks)} size="xs" />
              </span>
            </div>

            {/* trend chart — GSC style */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-bold text-slate-700">روند عملکرد صفحه — ۹۰ روز اخیر</p>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <input type="checkbox" checked={showAnn} onChange={(e) => setShowAnn(e.target.checked)} className="accent-emerald-600" />
                  لایه حاشیه‌نویسی‌ها
                </label>
              </div>
              <GSCChart
                pages={[page]}
                today={dataEnd(today)}
                annotations={pageAnn}
                showAnnotations={showAnn}
                onAnnotationClick={(a) => setEffectAnn(a)}
                height={260}
              />
            </div>

            {/* queries */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-slate-700">
                <TagIcon className="h-4 w-4 text-slate-400" /> برترین کوئری‌ها (۲۸ روز اخیر)
                <span className="ms-auto text-[10px] font-bold text-slate-400">داده تا {faDate(dataEnd(today))}</span>
              </p>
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
                  {page.queries.slice(0, 8).map((q) => (
                    <Tr key={q.q}>
                      <Td className="font-semibold">
                        {q.q} {q.money && <Badge tone="amber" className="ms-1">پولساز</Badge>}
                      </Td>
                      <Td className="tabular-nums">{faNum(q.clicks)}</Td>
                      <Td className="tabular-nums">{faNum(q.impressions)}</Td>
                      <Td className="tabular-nums font-bold">{faNum(q.position, 1)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableShell>
            </div>

            {/* WP meta */}
            {page.wp && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-teal-800">
                  <Globe className="h-4 w-4" /> اطلاعات سینک‌شده از وردپرس
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-teal-900">
                  <p>Post ID: <b>#{faNum(page.wp.postId)}</b></p>
                  <p>وضعیت: <b>{page.wp.status === 'publish' ? 'منتشرشده' : page.wp.status === 'draft' ? 'پیش‌نویس' : 'حذف‌شده'}</b></p>
                  <p>آخرین ویرایش: <b>{faDate(page.wp.lastModified)}</b></p>
                  <p>دسته‌ها: <b>{page.wp.taxonomies.join('، ')}</b></p>
                </div>
                {page.wp.yoast && (
                  <div className="mt-2 space-y-1 rounded-xl bg-white/70 p-2.5 font-mono text-[10px] text-slate-600" dir="ltr">
                    <p>Yoast Title: {page.wp.yoast.title}</p>
                    <p>Canonical: {page.wp.yoast.canonical}</p>
                    <p>Noindex: {page.wp.yoast.noindex ? 'true (!)' : 'false'} · Schema: {page.wp.yoast.schema ? 'OK' : 'missing'}</p>
                  </div>
                )}
              </div>
            )}

            {/* annotations timeline */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="mb-2.5 text-[13px] font-bold text-slate-700">حاشیه‌نویسی‌های این صفحه و کل سایت</p>
              <div className="space-y-2.5">
                {pageAnn.length === 0 && <p className="rounded-xl bg-slate-50 p-3 text-center text-[11px] text-slate-400">هنوز حاشیه‌نویسی‌ای روی این صفحه ثبت نشده — اولین را ثبت کنید تا اثرش را بعداً اندازه بگیریم.</p>}
                {[...pageAnn].sort((a, b) => b.date.localeCompare(a.date)).map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-100">
                    <div className="flex items-center justify-between gap-2 p-2.5">
                      <AnnInline a={a} />
                    </div>
                    <div className="border-t border-slate-50 p-3">
                      <AnnotationEffect ann={a} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <AnnotationForm open={annForm} onClose={() => setAnnForm(false)} defaultPageUrl={url} />
      <CreateTaskModal open={taskForm} onClose={() => setTaskForm(false)} pageUrl={url} source="page" />
      <EffectModal ann={effectAnn} onClose={() => setEffectAnn(null)} />
    </>
  );
}

function AnnInline({ a }: { a: Annotation }) {
  const project = useProject();
  const groupName = a.scope === 'group' ? project?.groups.find((g) => g.id === a.groupId)?.name : undefined;
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px]" style={{ background: CATEGORY_COLOR[a.category] }} />
      <span className="text-xs font-bold text-slate-800">{CATEGORY_LABEL[a.category]}</span>
      <span className="text-[10px] text-slate-400">{faDate(a.date)}</span>
      {a.scope === 'site' && <Badge tone="slate">کل سایت</Badge>}
      {a.scope === 'group' && groupName && <Badge tone="blue">گروه: {groupName}</Badge>}
      <span className="w-full truncate text-[11px] text-slate-500">{a.note}</span>
    </span>
  );
}

function KindBadge({ page }: { page: Page }) {
  const map: Record<string, string> = {
    blog: 'مقاله', product: 'محصول', landing: 'لندینگ', category: 'دسته‌بندی', news: 'خبر', guide: 'راهنما', service: 'خدمت',
  };
  const tones: Record<string, 'blue' | 'amber' | 'cyan' | 'purple' | 'red' | 'green' | 'teal'> = {
    blog: 'blue', product: 'amber', landing: 'cyan', category: 'purple', news: 'red', guide: 'green', service: 'teal',
  };
  return <Badge tone={tones[page.kind]}>{map[page.kind]}</Badge>;
}
