'use client';

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BellRing, CheckCircle2, Link2, Target, Trash2, TrendingUp } from 'lucide-react';
import type { Priority, Task, TaskStatus, TaskGoal, TaskGoalMetric, VerifyVerdict, Page } from '@/lib/types';
import { PRIORITY_META, TASK_STATUS_META, getThresholds } from '@/lib/types';
import { useApp, useProject, newId } from '@/lib/store';
import { pageAgg, aggregate, addDays, daysBetween, dataEnd, expectedCtr, faDate, faNum, faPct, faSignedPct } from '@/lib/calc';
import type { Agg } from '@/lib/calc';
import type { Annotation } from '@/lib/types';
import { effectReport } from '@/lib/calc';
import { Avatar, Badge, Btn, Field, Modal, cx, inputCls } from '@/components/ui';

const ASSIGNEES = ['سارا', 'امیر', 'نگار'];
const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low'];

// مهلت پیش‌فرض بر اساس اولویت (§۶.۲): فوری ۱ روز، بالا ۳ روز، متوسط ۷ روز، کم ۱۴ روز
const PRIORITY_DUE: Record<Priority, number> = { urgent: 1, high: 3, medium: 7, low: 14 };

// ------------------------------------------------------------------
// هدف پیش‌فرض بر اساس منبع (§۶.۲ جدول):
// CTR/پتانسیل بالا → CTR به ExpectedCTR(pos)؛ افت → بازگشت به baseline؛
// Striking Distance → پوزیشن کوئری هدف ≤ ۱۰؛ زامبی → کلیک ≥ ۵؛ پولساز → پوزیشن ≤ ۹٫۵
// ------------------------------------------------------------------
export function suggestGoal(page: Page | null | undefined, today: string): TaskGoal | undefined {
  if (!page) return undefined;
  const E = dataEnd(today);
  const L28 = pageAgg(page, addDays(E, -27), addDays(E, 1));
  if (L28.position != null && L28.ctr < 0.7 * expectedCtr(L28.position)) {
    return { metric: 'ctr', direction: 'up', target: expectedCtr(L28.position), label: `CTR به حد انتظار پوزیشن ${faNum(L28.position, 1)} (${faPct(expectedCtr(L28.position))})` };
  }
  if (L28.position != null && L28.position > 10) {
    return { metric: 'position', direction: 'down', target: 10, label: 'رساندن پوزیشن به صفحه اول (≤ ۱۰)' };
  }
  if (L28.clicks < 5) {
    return { metric: 'clicks', direction: 'up', target: 5, label: 'رسیدن به حداقل ۵ کلیک در ۲۸ روز' };
  }
  return { metric: 'clicks', direction: 'up', target: Math.max(5, Math.round(L28.clicks * 1.2)), label: '+۲۰٪ کلیک نسبت به دوره فعلی' };
}

const GOAL_METRIC_LABEL: Record<TaskGoalMetric, string> = {
  clicks: 'کلیک (۲۸روزه)',
  ctr: 'CTR',
  position: 'میانگین پوزیشن',
  impressions: 'ایمپرشن',
};

// ------------------------------------------------------------------
// چرخه تأیید نتیجه (§۶.۳): ارزیابی در actual_change_date + ۳۰ روز
// با گزارش اثر N=28 و skip=2 (۲۸ روز اثر + ۲ روز تأخیر)؛ منطق کنترل همان §۳.۳
// ------------------------------------------------------------------
export function verifyTask(task: Task, project: NonNullable<ReturnType<typeof useProject>>, today: string): Task['verifyReport'] {
  const th = getThresholds(project);
  const n = th.verifyN;
  const skip = th.verifySkip;
  const E = dataEnd(today);
  const page = task.pageUrl ? project.pages.find((p) => p.url === task.pageUrl) : null;
  const doneAt = task.doneAt ?? today;

  const annLike: Annotation = {
    id: `verify-${task.id}`,
    scope: page ? 'page' : 'site',
    pageUrl: task.pageUrl,
    date: doneAt,
    category: 'task',
    note: task.title,
    source: 'task',
    taskRef: task.id,
  };
  const rep = page
    ? effectReport(annLike, project.pages, project.annotations, n, today, { skip, groups: project.groups })
    : null;

  // اگر صفحه نداریم (تسک گروهی) — ارزیابی روی scope گروه
  let before: Agg, after: Agg;
  if (page && rep) {
    before = rep.before; after = rep.after;
  } else {
    const pages = task.groupId ? project.pages : (page ? [page] : project.pages);
    before = aggregate(pages, addDays(doneAt, -n), doneAt);
    after = aggregate(pages, addDays(doneAt, 1 + skip), addDays(doneAt, n + skip + 1));
  }
  const others = project.pages.filter((p) => p.url !== task.pageUrl);
  const cb = aggregate(others, addDays(doneAt, -n), doneAt);
  const ca = aggregate(others, addDays(doneAt, 1 + skip), addDays(doneAt, n + skip + 1));
  const controlDelta = cb.clicks > 0 ? (ca.clicks - cb.clicks) / cb.clicks : 0;
  const pageDelta = before.clicks > 0 ? (after.clicks - before.clicks) / before.clicks : 0;

  // ---------- هدف و پیشرفت ----------
  const goal: TaskGoal = task.goal ?? { metric: 'clicks', direction: 'up', target: Math.max(1, Math.round(before.clicks * 1.2)), label: 'پیش‌فرض: +۲۰٪ کلیک' };
  const metricVal = (a: Agg, m: TaskGoalMetric): number =>
    m === 'clicks' ? a.clicks : m === 'ctr' ? a.ctr : m === 'impressions' ? a.impressions : (a.position ?? NaN);
  const baseline = metricVal(before, goal.metric);
  const afterVal = metricVal(after, goal.metric);
  const denom = goal.target - baseline;
  // مسیر baseline → target: برای هر دو جهت (بالا/پایین) یک فرمول
  const progress = Number.isFinite(baseline) && Number.isFinite(afterVal) && denom !== 0
    ? (afterVal - baseline) / denom
    : (goal.direction === 'up' && afterVal >= goal.target) || (goal.direction === 'down' && afterVal <= goal.target) ? 1 : 0;

  // ---------- نتیجه (§۶.۳ جدول) ----------
  let verdict: VerifyVerdict;
  const concurrentList = rep?.concurrent ?? [];
  const waiting = rep ? rep.status === 'waiting' : addDays(doneAt, n + skip) > E;
  if (waiting || (rep && (rep.status === 'insufficient' || rep.status === 'concurrent'))) {
    verdict = 'unclear';
  } else if (progress >= 1) {
    verdict = 'success';
  } else if (progress >= 0.5) {
    verdict = 'partial';
  } else {
    verdict = 'fail';
  }

  const adjustedLift = rep ? rep.adjustedLift : (controlDelta !== 0 ? (1 + pageDelta) / (1 + controlDelta) - 1 : pageDelta);
  const confidence = rep ? rep.noise.level : 'none';

  const noteParts: string[] = [];
  noteParts.push(`پنجره ${faNum(n)} روزه + ${faNum(skip)} روز skip — این صفحه ${faSignedPct(pageDelta)} و بقیه سایت ${faSignedPct(controlDelta)}؛ AdjustedLift ${faSignedPct(adjustedLift ?? 0)}.`);
  if (goal.label) noteParts.push(`هدف: ${goal.label} (هدف ${goal.metric === 'ctr' ? faPct(goal.target) : goal.metric === 'position' ? faNum(goal.target, 1) + ' رتبه' : faNum(goal.target)}).`);
  if (waiting) noteParts.push(`داده کامل هنوز در دسترس نیست (ارزیابی در ${faDate(addDays(doneAt, 30))}) — نتیجه «نامشخص».`);
  if (concurrentList.length > 0) {
    noteParts.push(`چند تغییر هم‌زمان: ${concurrentList.map((c) => `${faDate(c.date)} (${c.note.slice(0, 40)})`).join('؛ ')}.`);
  }

  return {
    checkedAt: today,
    verdict,
    before: { clicks: before.clicks, impressions: before.impressions, ctr: before.ctr, position: before.position },
    after: { clicks: after.clicks, impressions: after.impressions, ctr: after.ctr, position: after.position },
    controlDelta,
    note: noteParts.join(' '),
    adjustedLift: adjustedLift ?? null,
    incrementalClicks: rep?.incrementalClicks ?? (after.clicks - before.clicks * (1 + controlDelta)),
    confidence,
    progress: Number.isFinite(progress) ? progress : null,
    goal,
    n,
    skip,
  };
}

// ------------------------------------------------------------------
// 1-click task creation modal (§۶.۲)
// ------------------------------------------------------------------
export function CreateTaskModal({
  open, onClose, defaultTitle, pageUrl, queries, source = 'manual', alertRef, groupId,
}: {
  open: boolean; onClose: () => void;
  defaultTitle?: string; pageUrl?: string | null; queries?: string[] | null;
  source?: Task['source']; alertRef?: string; groupId?: string;
}) {
  const { dispatch, today } = useApp();
  const project = useProject();
  const [title, setTitle] = useState(defaultTitle ?? '');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [assignee, setAssignee] = useState('سارا');
  const [due, setDue] = useState(addDays(today, 7));
  const [goal, setGoal] = useState<TaskGoal | undefined>(undefined);

  React.useEffect(() => {
    if (open) {
      setTitle(defaultTitle ?? '');
      setDescription('');
      const pr: Priority = pageUrl ? 'high' : 'medium';
      setPriority(pr);
      setAssignee('سارا');
      setDue(addDays(today, PRIORITY_DUE[pr])); // مهلت پیش‌فرض طبق اولویت (§۶.۲)
      const page = pageUrl && project ? project.pages.find((p) => p.url === pageUrl) : null;
      setGoal(suggestGoal(page, today)); // هدف پیشنهادی بر اساس وضعیت صفحه
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTitle, pageUrl, today]);

  if (!project) return null;
  const page = pageUrl ? project.pages.find((p) => p.url === pageUrl) : null;
  const metrics = page
    ? (() => { const a = pageAgg(page, addDays(dataEnd(today), -27), addDays(dataEnd(today), 1)); return { clicks: a.clicks, impressions: a.impressions, ctr: a.ctr, position: a.position }; })()
    : undefined;

  const submit = () => {
    if (!title.trim()) return;
    const task: Task = {
      id: `t-${newId()}`,
      title: title.trim(),
      description: description.trim() || undefined,
      status: 'todo',
      priority,
      assignee,
      createdAt: today,
      due,
      pageUrl: pageUrl ?? undefined,
      groupId,
      queries: queries ?? undefined,
      metrics,
      goal,
      source,
      alertRef,
    };
    dispatch({ type: 'ADD_TASK', task });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="ایجاد تسک ۱-کلیکی">
      <div className="space-y-4">
        {(pageUrl || (queries && queries.length)) && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
              <Link2 className="h-3.5 w-3.5" />
              پیوست خودکار به تسک (Snapshot منجمد در لحظه ساخت)
            </p>
            {pageUrl && (
              <p className="font-mono text-[11px] text-emerald-800" dir="ltr">{pageUrl}</p>
            )}
            {metrics && (
              <div className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-emerald-700">
                <span>کلیک ۲۸روزه: <b className="tabular-nums">{faNum(metrics.clicks)}</b></span>
                <span>ایمپرشن: <b className="tabular-nums">{faNum(metrics.impressions)}</b></span>
                <span>CTR: <b>{faPct(metrics.ctr)}</b></span>
                {metrics.position != null && <span>پوزیشن: <b>{faNum(metrics.position, 1)}</b></span>}
              </div>
            )}
            {queries && queries.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {queries.map((q) => <span key={q} className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">{q}</span>)}
              </div>
            )}
          </div>
        )}
        <Field label="عنوان تسک">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="مثلاً: بهبود Title صفحه محصول" />
        </Field>
        <Field label="توضیحات (اختیاری)">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputCls} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="اولویت">
            <select value={priority} onChange={(e) => {
              const p = e.target.value as Priority;
              setPriority(p);
              setDue(addDays(today, PRIORITY_DUE[p])); // مهلت خودکار بر اساس اولویت
            }} className={inputCls}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].name}</option>)}
            </select>
          </Field>
          <Field label="مسئول">
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={inputCls}>
              {ASSIGNEES.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
          <Field label="مهلت">
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} />
          </Field>
        </div>

        {/* هدف قابل اندازه‌گیری (§۶.۲) — کاربر می‌تواند ویرایش کند یا خالی بگذارد */}
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="mb-2 text-xs font-bold text-slate-700">هدف (اختیاری) — برای چرخه تأیید نتیجه استفاده می‌شود</p>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <Field label="متریک">
              <select
                value={goal?.metric ?? 'clicks'}
                onChange={(e) => {
                  const m = e.target.value as TaskGoalMetric;
                  const dir: TaskGoal['direction'] = m === 'position' ? 'down' : 'up';
                  const defTarget = goal?.metric === m ? goal.target : m === 'position' ? 10 : m === 'ctr' ? 0.03 : Math.max(5, Math.round((metrics?.clicks ?? 20) * 1.2));
                  setGoal({ metric: m, direction: dir, target: defTarget, label: undefined });
                }}
                className={inputCls}
              >
                {(Object.keys(GOAL_METRIC_LABEL) as TaskGoalMetric[]).map((m) => <option key={m} value={m}>{GOAL_METRIC_LABEL[m]}</option>)}
              </select>
            </Field>
            <Field label="هدف">
              <input
                type="number"
                value={goal ? goal.target : ''}
                step={goal?.metric === 'ctr' ? 0.005 : goal?.metric === 'position' ? 0.5 : 1}
                onChange={(e) => setGoal((g) => g ? { ...g, target: Number(e.target.value), label: undefined } : undefined)}
                className={cx(inputCls, 'w-28')}
              />
            </Field>
            <div className="pb-1">
              {goal ? (
                <button onClick={() => setGoal(undefined)} className="text-[11px] font-bold text-rose-500 hover:text-rose-600">حذف هدف</button>
              ) : (
                <button
                  onClick={() => setGoal(suggestGoal(page, today))}
                  className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800"
                >
                  هدف پیشنهادی
                </button>
              )}
            </div>
          </div>
          {goal && (
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              {goal.metric === 'ctr' ? `هدف CTR ${faPct(goal.target)} — ` : goal.metric === 'position' ? `هدف رسیدن به رتبه ${faNum(goal.target, 1)} یا بهتر — ` : `هدف ${faNum(goal.target)} ${goal.metric === 'clicks' ? 'کلیک' : 'ایمپرشن'} — `}
              {goal.direction === 'down' ? 'جهت: کاهش (بهتر)' : 'جهت: افزایش'}. {suggestGoalLabel(page, today) && !goal.label && `پیشنهاد سیستم: ${suggestGoalLabel(page, today)}`}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>انصراف</Btn>
          <Btn onClick={submit} disabled={!title.trim()}>ایجاد تسک</Btn>
        </div>
      </div>
    </Modal>
  );
}

function suggestGoalLabel(page: Page | null | undefined, today: string): string | undefined {
  return suggestGoal(page, today)?.label;
}

// ------------------------------------------------------------------
// Task card (kanban) — طراحی تمیز: نوار اولویت، عنوان، متای یک‌خطی
// ------------------------------------------------------------------
export function TaskCard({ task, onOpen, onMove }: { task: Task; onOpen: () => void; onMove?: (dir: -1 | 1) => void }) {
  const pm = PRIORITY_META[task.priority];
  const page = task.pageUrl;
  const todayStr = new Date().toISOString().slice(0, 10);
  const overdue = task.due && task.due < todayStr && task.status !== 'done' && task.status !== 'verified';
  const verifyBadge = (v: VerifyVerdict) => v === 'success' ? 'به هدف رسید ✅' : v === 'partial' ? 'بهبود نسبی 🟡' : v === 'fail' ? 'محقق نشد ❌' : 'نامشخص ⚪';
  const sourceDot = task.source === 'alert'
    ? { color: '#dc2626', title: 'ساخته‌شده از هشدار' }
    : task.source === 'smart'
      ? { color: '#7c3aed', title: 'ساخته‌شده از گروه هوشمند' }
      : task.source === 'page'
        ? { color: '#0891b2', title: 'ساخته‌شده از صفحه' }
        : null;
  return (
    <div className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      {/* نوار اولویت کنار کارت */}
      <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: pm.color }} />
      {/* جابه‌جایی بین ستون‌ها — فقط با هاور */}
      {onMove && (
        <div className="absolute end-1.5 top-1.5 z-10 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          <button onClick={() => onMove(-1)} title="به ستون قبل" className="rounded-md border border-slate-100 bg-white/95 p-1 text-slate-400 shadow-sm transition-colors hover:text-slate-700"><ArrowRight className="h-3 w-3" /></button>
          <button onClick={() => onMove(1)} title="به ستون بعد" className="rounded-md border border-slate-100 bg-white/95 p-1 text-slate-400 shadow-sm transition-colors hover:text-slate-700"><ArrowLeft className="h-3 w-3" /></button>
        </div>
      )}
      <button onClick={onOpen} className="block w-full p-3 ps-4 text-start">
        <p className="pe-8 text-[13px] font-bold leading-snug text-slate-800 transition-colors group-hover:text-emerald-700">{task.title}</p>
        {page && <p className="mt-1 truncate font-mono text-[9.5px] text-slate-400" dir="ltr">{page}</p>}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-[10px] text-slate-400">
            <Avatar name={task.assignee} />
            {task.due && <span className={cx('tabular-nums', overdue && 'font-bold text-rose-500')}>مهلت {faDate(task.due)}</span>}
            {overdue && <span className="shrink-0 rounded-md bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold text-rose-600">عقب‌افتاده</span>}
            {sourceDot && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: sourceDot.color }} title={sourceDot.title} />}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {task.status === 'doing' && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-600">در حال انجام</span>}
            {task.status === 'done' && task.doneAt && !task.verifyReport && (
              <Badge tone="amber">گزارش {faNum(Math.max(0, 30 - daysBetween(task.doneAt, todayStr)))} روز آینده</Badge>
            )}
            {task.status === 'verified' && task.verifyReport && (
              <Badge tone={task.verifyReport.verdict === 'success' ? 'green' : task.verifyReport.verdict === 'fail' ? 'red' : task.verifyReport.verdict === 'unclear' ? 'slate' : 'amber'}>
                {verifyBadge(task.verifyReport.verdict)}
              </Badge>
            )}
          </span>
        </div>
      </button>
    </div>
  );
}

// ------------------------------------------------------------------
// Task detail modal
// ------------------------------------------------------------------
export function TaskDetailModal({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { dispatch, today } = useApp();
  const project = useProject();
  const [confirmDone, setConfirmDone] = useState(false);
  const [doneDate, setDoneDate] = useState(today);
  const [doneNote, setDoneNote] = useState('');
  if (!task || !project) return null;

  const statusFlow: TaskStatus[] = ['todo', 'doing', 'done', 'verified'];
  const move = (dir: -1 | 1) => {
    const idx = statusFlow.indexOf(task.status);
    const next = statusFlow[idx + dir];
    if (!next) return;
    if (next === 'verified') return; // verification happens via report
    dispatch({ type: 'MOVE_TASK', id: task.id, status: next });
  };
  const daysSinceDone = task.doneAt ? daysBetween(task.doneAt, today) : 0;

  return (
    <Modal open={!!task} onClose={onClose} title={task.title} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="blue">{TASK_STATUS_META[task.status].name}</Badge>
          <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: `${PRIORITY_META[task.priority].color}14`, color: PRIORITY_META[task.priority].color }}>
            اولویت {PRIORITY_META[task.priority].name}
          </span>
          <span className="text-[11px] text-slate-400">ایجاد: {faDate(task.createdAt)}</span>
          {task.due && <span className="text-[11px] text-slate-400">مهلت: {faDate(task.due)}</span>}
          <span className="flex items-center gap-1 text-[11px] text-slate-400">مسئول: <b className="text-slate-600">{task.assignee}</b></span>
        </div>

        {task.description && <p className="rounded-xl bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-600">{task.description}</p>}

        {/* attached page & metrics */}
        {task.pageUrl && (
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="mb-1 text-[11px] font-bold text-slate-600">صفحه پیوست‌شده</p>
            <p className="font-mono text-xs text-slate-500" dir="ltr">{task.pageUrl}</p>
            {task.metrics && (
              <div className="mt-2 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                {[
                  ['کلیک ۲۸روزه', faNum(task.metrics.clicks)],
                  ['ایمپرشن', faNum(task.metrics.impressions)],
                  ['CTR', faPct(task.metrics.ctr)],
                  ['پوزیشن', task.metrics.position != null ? faNum(task.metrics.position, 1) : '—'],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-slate-50 p-2">
                    <p className="text-[10px] text-slate-400">{l}</p>
                    <p className="text-sm font-bold tabular-nums text-slate-700">{v}</p>
                  </div>
                ))}
              </div>
            )}
            {/* «مقدار فعلی» زنده کنار Snapshot منجمد (§۶.۲) */}
            {(() => {
              const p = project.pages.find((x) => x.url === task.pageUrl);
              if (!p) return null;
              const E = dataEnd(today);
              const cur = pageAgg(p, addDays(E, -27), addDays(E, 1));
              return (
                <p className="mt-2 text-[10px] text-slate-400 tabular-nums">
                  مقدار فعلی (۲۸ روز اخیر): {faNum(cur.clicks)} کلیک · CTR {faPct(cur.ctr)} · پوزیشن {cur.position != null ? faNum(cur.position, 1) : '—'}
                </p>
              );
            })()}
            {task.queries && task.queries.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {task.queries.map((q) => <span key={q} className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">{q}</span>)}
              </div>
            )}
          </div>
        )}

        {/* goal */}
        {task.goal && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <Target className="h-4 w-4 text-emerald-600" />
            <p className="text-xs font-bold text-emerald-800">
              هدف: {GOAL_METRIC_LABEL[task.goal.metric]} → {task.goal.metric === 'ctr' ? faPct(task.goal.target) : task.goal.metric === 'position' ? `${faNum(task.goal.target, 1)} یا بهتر` : faNum(task.goal.target)}
              {task.goal.label && <span className="font-medium text-emerald-700"> — {task.goal.label}</span>}
            </p>
          </div>
        )}

        {/* verification loop */}
        {task.status === 'done' && task.doneAt && !task.verifyReport && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-amber-800">
              <BellRing className="h-4 w-4" />
              چرخه تأیید نتیجه فعال است
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-700">
              یک Annotation خودکار با source=task روی {task.pageUrl ? 'همین صفحه' : 'کل سایت'} با تاریخ {faDate(task.doneAt)} ثبت شد.
              ارزیابی در {faDate(addDays(task.doneAt, 30))} (N=۲۸ + skip=۲) با همان موتور گزارش اثر §۳.۳ انجام می‌شود — کنترل هم‌گروه، AdjustedLift و σ نویز.
            </p>
            <Btn
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                if (!task.doneAt) return;
                const verify = verifyTask(task, project, today);
                dispatch({ type: 'SET_TASK_VERIFY', id: task.id, verify });
              }}
            >
              <Target className="h-3.5 w-3.5" />
              بررسی نتیجه (پنجره ۳۰روزه)
            </Btn>
          </div>
        )}

        {task.verifyReport && <VerifyBlock report={task.verifyReport} />}

        {/* actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2">
            {task.status !== 'done' && task.status !== 'verified' && (
              confirmDone ? (
                /* §۶.۳: «تغییر دقیقاً چه زمانی اعمال شد؟» — پیش‌فرض الان؛ قابل تغییر تا ۳۰ روز قبل + یادداشت اختیاری */
                <div className="w-full space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-xs font-bold text-emerald-800">تغییر دقیقاً چه زمانی اعمال شد؟</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={doneDate}
                      min={addDays(today, -30)}
                      max={today}
                      onChange={(e) => setDoneDate(e.target.value)}
                      className={cx(inputCls, 'max-w-[170px]')}
                    />
                    <span className="rounded-lg bg-white px-2 py-1.5 text-[11px] font-bold text-slate-600">{faDate(doneDate)}</span>
                  </div>
                  <input
                    value={doneNote}
                    onChange={(e) => setDoneNote(e.target.value)}
                    placeholder="یادداشت اختیاری (مثلاً: محتوا دیروز شب واقعاً منتشر شد)"
                    className={inputCls}
                  />
                  <div className="flex items-center gap-2">
                    <Btn size="sm" onClick={() => {
                      dispatch({ type: 'MARK_TASK_DONE', id: task.id, doneAt: doneDate, doneNote: doneNote.trim() || undefined });
                      setConfirmDone(false); setDoneNote('');
                    }}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> تأیید انجام
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setConfirmDone(false)}>لغو</Btn>
                  </div>
                </div>
              ) : (
                <Btn size="sm" variant="soft" onClick={() => { setDoneDate(today); setDoneNote(''); setConfirmDone(true); }}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> علامت‌زدن به‌عنوان انجام‌شده
                </Btn>
              )
            )}
            {task.status === 'todo' && <Btn size="sm" variant="outline" onClick={() => dispatch({ type: 'MOVE_TASK', id: task.id, status: 'doing' })}>شروع کار</Btn>}
            {task.status === 'doing' && <Btn size="sm" variant="outline" onClick={() => dispatch({ type: 'MOVE_TASK', id: task.id, status: 'todo' })}>بازگشت به انتظار</Btn>}
          </div>
          <div className="flex items-center gap-2">
            {(task.status === 'todo' || task.status === 'doing') && (
              <button onClick={() => move(1)} className="rounded-lg px-2 py-1 text-[11px] font-bold text-slate-500 hover:bg-slate-100">جلو {'<'}</button>
            )}
            <button onClick={() => dispatch({ type: 'DELETE_TASK', id: task.id })} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-500 hover:bg-rose-50">
              <Trash2 className="h-3.5 w-3.5" /> حذف تسک
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function VerifyBlock({ report }: { report: NonNullable<Task['verifyReport']> }) {
  const v = report.verdict;
  const tone = v === 'success' ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
    : v === 'fail' ? 'border-rose-200 bg-rose-50/60 text-rose-800'
      : v === 'partial' ? 'border-amber-200 bg-amber-50/60 text-amber-800'
        : 'border-slate-200 bg-slate-50/60 text-slate-700';
  const label = v === 'success' ? 'هدف محقق شد ✅'
    : v === 'partial' ? 'بهبود نسبی — حداقل ۵۰٪ مسیر طی شد 🟡'
      : v === 'fail' ? 'محقق نشد — کمتر از ۵۰٪ مسیر ❌'
        : 'نامشخص — داده ناکافی یا چند تغییر هم‌زمان ⚪';
  const progress = report.progress;
  return (
    <div className={cx('rounded-xl border p-3.5', tone)}>
      <p className="flex items-center gap-1.5 text-[13px] font-bold">
        <TrendingUp className="h-4 w-4" />
        {label}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
        <div className="rounded-lg bg-white/70 p-2 text-center">
          <p className="text-[10px] opacity-70">کلیک قبل</p>
          <p className="font-bold tabular-nums">{faNum(report.before.clicks)}</p>
        </div>
        <div className="rounded-lg bg-white/70 p-2 text-center">
          <p className="text-[10px] opacity-70">کلیک بعد</p>
          <p className="font-bold tabular-nums">{faNum(report.after.clicks)}</p>
        </div>
        <div className="rounded-lg bg-white/70 p-2 text-center">
          <p className="text-[10px] opacity-70">تغییر صفحه</p>
          <p className="font-bold tabular-nums">{faSignedPct((report.after.clicks - report.before.clicks) / Math.max(1, report.before.clicks))}</p>
        </div>
        <div className="rounded-lg bg-white/70 p-2 text-center">
          <p className="text-[10px] opacity-70">کنترل سایت</p>
          <p className="font-bold tabular-nums">{faSignedPct(report.controlDelta)}</p>
        </div>
      </div>
      {report.adjustedLift != null && (
        <p className="mt-2 text-[11px] font-bold">
          AdjustedLift: <span className={cx('tabular-nums', (report.adjustedLift ?? 0) > 0.005 ? 'text-emerald-700' : (report.adjustedLift ?? 0) < -0.005 ? 'text-rose-700' : 'text-slate-500')}>{faSignedPct(report.adjustedLift)}</span>
          {report.incrementalClicks != null && (
            <> · کلیک افزایشی: <span className="tabular-nums">{(report.incrementalClicks ?? 0) >= 0 ? '+' : '−'}{faNum(Math.abs(report.incrementalClicks ?? 0))}</span></>
          )}
          {report.confidence && <> · اطمینان: {report.confidence === 'high' ? 'بالا' : report.confidence === 'medium' ? 'متوسط' : report.confidence === 'low' ? 'پایین' : 'قابل محاسبه نیست'}</>}
        </p>
      )}
      {progress != null && Number.isFinite(progress) && (
        <div className="mt-2">
          <div className="mb-1 flex items-center justify-between text-[10px]">
            <span className="opacity-70">پیشرفت مسیر baseline → target</span>
            <span className="font-bold tabular-nums">{faNum(Math.round(Math.max(0, Math.min(1.5, progress)) * 100))}٪</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/70">
            <div
              className={cx('h-full rounded-full transition-all', v === 'success' ? 'bg-emerald-500' : v === 'partial' ? 'bg-amber-400' : 'bg-rose-400')}
              style={{ width: `${Math.max(2, Math.min(100, progress * 100))}%` }}
            />
          </div>
        </div>
      )}
      {report.note && <p className="mt-2 text-[11px] leading-relaxed opacity-80">{report.note}</p>}
    </div>
  );
}
