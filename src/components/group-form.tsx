'use client';

// =========================================================================
// مودال ساخت/ویرایش گروه — همان فرم برای هر دو حالت.
// ویرایش: نام، رنگ، نوع (دستی/قانون‌محور)، اعضا (افزودن/حذف لینک) و توضیح؛
// دقیقاً مثل وقتی که گروه جدید می‌سازید.
// =========================================================================

import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Search, Users, X } from 'lucide-react';
import type { Group } from '@/lib/types';
import { useApp, useProject, newId } from '@/lib/store';
import { faNum } from '@/lib/calc';
import { Btn, Field, Modal, cx, inputCls } from '@/components/ui';

const COLORS = ['#2563eb', '#ea580c', '#0891b2', '#7c3aed', '#059669', '#db2777', '#d97706', '#64748b'];

export function GroupFormModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing?: Group | null }) {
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

  const isEdit = !!editing;

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTab(editing.kind === 'rule' ? 'rule' : 'manual');
      setName(editing.name);
      setColor(editing.color ?? COLORS[0]);
      setSearch('');
      setSelected(editing.kind === 'manual' ? [...editing.pageIds] : []);
      setPaste('');
      setRule(editing.kind === 'rule' ? editing.rule ?? '/blog/' : '/blog/');
      setNote(editing.note ?? '');
    } else {
      setTab('manual');
      setName('');
      setColor(COLORS[0]);
      setSearch('');
      setSelected([]);
      setPaste('');
      setRule('/blog/');
      setNote('');
    }
  }, [open, editing]);

  if (!project) return null;

  const pasteUrls = paste.split(/[\n,;\s]+/).map((s) => s.trim()).filter(Boolean);
  const matched = project.pages.filter((p) => p.url.toLowerCase().includes(rule.toLowerCase()));

  const filtered = project.pages.filter((p) =>
    !search.trim() || p.url.toLowerCase().includes(search.toLowerCase()) || p.title.toLowerCase().includes(search.toLowerCase())
  );

  const submit = () => {
    if (isEdit && editing) {
      // ویرایش — همه‌چیز مثل ساخت گروه جدید قابل تغییر است
      if (tab === 'manual') {
        const all = Array.from(new Set([...selected, ...pasteUrls]));
        if (!name.trim() || all.length === 0) return;
        dispatch({
          type: 'UPDATE_GROUP',
          id: editing.id,
          patch: { name: name.trim(), kind: 'manual', color, note: note.trim() || undefined, rule: undefined, pageIds: all },
        });
      } else {
        if (!name.trim() || !rule.trim() || matched.length === 0) return;
        dispatch({
          type: 'UPDATE_GROUP',
          id: editing.id,
          patch: { name: name.trim(), kind: 'rule', rule: rule.trim(), color, note: note.trim() || undefined, pageIds: [] },
        });
      }
    } else {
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
    }
    onClose();
  };

  const toggle = (url: string) => {
    setSelected((s) => (s.includes(url) ? s.filter((u) => u !== url) : [...s, url]));
  };

  const canSubmit = isEdit
    ? !!name.trim() && (tab === 'manual' ? selected.length + pasteUrls.length > 0 : matched.length > 0)
    : !!name.trim() && (tab === 'manual' ? selected.length + pasteUrls.length > 0 : matched.length > 0);

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? `ویرایش گروه «${editing!.name}»` : 'گروه جدید'} wide>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Btn variant={tab === 'manual' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('manual')}><Users className="h-3.5 w-3.5" /> گروه‌بندی دستی</Btn>
          <Btn variant={tab === 'rule' ? 'primary' : 'outline'} size="sm" onClick={() => setTab('rule')}><FileSpreadsheet className="h-3.5 w-3.5" /> قانون‌محور (Rule-based)</Btn>
          {isEdit && tab !== (editing!.kind === 'rule' ? 'rule' : 'manual') && (
            <span className="text-[10px] font-bold text-amber-600">با تغییر نوع، اعضای گروه از نو محاسبه می‌شوند</span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="نام گروه">
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="مثلاً: مقالات پیلار" />
          </Field>
          <Field label="رنگ گروه">
            <div className="flex flex-wrap gap-1.5 pt-1.5">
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
                <p className="text-xs font-bold text-slate-600">
                  انتخاب از لیست صفحات
                  {isEdit && editing!.kind === 'manual' && (
                    <span className="ms-1.5 font-normal text-slate-400">(تیک‌های فعلی = اعضای کنونی گروه)</span>
                  )}
                </p>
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
              <span className="text-[11px] font-bold text-slate-500">
                صفحات گروه پس از ذخیره: {faNum(new Set([...selected, ...pasteUrls]).size)}
              </span>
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
          <Btn onClick={submit} disabled={!canSubmit}>
            {isEdit ? 'ذخیره تغییرات' : 'ساخت گروه'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
