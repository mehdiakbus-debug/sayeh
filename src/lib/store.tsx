'use client';

import React, { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import type { Alert, Annotation, AppState, Group, Task, TaskStatus } from './types';
import { makeSeed } from './seed';
import { addDays, todayISO } from './calc';

const STORAGE_KEY = 'seoyar-demo-v1';

type Action =
  | { type: 'SET_PERIOD'; period: 7 | 28 | 90 }
  | { type: 'SET_ACTIVE_PROJECT'; id: string }
  | { type: 'ADD_GROUP'; group: Group }
  | { type: 'UPDATE_GROUP'; id: string; patch: Partial<Group> }
  | { type: 'DELETE_GROUP'; id: string }
  | { type: 'ADD_PAGES_TO_GROUP'; id: string; urls: string[] }
  | { type: 'REMOVE_PAGE_FROM_GROUP'; id: string; url: string }
  | { type: 'ADD_ANNOTATION'; ann: Annotation }
  | { type: 'DELETE_ANNOTATION'; id: string }
  | { type: 'ADD_TASK'; task: Task }
  | { type: 'UPDATE_TASK'; id: string; patch: Partial<Task> }
  | { type: 'MOVE_TASK'; id: string; status: TaskStatus }
  | { type: 'DELETE_TASK'; id: string }
  | { type: 'MARK_TASK_DONE'; id: string }
  | { type: 'SET_TASK_VERIFY'; id: string; verify: Task['verifyReport'] }
  | { type: 'DISMISS_ALERT'; id: string }
  | { type: 'RESTORE_ALERT'; id: string }
  | { type: 'RESET' };

function reducer(state: AppState, action: Action): AppState {
  const updateProject = (fn: (p: AppState['projects'][number]) => AppState['projects'][number]): AppState => ({
    ...state,
    projects: state.projects.map((p) => (p.id === state.activeProjectId ? fn(p) : p)),
  });

  switch (action.type) {
    case 'SET_PERIOD': return { ...state, period: action.period };
    case 'SET_ACTIVE_PROJECT': return { ...state, activeProjectId: action.id };
    case 'ADD_GROUP': return updateProject((p) => ({ ...p, groups: [...p.groups, action.group] }));
    case 'UPDATE_GROUP': return updateProject((p) => ({ ...p, groups: p.groups.map((g) => (g.id === action.id ? { ...g, ...action.patch } : g)) }));
    case 'DELETE_GROUP': return updateProject((p) => ({ ...p, groups: p.groups.filter((g) => g.id !== action.id) }));
    case 'ADD_PAGES_TO_GROUP': return updateProject((p) => ({
      ...p,
      groups: p.groups.map((g) => (g.id === action.id ? { ...g, pageIds: Array.from(new Set([...g.pageIds, ...action.urls])) } : g)),
    }));
    case 'REMOVE_PAGE_FROM_GROUP': return updateProject((p) => ({
      ...p,
      groups: p.groups.map((g) => (g.id === action.id ? { ...g, pageIds: g.pageIds.filter((u) => u !== action.url) } : g)),
    }));
    case 'ADD_ANNOTATION': return updateProject((p) => ({ ...p, annotations: [...p.annotations, action.ann] }));
    case 'DELETE_ANNOTATION': return updateProject((p) => ({ ...p, annotations: p.annotations.filter((a) => a.id !== action.id) }));
    case 'ADD_TASK': return updateProject((p) => ({ ...p, tasks: [...p.tasks, action.task] }));
    case 'UPDATE_TASK': return updateProject((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)) }));
    case 'MOVE_TASK': return updateProject((p) => {
      let task: Task | undefined;
      const tasks = p.tasks.map((t) => {
        if (t.id !== action.id) return t;
        task = { ...t, status: action.status, doneAt: action.status === 'done' && t.status !== 'done' ? todayISO() : t.status === 'done' ? undefined : t.doneAt };
        return task;
      });
      if (task && action.status === 'done' && p.annotations.every((a) => a.taskRef !== t_id(action.id))) {
        // verification loop: auto annotation
        const ann: Annotation = {
          id: `an-${Math.random().toString(36).slice(2, 8)}`,
          scope: task.pageUrl ? 'page' : 'site',
          pageUrl: task.pageUrl,
          date: todayISO(),
          category: 'task',
          note: `انجام تسک: ${task.title}`,
          source: 'task',
          taskRef: action.id,
        };
        return { ...p, tasks, annotations: [...p.annotations, ann] };
      }
      return { ...p, tasks };
    });
    case 'DELETE_TASK': return updateProject((p) => ({ ...p, tasks: p.tasks.filter((t) => t.id !== action.id) }));
    case 'MARK_TASK_DONE': return reducer(state, { type: 'MOVE_TASK', id: action.id, status: 'done' });
    case 'SET_TASK_VERIFY': return updateProject((p) => ({
      ...p,
      tasks: p.tasks.map((t) => (t.id === action.id ? { ...t, verifyReport: action.verify ?? undefined, status: 'verified' } : t)),
    }));
    case 'DISMISS_ALERT': return updateProject((p) => ({ ...p, alerts: p.alerts.map((a) => (a.id === action.id ? { ...a, dismissed: true } : a)) }));
    case 'RESTORE_ALERT': return updateProject((p) => ({ ...p, alerts: p.alerts.map((a) => (a.id === action.id ? { ...a, dismissed: false } : a)) }));
    case 'RESET': return makeSeed();
    default: return state;
  }
}

const t_id = (id: string) => id;

// ---------- context ----------
type Ctx = {
  state: AppState | null;
  dispatch: React.Dispatch<Action>;
  today: string;
};

const StoreCtx = createContext<Ctx>({ state: null, dispatch: () => {}, today: todayISO() });

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [dispatch] = useState<React.Dispatch<Action>>(() => (a: Action) => {
    setState((prev) => {
      if (!prev) return prev;
      return reducer(prev, a);
    });
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        // داده دمو باید نسبت به «امروز» تازه باشد؛ سری زمانی ۱۸۰ روزه با دیروزِ ذخیره‌شده
        // باعث صفر شدن روزهای آخر و افت‌های قیاسی می‌شود — پس روز عوض شد = بازسازی
        if (parsed && parsed.version === 2 && parsed.projects?.length && parsed.seededAt === todayISO()) {
          setState(parsed);
          return;
        }
      }
    } catch { /* ignore */ }
    setState(makeSeed());
  }, []);

  useEffect(() => {
    if (state) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
    }
  }, [state]);

  const today = todayISO();
  const value = useMemo(() => ({ state, dispatch, today }), [state, dispatch, today]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useApp(): Ctx {
  return useContext(StoreCtx);
}

export function useProject() {
  const { state } = useApp();
  if (!state) return null;
  return state.projects.find((p) => p.id === state.activeProjectId) ?? null;
}

// helpers exposed to components
export function newId(): string {
  return Math.random().toString(36).slice(2, 9);
}
export function dueDateStr(days: number): string {
  return addDays(todayISO(), days);
}

export type { Alert, Annotation, Group, Task };
