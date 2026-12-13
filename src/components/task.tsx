'use client';

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BellRing, CheckCircle2, Clock, Link2, Target, Trash2, TrendingUp } from 'lucide-react';
import type { Priority, Task, TaskStatus } from '@/lib/types';
import { PRIORITY_META, TASK_STATUS_META } from '@/lib/types';
import { useApp, useProject, newId } from '@/lib/store';
import { pageAgg, addDays, daysBetween, faDate, faNum, faPct, faSignedPct } from '@/lib/calc';
import { Badge, Btn, Field, Modal, cx, inputCls } from '@/components/ui';

const ASSIGNEES = ['سارا', 'امیر', 'نگار'];
const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low'];

// ------------------------------------------------------------------
// 1-click task creation modal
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

  React.useEffect(() => {
    if (open) {
      setTitle(defaultTitle ?? '');
      setDescription('');
      setPriority(pageUrl ? 'high' : 'medium');
      setAssignee('سارا');
      setDue(addDays(today, 7));
    }
  }, [open, defaultTitle, pageUrl, today]);

  if (!project) return null;
  const page = pageUrl ? project.pages.find((p) => p.url === pageUrl) : null;
  const metrics = page
    ? (() => { const a = pageAgg(page, addDays(today, -27), addDays(today, 1)); return { clicks: a.clicks, impressions: a.impressions, ctr: a.ctr, position: a.position }; })()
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
              پیوست خودکار به تسک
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
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={inputCls}>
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
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>انصراف</Btn>
          <Btn onClick={submit} disabled={!title.trim()}>ایجاد تسک</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------
// Task card (kanban)
// ------------------------------------------------------------------
export function TaskCard({ task, onOpen, onMove }: { task: Task; onOpen: () => void; onMove?: (dir: -1 | 1) => void }) {
  const pm = PRIORITY_META[task.priority];
  const page = task.pageUrl;
  const overdue = task.due && task.due < new Date().toISOString().slice(0, 10) && task.status !== 'done' && task.status !== 'verified';
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-shadow hover:shadow-md">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: `${pm.color}14`, color: pm.color }}>
          <Clock className="h-3 w-3" />
          {pm.name}
          {overdue && <span className="text-[9px]">— عقب‌افتاده</span>}
        </span>
        <span className="flex items-center gap-1">
          {onMove && (
            <>
              <button onClick={() => onMove(-1)} title="به ستون قبل" className="rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-600"><ArrowRight className="h-3.5 w-3.5" /></button>
              <button onClick={() => onMove(1)} title="به ستون بعد" className="rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-600"><ArrowLeft className="h-3.5 w-3.5" /></button>
            </>
          )}
        </span>
      </div>
      <button onClick={onOpen} className="block w-full text-start">
        <p className="text-[13px] font-bold leading-snug text-slate-800 group-hover:text-emerald-700">{task.title}</p>
      </button>
      {page && <p className="mt-1 truncate font-mono text-[10px] text-slate-400" dir="ltr">{page}</p>}
      {task.metrics && (
        <p className="mt-1 text-[10px] text-slate-400 tabular-nums">
          کلیک: {faNum(task.metrics.clicks)} · پوزیشن: {task.metrics.position != null ? faNum(task.metrics.position, 1) : '—'}
        </p>
      )}
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[9px] font-bold text-slate-600">{task.assignee.slice(0, 1)}</span>
          {task.due && <span className="text-[10px] text-slate-400">مهلت {faDate(task.due)}</span>}
        </div>
        {task.status === 'done' && task.doneAt && !task.verifyReport && (
          <Badge tone="amber">گزارش {faNum(Math.max(0, 30 - daysBetween(task.doneAt, new Date().toISOString().slice(0, 10))))} روز آینده</Badge>
        )}
        {task.status === 'verified' && task.verifyReport && (
          <Badge tone={task.verifyReport.verdict === 'success' ? 'green' : task.verifyReport.verdict === 'fail' ? 'red' : 'amber'}>
            {task.verifyReport.verdict === 'success' ? 'به هدف رسید' : task.verifyReport.verdict === 'fail' ? 'به هدف نرسید' : 'اثر جزئی'}
          </Badge>
        )}
        {task.source === 'alert' && <Badge tone="red">از هشدار</Badge>}
        {task.source === 'smart' && <Badge tone="purple">از گروه هوشمند</Badge>}
      </div>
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
            {task.queries && task.queries.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {task.queries.map((q) => <span key={q} className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">{q}</span>)}
              </div>
            )}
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
              با علامت «انجام‌شده»، یک Annotation خودکار روی {task.pageUrl ? 'همین صفحه' : 'کل سایت'} ثبت شد.
              گزارش خودکار اثر ({faNum(Math.max(0, 30 - daysSinceDone))} روز مانده) بررسی می‌کند که آیا این تسک به هدفش رسید یا نه.
            </p>
            <Btn
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                const page = task.pageUrl ? project.pages.find((p) => p.url === task.pageUrl) : null;
                const doneAt = task.doneAt;
                if (!page || !doneAt) return;
                const before = pageAgg(page, addDays(doneAt, -28), doneAt);
                const after = pageAgg(page, doneAt, today);
                const others = project.pages.filter((p) => p.url !== task.pageUrl);
                const cb = (() => { const a = others.reduce((s, p) => s + p.daily.filter((x) => x.d >= addDays(doneAt, -28) && x.d < doneAt).reduce((s2, x) => s2 + x.c, 0), 0); return a; })();
                const ca = others.reduce((s, p) => s + p.daily.filter((x) => x.d >= doneAt && x.d <= today).reduce((s2, x) => s2 + x.c, 0), 0);
                const pageDelta = (after.clicks - before.clicks) / Math.max(1, before.clicks);
                const controlDelta = (ca - cb) / Math.max(1, cb);
                const rel = pageDelta - controlDelta;
                dispatch({
                  type: 'SET_TASK_VERIFY', id: task.id,
                  verify: {
                    checkedAt: today,
                    verdict: rel > 0.1 ? 'success' : rel < -0.1 ? 'fail' : 'partial',
                    before: { clicks: before.clicks, impressions: before.impressions, ctr: before.ctr, position: before.position },
                    after: { clicks: after.clicks, impressions: after.impressions, ctr: after.ctr, position: after.position },
                    controlDelta,
                    note: `پنجره ۲۸ روزه — این صفحه ${faSignedPct(pageDelta)} و بقیه سایت ${faSignedPct(controlDelta)}.`,
                  },
                });
              }}
            >
              <Target className="h-3.5 w-3.5" />
              مشاهده گزارش اثر (شبیه‌سازی دوره ۳۰روزه)
            </Btn>
          </div>
        )}

        {task.verifyReport && <VerifyBlock report={task.verifyReport} />}

        {/* actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2">
            {task.status !== 'done' && task.status !== 'verified' && (
              confirmDone ? (
                <div className="flex items-center gap-2">
                  <Btn size="sm" onClick={() => { dispatch({ type: 'MARK_TASK_DONE', id: task.id }); setConfirmDone(false); }}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> تأیید انجام
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setConfirmDone(false)}>لغو</Btn>
                </div>
              ) : (
                <Btn size="sm" variant="soft" onClick={() => setConfirmDone(true)}>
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
  const tone = report.verdict === 'success' ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800' : report.verdict === 'fail' ? 'border-rose-200 bg-rose-50/60 text-rose-800' : 'border-amber-200 bg-amber-50/60 text-amber-800';
  const label = report.verdict === 'success' ? 'تسک به هدفش رسید' : report.verdict === 'fail' ? 'تسک به هدفش نرسید' : 'اثر جزئی / نامشخص';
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
      {report.note && <p className="mt-2 text-[11px] opacity-80">{report.note}</p>}
    </div>
  );
}
