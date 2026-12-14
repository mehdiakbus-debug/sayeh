'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Ban, Calendar, CheckCircle2, Clock, FlaskConical, Info, Layers, Trash2, Zap } from 'lucide-react';
import type { Annotation, AnnotationCategory } from '@/lib/types';
import { CATEGORY_COLOR, CATEGORY_LABEL, getThresholds } from '@/lib/types';
import { useApp, useProject, newId } from '@/lib/store';
import { effectReport, reviewSlots, deltaView, posDeltaView, dataEnd, faDate, faNum, faPct, faSignedPct, addDays } from '@/lib/calc';
import { Badge, Btn, DeltaV, Field, Modal, TableShell, Td, Th, Tr, cx, inputCls } from '@/components/ui';

const CATS: { id: AnnotationCategory; label: string }[] = [
  { id: 'content', label: 'آپدیت محتوا' },
  { id: 'title', label: 'تغییر Title/Meta' },
  { id: 'technical', label: 'رفع تکنیکال' },
  { id: 'link', label: 'لینک‌سازی' },
  { id: 'google', label: 'آپدیت گوگل' },
  { id: 'uiux', label: 'تغییر UI/UX' },
  { id: 'other', label: 'سایر' },
];

// ------------------------------------------------------------------
// Add annotation modal — scope: کل سایت / یک صفحه / یک گروه + دسته «سایر» با توضیح آزاد
// ------------------------------------------------------------------
export function AnnotationForm({ open, onClose, defaultPageUrl, defaultGroupId }: { open: boolean; onClose: () => void; defaultPageUrl?: string | null; defaultGroupId?: string | null }) {
  const { dispatch, today } = useApp();
  const project = useProject();
  const [scope, setScope] = useState<'page' | 'site' | 'group'>(defaultPageUrl ? 'page' : defaultGroupId ? 'group' : 'site');
  const [pageUrl, setPageUrl] = useState(defaultPageUrl ?? '');
  const [groupId, setGroupId] = useState(defaultGroupId ?? '');
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState<AnnotationCategory>('content');
  const [note, setNote] = useState('');

  React.useEffect(() => {
    if (open) {
      setScope(defaultPageUrl ? 'page' : defaultGroupId ? 'group' : 'site');
      setPageUrl(defaultPageUrl ?? '');
      setGroupId(defaultGroupId ?? (project?.groups[0]?.id ?? ''));
      setDate(today);
      setCategory('content');
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultPageUrl, defaultGroupId, today]);

  if (!project) return null;

  const submit = () => {
    if (!note.trim()) return;
    const ann: Annotation = {
      id: `an-${newId()}`,
      scope,
      pageUrl: scope === 'page' ? pageUrl : undefined,
      groupId: scope === 'group' ? groupId : undefined,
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
        <div className="flex flex-wrap items-center gap-2">
          <Btn variant={scope === 'page' ? 'primary' : 'outline'} size="sm" onClick={() => setScope('page')}>روی یک صفحه</Btn>
          <Btn variant={scope === 'group' ? 'primary' : 'outline'} size="sm" onClick={() => setScope('group')}>روی یک گروه</Btn>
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
        {scope === 'group' && (
          <Field label="گروه">
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={inputCls}>
              <option value="">— انتخاب گروه —</option>
              {project.groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name} ({g.kind === 'rule' ? 'قانون‌محور' : 'دستی'} · {g.pageIds.length} صفحه)</option>
              ))}
            </select>
            <span className="mt-1 block text-[10px] leading-relaxed text-slate-400">
              حاشیه‌نویسی روی کل گروه اعمال می‌شود و در داشبورد همان گروه روی نمودار نمایش داده می‌شود؛ گزارش اثر آن با «بقیه سایت» به‌عنوان گروه کنترل محاسبه می‌گردد.
            </span>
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
        <Field label={category === 'other' ? 'توضیح فعالیت (دسته «سایر» — هر کاری که انجام دادید همین‌جا بنویسید)' : 'توضیح'}>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder={category === 'other' ? 'مثلاً: کمپین اینستاگرام راه انداختیم و ترافیک برند زیاد شد' : 'مثلاً: Title صفحه را با کلمه کلیدی اصلی بازنویسی کردم'}
            className={inputCls}
          />
          {category === 'other' && (
            <span className="mt-1 block text-[10px] leading-relaxed text-slate-400">
              در دسته «سایر» هیچ فعالیت ثابتی تحمیل نمی‌شود — متن شما عیناً به‌عنوان حاشیه‌نویسی روی نمودار ثبت می‌شود.
            </span>
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>انصراف</Btn>
          <Btn
            onClick={submit}
            disabled={!note.trim() || (scope === 'page' && !pageUrl) || (scope === 'group' && !groupId)}
          >
            ثبت روی نمودار
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------
// Annotation chip
// ------------------------------------------------------------------
export function AnnotationChip({ a, onClick }: { a: Annotation; onClick?: () => void }) {
  const project = useProject();
  const groupName = a.scope === 'group' ? project?.groups.find((g) => g.id === a.groupId)?.name : undefined;
  return (
    <button onClick={onClick} className="flex w-full items-start gap-2.5 rounded-xl border border-slate-100 bg-white p-2.5 text-start transition-colors hover:border-slate-200 hover:bg-slate-50">
      <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] border" style={{ borderColor: CATEGORY_COLOR[a.category], background: `${CATEGORY_COLOR[a.category]}22` }} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-800">{CATEGORY_LABEL[a.category]}</span>
          <span className="text-[10px] text-slate-400">{faDate(a.date)}</span>
          {a.scope === 'site' && <Badge tone="slate">کل سایت</Badge>}
          {a.scope === 'group' && groupName && <Badge tone="blue">گروه: {groupName}</Badge>}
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
// Effect report (گزارش اثر §۳.۳) — موتور کامل: کنترل + AdjustedLift + نویز σ
// ------------------------------------------------------------------
export function AnnotationEffect({ ann }: { ann: Annotation }) {
  const { state, today } = useApp();
  const project = useProject();
  const th = getThresholds(project);
  const [n, setN] = useState(th.impactDefaultN);
  const [skip, setSkip] = useState(th.impactDefaultSkip);

  const report = useMemo(() => {
    if (!project) return null;
    return effectReport(ann, project.pages, project.annotations, n, today, { skip, groups: project.groups });
  }, [project, ann, n, skip, today, state]);

  if (!project || !report) return null;

  const E = dataEnd(today);
  const slots = reviewSlots(ann, today);

  // ---------- بنر وضعیت / Verdict ----------
  const bannerMeta: Record<string, { label: string; tone: string; icon: React.ReactNode; sub?: string }> = {
    waiting: { label: 'در انتظار داده', tone: 'bg-amber-50 text-amber-700 border-amber-200', icon: <Clock className="h-4 w-4" />, sub: `گزارش فقط وقتی ساخته می‌شود که T+N+skip ≤ E باشد — ${faNum(Math.max(0, report.daysToReady))} روز مانده` },
    insufficient: { label: 'داده کافی نیست', tone: 'bg-amber-50 text-amber-700 border-amber-200', icon: <FlaskConical className="h-4 w-4" />, sub: `Σclicks قبل از تغییر باید حداقل ${faNum(100)} باشد (اکنون ${faNum(report.before.clicks)}) و ≥۸۰٪ روزهای پنجره داده داشته باشند` },
    concurrent: { label: 'چند تغییر هم‌زمان رخ داده؛ اثرها قابل تفکیک نیست', tone: 'bg-purple-50 text-purple-700 border-purple-200', icon: <Layers className="h-4 w-4" /> },
    ok: {
      label: report.verdict === 'positive' ? 'اثر مثبت معنادار' : report.verdict === 'negative' ? 'اثر منفی' : report.verdict === 'neutral' ? 'در محدوده نوسان عادی / بدون اثر قابل‌توجه' : 'نتیجه‌گیری نشده',
      tone: report.verdict === 'positive' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : report.verdict === 'negative' ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-slate-100 text-slate-600 border-slate-200',
      icon: report.verdict === 'positive' ? <CheckCircle2 className="h-4 w-4" /> : report.verdict === 'negative' ? <Ban className="h-4 w-4" /> : <Info className="h-4 w-4" />,
      sub: report.verdict === 'none' ? 'سطح اطمینان برای نتیجه‌گیری کافی نیست (σ تاریخی)' : undefined,
    },
  };
  const bm = bannerMeta[report.status] ?? bannerMeta.ok;

  const confLabel = report.noise.level === 'high' ? 'اثر محتمل' : report.noise.level === 'medium' ? 'اثر ضعیف/نامطمئن' : report.noise.level === 'low' ? 'در محدوده نوسان عادی' : 'اطمینان قابل محاسبه نیست';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rotate-45 rounded-[2px]" style={{ background: CATEGORY_COLOR[ann.category] }} />
          <p className="text-sm font-bold text-slate-800">گزارش اثر — {CATEGORY_LABEL[ann.category]}</p>
          <span className="text-[11px] text-slate-400">{faDate(ann.date)}</span>
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">داده تا {faDate(E)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {/* پنجره N ∈ {۷، ۱۴، ۲۸} — پیش‌فرض ۱۴ ⚙️ */}
          {[7, 14, 28].map((w) => (
            <button
              key={w}
              onClick={() => setN(w)}
              className={cx('rounded-lg px-2.5 py-1 text-[11px] font-bold', n === w ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}
            >
              پنجره {w} روزه
            </button>
          ))}
          {/* skip: تعداد روز بی‌اثر بعد از تغییر (پیش‌فرض ۰، تا ۷) */}
          <select value={skip} onChange={(e) => setSkip(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600" title="skip: تعداد روز بی‌اثر بعد از تغییر">
            {Array.from({ length: 8 }, (_, k) => k).map((s) => (
              <option key={s} value={s}>skip {s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-4">
        <div className={cx('mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-bold', bm.tone)}>
          {bm.icon}
          {bm.label}
          {report.status === 'ok' && report.noise.level !== 'none' && (
            <Badge tone={report.noise.level === 'high' ? 'green' : report.noise.level === 'medium' ? 'amber' : 'slate'}>اطمینان: {confLabel}</Badge>
          )}
          {bm.sub && <span className="text-[11px] font-medium">{bm.sub}</span>}
          <span className="ms-auto text-[10px] font-medium text-slate-400">متریک اصلی این دسته: {report.primaryLabel}</span>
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
              <Td><DeltaV view={deltaView(report.after.clicks, report.before.clicks)} size="xs" /></Td>
            </Tr>
            <Tr>
              <Td className="font-semibold">ایمپرشن</Td>
              <Td className="tabular-nums">{faNum(report.before.impressions)}</Td>
              <Td className="font-bold tabular-nums">{faNum(report.after.impressions)}</Td>
              <Td><DeltaV view={deltaView(report.after.impressions, report.before.impressions)} size="xs" /></Td>
            </Tr>
            <Tr>
              <Td className="font-semibold">CTR</Td>
              <Td className="tabular-nums">{faPct(report.before.ctr)}</Td>
              <Td className="font-bold tabular-nums">{faPct(report.after.ctr)}</Td>
              <Td><DeltaV view={deltaView(report.after.ctr, report.before.ctr)} size="xs" /></Td>
            </Tr>
            <Tr>
              <Td className="font-semibold">میانگین پوزیشن (وزن‌دار)</Td>
              <Td className="tabular-nums">{report.before.position != null ? faNum(report.before.position, 1) : '—'}</Td>
              <Td className="font-bold tabular-nums">{report.after.position != null ? faNum(report.after.position, 1) : '—'}</Td>
              <Td><DeltaV view={posDeltaView(report.after.position, report.before.position)} size="xs" /></Td>
            </Tr>
          </tbody>
        </TableShell>

        {/* کنترل + AdjustedLift (§۳.۳ گام ۳) */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              {report.control
                ? `گروه کنترل: ${report.control.label} (${faNum(report.control.pages)} صفحه${report.control.kind === 'site-fallback' ? ' — fallback کل سایت' : ''})`
                : 'بدون گروه کنترل (سایت-محور)'}
            </p>
            <Badge tone="blue">تمایز اصلی سئویار</Badge>
          </div>
          {report.control ? (
            <>
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-400">تغییر صفحه (Δt)</p>
                  <p className={cx('text-sm font-extrabold tabular-nums', report.pageDelta > 0 ? 'text-emerald-600' : report.pageDelta < 0 ? 'text-rose-600' : 'text-slate-500')}>
                    {report.status === 'waiting' ? '—' : faSignedPct(report.pageDelta)}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-400">تغییر کنترل (Δc)</p>
                  <p className={cx('text-sm font-extrabold tabular-nums', (report.controlDelta ?? 0) > 0 ? 'text-emerald-600' : (report.controlDelta ?? 0) < 0 ? 'text-rose-600' : 'text-slate-500')}>
                    {report.status === 'waiting' ? '—' : faSignedPct(report.controlDelta ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-400">اثر تعدیل‌شده (AdjustedLift)</p>
                  <p className={cx('text-sm font-extrabold tabular-nums', (report.adjustedLift ?? 0) > 0.005 ? 'text-emerald-600' : (report.adjustedLift ?? 0) < -0.005 ? 'text-rose-600' : 'text-slate-500')}>
                    {report.status === 'waiting' ? '—' : faSignedPct(report.adjustedLift ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-400">کلیک افزایشی (Incremental)</p>
                  <p className={cx('text-sm font-extrabold tabular-nums', (report.incrementalClicks ?? 0) > 0 ? 'text-emerald-600' : (report.incrementalClicks ?? 0) < 0 ? 'text-rose-600' : 'text-slate-500')}>
                    {report.status === 'waiting' ? '—' : (report.incrementalClicks ?? 0) >= 0 ? '+' : '−'}{faNum(Math.abs(report.incrementalClicks ?? 0))}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                AdjustedLift = (۱+Δt)/(۱+Δc) − ۱ — مثال: سایت +۱۰٪ و صفحه +۱۲٪ ← ‎۱٫۱۲/۱٫۱۰ − ۱ = +۱٫۸٪ (اثر واقعی کوچک است).
                {report.expectedAfter != null && report.status !== 'waiting' && (
                  <> انتظار بدون تغییر: {faNum(Math.max(0, Math.round(report.expectedAfter)))} کلیک ({faSignedPct(report.controlDelta ?? 0)} مثل بقیه سایت).</>
                )}
                {report.adjPositionChange != null && Math.abs(report.adjPositionChange) >= 0.1 && (
                  <> تغییر پوزیشن تعدیل‌شده: {(report.adjPositionChange > 0 ? '+' : '−')}{faNum(Math.abs(report.adjPositionChange), 1)} رتبه نسبت به کنترل.</>
                )}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              برای Annotation سایت‌محور، کنترل داخلی وجود ندارد؛ Δt مستقیم گزارش می‌شود. اگر داده فصلی (YoY) در دسترس بود، مقایسه فصلی به‌عنوان مرجع کمکی نمایش داده می‌شود.
            </p>
          )}
        </div>

        {/* نویز تاریخی (§۳.۳ گام ۴) */}
        <div className="mt-3 rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-700">سطح اطمینان — مقایسه با نویز تاریخی</p>
            <Badge tone={report.noise.level === 'high' ? 'green' : report.noise.level === 'medium' ? 'amber' : 'slate'}>{confLabel}</Badge>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-400">پنجره‌های تاریخی</p>
              <p className="text-sm font-extrabold tabular-nums text-slate-700">{faNum(report.noise.windows)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-400">σ (انحراف معیار AdjustedLift)</p>
              <p className="text-sm font-extrabold tabular-nums text-slate-700">{report.noise.sigma != null ? faSignedPct(report.noise.sigma, 1) : '—'}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] text-slate-400">اثر روی متریک اصلی ({report.primaryLabel})</p>
              <p className={cx('text-sm font-extrabold tabular-nums', (report.primaryLift ?? 0) > 0.005 ? 'text-emerald-600' : (report.primaryLift ?? 0) < -0.005 ? 'text-rose-600' : 'text-slate-500')}>
                {report.primaryMetric === 'position'
                  ? ((report.primaryLift ?? 0) > 0 ? '+' : (report.primaryLift ?? 0) < 0 ? '−' : '') + faNum(Math.abs(report.primaryLift ?? 0), 1) + ' رتبه'
                  : faSignedPct(report.primaryLift ?? 0)}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            ۹۰ روز قبل از «قبل» به پنجره‌های {faNum(report.n)}-روزه شکسته می‌شود؛ برای هر جفت متوالی همان AdjustedLift محاسبه و σ استخراج می‌شود. |Lift| بزرگ‌تر از ۲σ ← اثر محتمل؛ بین ۱σ تا ۲σ ← اثر ضعیف؛ کمتر از ۱σ ← نوسان عادی.
          </p>
        </div>

        {report.concurrent.length > 0 && (
          <div className="mt-3 rounded-xl border border-purple-200 bg-purple-50/60 p-3">
            <p className="text-xs font-bold text-purple-800">تغییرهای هم‌زمان در بازه [{faDate(addDays(report.T, -report.n))} تا {faDate(addDays(report.T, report.n + report.skip))}]:</p>
            <ul className="mt-1.5 space-y-1">
              {report.concurrent.map((o) => (
                <li key={o.id} className="flex items-center gap-1.5 text-[11px] text-purple-700">
                  <span className="inline-block h-2 w-2 rotate-45" style={{ background: CATEGORY_COLOR[o.category] }} />
                  {faDate(o.date)} — {CATEGORY_LABEL[o.category]}: {o.note.slice(0, 60)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* دوره بررسی خودکار (§۳.۴) */}
        {slots.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
            <Calendar className="h-4 w-4 text-slate-400" />
            {slots.map((s) => (
              <span key={s.n} className={cx('rounded-lg px-2 py-1 text-[10px] font-bold', s.ready ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200/70 text-slate-500')}>
                +{faNum(s.n)} روز: {s.label} — {s.ready ? 'آماده' : `موعد ${faDate(s.readyAt)}`}
              </span>
            ))}
          </div>
        )}

        <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[10px] font-medium text-slate-500">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          همبستگی ≠ علیت — این عدد نشان می‌دهد تغییر هم‌زمان با چه چیزی بوده، نه اینکه علتش همان بوده است.
        </p>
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
  const project = useProject();
  const groupName = a.scope === 'group' ? project?.groups.find((g) => g.id === a.groupId)?.name : undefined;
  return (
    <div className="flex items-start gap-2.5 p-3">
      <button onClick={onClick} className="flex min-w-0 flex-1 items-start gap-2.5 text-start">
        <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] border" style={{ borderColor: CATEGORY_COLOR[a.category], background: `${CATEGORY_COLOR[a.category]}22` }} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-800">{CATEGORY_LABEL[a.category]}</span>
            <span className="text-[10px] text-slate-400">{faDate(a.date)}</span>
            {a.scope === 'site' && <Badge tone="slate">کل سایت</Badge>}
            {a.scope === 'group' && groupName && <Badge tone="blue">گروه: {groupName}</Badge>}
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
      <span className="text-[10px] text-slate-400">— کلیک روی هر نشانگر، گزارش اثر همان حاشیه‌نویسی را باز می‌کند</span>
    </div>
  );
}

export function nextReportDate(date: string, days: number, today: string): string {
  return addDays(date, days) > today ? addDays(date, days) : today;
}
