'use client';

import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '@/lib/types';
import type { Annotation, AnnotationCategory } from '@/lib/types';
import { faDate, faNum } from '@/lib/calc';
import { Badge, Btn, Card, Loader, PageHeader, Tabs, cx } from '@/components/ui';
import { AnnotationItem, AnnotationForm, AnnotationIconLegend } from '@/components/annotation';

type CatFilter = 'all' | 'page' | 'site' | 'group' | 'auto';

export default function AnnotationsPage() {
  const { state, dispatch } = useApp();
  const project = useProject();
  const [catFilter, setCatFilter] = useState<CatFilter>('all');
  const [cat, setCat] = useState<AnnotationCategory | 'all'>('all');
  const [formOpen, setFormOpen] = useState(false);

  if (!state || !project) return <Loader />;

  let items: Annotation[] = project.annotations;
  if (catFilter === 'page') items = items.filter((a) => a.scope === 'page');
  if (catFilter === 'site') items = items.filter((a) => a.scope === 'site');
  if (catFilter === 'group') items = items.filter((a) => a.scope === 'group');
  if (catFilter === 'auto') items = items.filter((a) => a.source !== 'user');
  if (cat !== 'all') items = items.filter((a) => a.category === cat);

  items = [...items].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div>
      <PageHeader
        title="حاشیه‌نویسی و تاریخچه تغییرات"
        sub="هر کاری که انجام می‌دهید روی نمودار ثبت کنید تا بفهمید چه اثری روی ترافیک داشته — اثبات اثربخشی فعالیت‌های سئو"
        actions={<Btn onClick={() => setFormOpen(true)}><Plus className="h-4 w-4" /> ثبت حاشیه‌نویسی</Btn>}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'all', label: 'همه', count: project.annotations.length },
            { id: 'page', label: 'روی صفحه', count: project.annotations.filter((a) => a.scope === 'page').length },
            { id: 'group', label: 'روی گروه', count: project.annotations.filter((a) => a.scope === 'group').length },
            { id: 'site', label: 'کل سایت', count: project.annotations.filter((a) => a.scope === 'site').length },
            { id: 'auto', label: 'خودکار (وردپرس/تسک)', count: project.annotations.filter((a) => a.source !== 'user').length },
          ]}
          value={catFilter}
          onChange={setCatFilter}
        />
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value as AnnotationCategory | 'all')}
          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="all">همه دسته‌ها</option>
          {(Object.keys(CATEGORY_LABEL) as AnnotationCategory[]).map((c) => (
            <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
          ))}
        </select>
      </div>

      <div className="mb-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <AnnotationIconLegend />
        <p className="text-[10px] text-slate-400">{faNum(items.length)} رکورد</p>
      </div>

      <div className="space-y-3">
        {items.map((a) => (
          <AnnotationItem
            key={a.id}
            a={a}
            onDelete={() => dispatch({ type: 'DELETE_ANNOTATION', id: a.id })}
          />
        ))}
        {items.length === 0 && (
          <Card><p className="py-8 text-center text-sm text-slate-400">حاشیه‌نویسی‌ای با این فیلترها پیدا نشد</p></Card>
        )}
      </div>

      <AnnotationForm open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
