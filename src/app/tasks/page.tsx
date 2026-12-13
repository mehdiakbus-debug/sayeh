'use client';

import React, { useState } from 'react';
import { ClipboardList, ListTodo, Plus } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { TASK_STATUS_META } from '@/lib/types';
import type { Task, TaskStatus } from '@/lib/types';
import { faNum } from '@/lib/calc';
import { Badge, Btn, Loader, PageHeader, Tabs, cx } from '@/components/ui';
import { TaskCard, TaskDetailModal, CreateTaskModal } from '@/components/task';
import { PageDrawer } from '@/components/page-drawer';

const COLS: TaskStatus[] = ['todo', 'doing', 'done', 'verified'];
const COL_TONE: Record<TaskStatus, string> = {
  todo: 'border-slate-300',
  doing: 'border-blue-400',
  done: 'border-amber-400',
  verified: 'border-emerald-400',
};

export default function TasksPage() {
  const { state, dispatch } = useApp();
  const project = useProject();
  const [assignee, setAssignee] = useState<string>('all');
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerUrl, setDrawerUrl] = useState<string | null>(null);

  if (!state || !project) return <Loader />;

  let tasks = project.tasks;
  if (assignee !== 'all') tasks = tasks.filter((t) => t.assignee === assignee);
  const byStatus = (s: TaskStatus) => tasks.filter((t) => t.status === s);

  const move = (id: string, dir: -1 | 1) => {
    const t = project.tasks.find((x) => x.id === id);
    if (!t) return;
    const idx = COLS.indexOf(t.status);
    const next = COLS[idx + dir];
    if (!next || next === 'verified') return;
    dispatch({ type: 'MOVE_TASK', id, status: next });
  };

  // refresh task data after mutations
  const openTaskLive = openTask ? project.tasks.find((t) => t.id === openTask.id) ?? openTask : null;

  return (
    <div>
      <PageHeader
        title="تسک‌منیجر متصل به صفحات"
        sub="بستن فاصله «دیدن مشکل» تا «حل کردن مشکل» — تسک‌ها با پیوست متریک‌های صفحه ساخته می‌شوند و نتیجه‌شان خودکار اندازه می‌شود"
        actions={<Btn onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> تسک جدید</Btn>}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'all', label: 'همه', count: project.tasks.length },
            ...['سارا', 'امیر', 'نگار'].filter((n) => project.tasks.some((t) => t.assignee === n)).map((n) => ({ id: n, label: n, count: project.tasks.filter((t) => t.assignee === n).length })),
          ]}
          value={assignee}
          onChange={setAssignee}
        />
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ClipboardList className="h-3.5 w-3.5" />
          {faNum(project.tasks.filter((t) => t.status === 'done' || t.status === 'verified').length)} از {faNum(project.tasks.length)} تسک به پایان رسیده
        </div>
      </div>

      {/* kanban */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map((col) => {
          const items = byStatus(col);
          return (
            <div key={col} className={cx('rounded-2xl border-t-[3px] bg-white/70 p-2.5', COL_TONE[col])}>
              <div className="mb-2.5 flex items-center justify-between px-1.5 pt-1">
                <p className="text-[12px] font-extrabold text-slate-700">{TASK_STATUS_META[col].name}</p>
                <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-500">{faNum(items.length)}</span>
              </div>
              <div className="space-y-2.5">
                {items.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    onOpen={() => setOpenTask(t)}
                    onMove={col === 'verified' ? undefined : (dir) => move(t.id, dir)}
                  />
                ))}
                {items.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-400">خالی</p>
                )}
              </div>
              {col === 'done' && items.length > 0 && (
                <p className="mt-2 px-2 text-[10px] leading-relaxed text-amber-600/90">
                  با «انجام‌شده» شدن، حاشیه‌نویسی خودکار ثبت و بعد از ۳۰ روز گزارش اثر ساخته می‌شود.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* filters hint */}
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-[11px] text-slate-500">فیلترهای قابل اعمال (نسخه تیمی): گروه صفحات، دسته‌بندی وردپرس، اولویت، شخص انجام‌دهنده — تسک‌ها با کلیک باز می‌شوند و متریک‌های صفحه پیوست‌شده و گزارش تأیید را دارند.</p>
        <div className="flex gap-1.5">
          <Badge tone="slate">گروه صفحات</Badge>
          <Badge tone="blue">دسته وردپرس</Badge>
          <Badge tone="amber">اولویت</Badge>
          <Badge tone="purple">مسئول</Badge>
        </div>
      </div>

      <TaskDetailModal task={openTaskLive} onClose={() => setOpenTask(null)} />
      <CreateTaskModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <PageDrawer url={drawerUrl} onClose={() => setDrawerUrl(null)} />
    </div>
  );
}
