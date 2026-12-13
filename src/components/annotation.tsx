'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Ban, Calendar, CheckCircle2, FlaskConical, Info, Layers, Trash2, Zap } from 'lucide-react';
import type { Annotation, AnnotationCategory } from '@/lib/types';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '@/lib/types';
import { useApp, useProject, newId } from '@/lib/store';
import { effectReport, faDate, faNum, faPct, faSignedPct, addDays, daysBetween } from '@/lib/calc';
import { Badge, Btn, Field, Modal, TableShell, Td, Th, Tr, cx, inputCls } from '@/components/ui';

const CATS: { id: AnnotationCategory; label: string }[] = [
  { id: 'content', label: 'آپدیت محتوا' },
  { id: 'title', label: 'تغییر Title/Meta' },
  { id: 'technical', label: 'رفع تکنیکال' },
  { id: 'link', label: 'لینک‌سازی' },
  { id: 'google', label: 'آپدیت گوگل' },
  { id: 'uiux', label: 'تغییر UI/UX' },
];

// ------------------------------------------------------------------
// Add annotation modal
// ------------------------------------------------------------------
export function AnnotationForm({ open, onClose, defaultPageUrl }: { open: boolean; onClose: () => void; defaultPageUrl?: string | null }) {
  const { dispatch, today } = useApp();
  const project = useProject();
  const [scope, setScope] = useState<'page' | 'site'>(defaultPageUrl ? 'page' : 'site');
  const [pageUrl, setPageUrl] = useState(defaultPageUrl ?? '');
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState<AnnotationCategory>('content');
  const [note, setNote] = useState('');

  React.useEffect(() => {
    if (open) {
      setScope(defaultPageUrl ? 'page' : 'site');
      setPageUrl(defaultPageUrl ?? '');
      setDate(today);
      setCategory('content');
      setNote('');
    }
  }, [open, defaultPageUrl, today]);

  if (!project) return null;

  const submit = () => {
    if (!note.trim()) return;
    const ann: Annotation = {
      id: `an-${newId()}`,
      scope,
      pageUrl: scope === 'page' ? pageUrl : undefined,
      date,
      category,
      note: note.trim(),
      source: 'user',
    };
    dispatch({ type: 'ADD_ANNOTATION', ann });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="ثبت حاشیه‌نویسی جدید">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Btn variant={scope === 'page' ? 'primary' : 'outline'} size="sm" onClick={() => setScope('page')}>روی یک صفحه</Btn>
          <Btn variant={scope === 'site' ? 'primary' : 'outline'} size="sm" onClick={() => setScope('site')}>کل سایت</Btn>
        </div>
        {scope === 'page' && (
          <Field label="URL صفحه">
            <select value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} className={inputCls}>
              <option value="">— انتخاب صفحه —</option>
              {project.pages.map((p) => (
                <option key={p.url} value={p.url}>{p.url} — {p.title}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="تاریخ">
          <div className="flex items-center gap-2">
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-600">{faDate(date)}</span>
          </div>
        </Field>
        <Field label="نوع فعالیت">
          <div className="flex flex-wrap gap-1.5">
            {CATS.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={cx(
                  'rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors',
                  category === c.id ? 'text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                )}
                style={category === c.id ? { background: CATEGORY_COLOR[c.id] } : undefined}
              >
                {c.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="توضیح">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="مثلاً: Title صفحه را با کلمه کلیدی اصلی بازنویسی کردم" className={inputCls} />
        </Field>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>انصراف</Btn>
          <Btn onClick={submit} disabled={!note.trim() || (scope === 'page' && !pageUrl)}>ثبت روی نمودار</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------
// Annotation chip
// ------------------------------------------------------------------
export function AnnotationChip({ a, onClick }: { a: Annotation; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-start gap-2.5 rounded-xl border border-slate-100 bg-white p-2.5 text-start transition-colors hover:border-slate-200 hover:bg-slate-50">
      <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] border" style={{ borderColor: CATEGORY_COLOR[a.category], background: `${CATEGORY_COLOR[a.category]}22` }} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-800">{CATEGORY_LABEL[a.category]}</span>
          <span className="text-[10px] text-slate-400">{faDate(a.date)}</span>
          {a.source !== 'user' && (
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
              {a.source === 'wp' ? 'خودکار/وردپرس' : 'خودکار/تسک'}
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">{a.note}</span>
      </span>
    </button>
  );
}

// ------------------------------------------------------------------
// Effect report (گزارش اثر) — the heart
// ------------------------------------------------------------------
export function AnnotationEffect({ ann }: { ann: Annotation }) {
  const { state, today } = useApp();
  const project = useProject();
  const [win, setWin] = useState<14 | 28>(28);
  const [minWait, setMinWait] = useState(false);

  const report = useMemo(() => {
    if (!project) return null;
    void minWait;
    return effectReport(ann, project.pages, project.annotations, win, today);
  }, [project, ann, win, today, minWait, state]);

  if (!project || !report) return null;

  const verdictMeta: Record<string, { label: string; tone: string; icon: React.ReactNode }> = {
    positive: { label: 'اثر مثبت معنادار', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: <CheckCircle2 className="h-4 w-4" /> },
    negative: { label: 'اثر منفی', tone: 'bg-rose-50 text-rose-700 border-rose-200', icon: <Ban className="h-4 w-4" /> },
    neutral: { label: 'بدون اثر قابل‌توجه', tone: 'bg-slate-100 text-slate-600 border-slate-200', icon: <Info className="h-4 w-4" /> },
    insufficient: { label: 'داده کافی نیست', tone: 'bg-amber-50 text-amber-700 border-amber-200', icon: <FlaskConical className="h-4 w-4" /> },
    concurrent: { label: 'چند تغییر هم‌زمان — تفکیک اثرها ممکن نیست', tone: 'bg-purple-50 text-purple-700 border-purple-200', icon: <Layers className="h-4 w-4" /> },
  };
  const vm = verdictMeta[report.verdict];
  const daysLeft = win - daysBetween(ann.date, today);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rotate-45 rounded-[2px]" style={{ background: CATEGORY_COLOR[ann.category] }} />
          <p className="text-sm font-bold text-slate-800">گزارش اثر — {CATEGORY_LABEL[ann.category]}</p>
          <span className="text-[11px] text-slate-400">{faDate(ann.date)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {[14, 28].map((w) => (
            <button
              key={w}
              onClick={() => setWin(w as 14 | 28)}
              className={cx('rounded-lg px-2.5 py-1 text-[11px] font-bold', win === w ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}
            >
              پنجره {w} روزه
            </button>
          ))}
        </div>
      </div>

      <div className="p-4">
        <div className={cx('mb-4 flex items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-bold', vm.tone)}>
          {vm.icon}
          {vm.label}
          {report.verdict === 'insufficient' && <span className="text-[11px] font-medium">({faNum(daysLeft)} روز تا گزارش نهایی)</span>}
        </div>

        <TableShell>
          <thead className="bg-slate-50/60">
            <tr>
              <Th>متریک</Th>
              <Th>قبل از تغییر</Th>
              <Th>بعد از تغییر</Th>
              <Th>تغییر</Th>
            </tr>
          </thead>
          <tbody>
            <Tr>
              <Td className="font-semibold">کلیک</Td>
              <Td className="tabular-nums">{faNum(report.before.clicks)}</Td>
              <Td className="font-bold tabular-nums">{faNum(report.after.clicks)}</Td>
              <Td><DeltaBox v={(report.after.clicks - report.before.clicks) / Math.max(1, report.before.clicks)} /></Td>
            </Tr>
            <Tr>
              <Td className="font-semibold">ایمپرشن</Td>
              <Td className="tabular-nums">{faNum(report.before.impressions)}</Td>
              <Td className="font-bold tabular-nums">{faNum(report.after.impressions)}</Td>
              <Td><DeltaBox v={(report.after.impressions - report.before.impressions) / Math.max(1, report.before.impressions)} /></Td>
            </Tr>
            <Tr>
              <Td className="font-semibold">CTR</Td>
              <Td className="tabular-nums">{faPct(report.before.ctr)}</Td>
              <Td className="font-bold tabular-nums">{faPct(report.after.ctr)}</Td>
              <Td><DeltaBox v={(report.after.ctr - report.before.ctr) / Math.max(0.0001, report.before.ctr)} /></Td>
            </Tr>
            <Tr>
              <Td className="font-semibold">میانگین پوزیشن</Td>
              <Td className="tabular-nums">{report.before.position != null ? faNum(report.before.position, 1) : '—'}</Td>
              <Td className="font-bold tabular-nums">{report.after.position != null ? faNum(report.after.position, 1) : '—'}</Td>
              <Td>
                {report.before.position != null && report.after.position != null && (
                  <span className={cx('text-xs font-bold tabular-nums', report.after.position < report.before.position ? 'text-emerald-600' : 'text-rose-600')}>
                    {report.after.position < report.before.position ? '↑' : '↓'} {faNum(Math.abs(report.after.position - report.before.position), 1)}
                  </span>
                )}
              </Td>
            </Tr>
          </tbody>
        </TableShell>

        {/* control group comparison */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              مقایسه با گروه کنترل (کل سایت بدون این صفحه)
            </p>
            <Badge tone="blue">تمایز اصلی سئویار</Badge>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-white p-2">
              <p className="text-[10px] text-slate-400">این صفحه</p>
              <p className={cx('text-sm font-extrabold tabular-nums', report.pageDelta > 0 ? 'text-emerald-600' : report.pageDelta < 0 ? 'text-rose-600' : 'text-slate-500')}>
                {report.verdict === 'insufficient' ? '—' : faSignedPct(report.pageDelta)}
              </p>
            </div>
            <div className="rounded-lg bg-white p-2">
              <p className="text-[10px] text-slate-400">بقیه سایت</p>
              <p className={cx('text-sm font-extrabold tabular-nums', report.controlDelta > 0 ? 'text-emerald-600' : report.controlDelta < 0 ? 'text-rose-600' : 'text-slate-500')}>
                {report.verdict === 'insufficient' ? '—' : faSignedPct(report.controlDelta)}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            اگر کل سایت ۱۰٪ رشد کند و صفحه تغییر‌کرده ۱۲٪، اثر واقعی تغییر کوچک است؛ اینجا تفاوت واقعی محاسبه می‌شود.
          </p>
        </div>

        {report.verdict === 'concurrent' && report.otherAnnotations.length > 0 && (
          <div className="mt-3 rounded-xl border border-purple-200 bg-purple-50/60 p-3">
            <p className="text-xs font-bold text-purple-800">تغییرهای هم‌زمان در همین بازه:</p>
            <ul className="mt-1.5 space-y-1">
              {report.otherAnnotations.map((o) => (
                <li key={o.id} className="flex items-center gap-1.5 text-[11px] text-purple-700">
                  <span className="inline-block h-2 w-2 rotate-45" style={{ background: CATEGORY_COLOR[o.category] }} />
                  {faDate(o.date)} — {CATEGORY_LABEL[o.category]}: {o.note.slice(0, 60)}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400">
          <AlertTriangle className="h-3 w-3" />
          همبستگی ≠ علیت؛ اگر چند annotation در بازه مشابه رخ داده باشد، اثرها قابل تفکیک نیستند.
        </p>

        <div className="mt-2 text-[10px] text-slate-400">
          دوره بررسی: بعد از ۷ و ۲۸ روز از تغییر، گزارش اثر خودکار ساخته و اعلان می‌شود.
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Effect report in a modal (from chart annotation click)
// ------------------------------------------------------------------
export function EffectModal({ ann, onClose }: { ann: Annotation | null; onClose: () => void }) {
  if (!ann) return null;
  return (
    <Modal open onClose={onClose} title="گزارش اثر حاشیه‌نویسی" wide>
      <AnnotationEffect ann={ann} />
    </Modal>
  );
}

function DeltaBox({ v }: { v: number }) {
  return (
    <span className={cx('text-xs font-bold tabular-nums', v > 0.001 ? 'text-emerald-600' : v < -0.001 ? 'text-rose-600' : 'text-slate-400')}>
      {faSignedPct(v)}
    </span>
  );
}

// ------------------------------------------------------------------
// Annotation list item (in annotations page)
// ------------------------------------------------------------------
export function AnnotationItem({ a, onDelete, defaultOpen }: { a: Annotation; onDelete?: () => void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white">
      <AnnotationChipWithActions a={a} onClick={() => setOpen(!open)} onDelete={onDelete} expanded={open} />
      {open && (
        <div className="border-t border-slate-100 p-4">
          <AnnotationEffect ann={a} />
        </div>
      )}
    </div>
  );
}

function AnnotationChipWithActions({ a, onClick, onDelete, expanded }: { a: Annotation; onClick?: () => void; onDelete?: () => void; expanded?: boolean }) {
  return (
    <div className="flex items-start gap-2.5 p-3">
      <button onClick={onClick} className="flex min-w-0 flex-1 items-start gap-2.5 text-start">
        <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] border" style={{ borderColor: CATEGORY_COLOR[a.category], background: `${CATEGORY_COLOR[a.category]}22` }} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-800">{CATEGORY_LABEL[a.category]}</span>
            <span className="text-[10px] text-slate-400">{faDate(a.date)}</span>
            {a.scope === 'site' && <Badge tone="slate">کل سایت</Badge>}
            {a.source !== 'user' && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
                {a.source === 'wp' ? 'خودکار/وردپرس' : 'خودکار/تسک'}
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-slate-500">{a.note}</span>
          {a.pageUrl && <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-400" dir="ltr">{a.pageUrl}</span>}
        </span>
        <span className="shrink-0 self-center text-[10px] text-slate-400">{expanded ? 'بستن ▲' : 'گزارش اثر ▼'}</span>
      </button>
      {onDelete && (
        <button onClick={onDelete} title="حذف" className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function AnnotationIconLegend() {
  const items = (Object.keys(CATEGORY_LABEL) as AnnotationCategory[]).filter((c) => c !== 'wpauto' && c !== 'task');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {items.map((c) => (
        <span key={c} className="flex items-center gap-1 text-[10px] font-medium text-slate-500">
          <span className="inline-block h-2 w-2 rotate-45 rounded-[1px]" style={{ background: CATEGORY_COLOR[c] }} />
          {CATEGORY_LABEL[c]}
        </span>
      ))}
    </div>
  );
}

export function nextReportDate(date: string, days: number, today: string): string {
  return addDays(date, days) > today ? addDays(date, days) : today;
}
