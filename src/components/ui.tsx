'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronDown, Minus, Sparkles, X } from 'lucide-react';
import { faNum, faSignedPct, deltaView, posDeltaView } from '@/lib/calc';
import type { DeltaView as DeltaViewT } from '@/lib/calc';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

// ---------- Card ----------
export function Card({ children, className, pad = true }: { children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <div className={cx('rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]', pad && 'p-5', className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, sub, action }: { children: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h3 className="text-[15px] font-bold text-slate-800">{children}</h3>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

// ---------- Delta ----------
export function Delta({ v, suffix, size = 'sm', invert = false }: { v: number; suffix?: string; size?: 'xs' | 'sm' | 'md'; invert?: boolean }) {
  const good = invert ? v < 0 : v > 0;
  const color = v > 0.005 ? (good ? 'text-emerald-600' : 'text-rose-600') : v < -0.005 ? (good ? 'text-emerald-600' : 'text-rose-600') : 'text-slate-400';
  const Icon = v > 0.005 ? ArrowUpRight : v < -0.005 ? ArrowDownRight : Minus;
  const cls = size === 'md' ? 'text-sm' : size === 'xs' ? 'text-[10px]' : 'text-xs';
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular-nums', color, cls)}>
      <Icon className={size === 'md' ? 'h-4 w-4' : 'h-3 w-3'} strokeWidth={2.5} />
      {faSignedPct(v)}
      {suffix}
    </span>
  );
}

// ---------- PosDelta: تغییر پوزیشن (کمتر = بهتر) — فلش جهت واقعی عدد را نشان می‌دهد
export function PosDelta({ cur, prev, size = 'sm' }: { cur: number | null; prev: number | null; size?: 'xs' | 'sm' | 'md' }) {
  if (cur == null || prev == null) return <span className="text-[10px] text-slate-300">—</span>;
  const d = cur - prev;
  const improved = d < -0.05;
  const worsened = d > 0.05;
  const cls = size === 'md' ? 'text-sm' : size === 'xs' ? 'text-[10px]' : 'text-xs';
  if (!improved && !worsened) {
    return <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular-nums text-slate-400', cls)}><Minus className={size === 'md' ? 'h-4 w-4' : 'h-3 w-3'} strokeWidth={2.5} />{faNum(0, 1)}</span>;
  }
  const Icon = improved ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular-nums', improved ? 'text-emerald-600' : 'text-rose-600', cls)}>
      <Icon className={size === 'md' ? 'h-4 w-4' : 'h-3 w-3'} strokeWidth={2.5} />
      {faNum(Math.abs(d), 1)}
    </span>
  );
}

// ---------- DeltaV: نمایش Δ طبق §۰.۳ ----------
// prev=0 و cur>0 ← «جدید» (بدون درصد)؛ هر دو صفر ← «—»؛ پوزیشن: اختلاف رتبه با رنگ وارونه
export function DeltaV({ view, size = 'sm' }: { view: DeltaViewT; size?: 'xs' | 'sm' | 'md' }) {
  const cls = size === 'md' ? 'text-sm' : size === 'xs' ? 'text-[10px]' : 'text-xs';
  const icon = size === 'md' ? 'h-4 w-4' : 'h-3 w-3';
  if (view.kind === 'new') {
    return (
      <span className={cx('inline-flex items-center gap-0.5 font-bold tabular-nums text-emerald-600', cls)}>
        <Sparkles className={icon} strokeWidth={2.5} />
        جدید
      </span>
    );
  }
  if (view.kind === 'none') {
    return <span className={cx('inline-flex items-center font-semibold tabular-nums text-slate-300', cls)}>—</span>;
  }
  if (view.kind === 'pos') {
    const improved = view.d < -0.05;
    const worsened = view.d > 0.05;
    if (!improved && !worsened) {
      return <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular-nums text-slate-400', cls)}><Minus className={icon} strokeWidth={2.5} />{faNum(0, 1)}</span>;
    }
    const Icon = improved ? ArrowDownRight : ArrowUpRight;
    return (
      <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular-nums', improved ? 'text-emerald-600' : 'text-rose-600', cls)} title="کاهش پوزیشن (رتبه عددی) = بهبود">
        <Icon className={icon} strokeWidth={2.5} />
        {faNum(Math.abs(view.d), 1)} رتبه
      </span>
    );
  }
  const v = view.v;
  const good = v > 0;
  const color = v > 0.005 ? (good ? 'text-emerald-600' : 'text-rose-600') : v < -0.005 ? (good ? 'text-emerald-600' : 'text-rose-600') : 'text-slate-400';
  const Icon = v > 0.005 ? ArrowUpRight : v < -0.005 ? ArrowDownRight : Minus;
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular-nums', color, cls)}>
      <Icon className={icon} strokeWidth={2.5} />
      {faSignedPct(v)}
    </span>
  );
}

// ---------- KPI ----------
export function KPI({ label, value, delta, sub, accent }: { label: string; value: string; delta?: number; sub?: string; accent?: string }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {accent && <span className="h-2 w-2 rounded-full" style={{ background: accent }} />}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-xl font-extrabold tabular-nums text-slate-900">{value}</span>
        {delta !== undefined && <Delta v={delta} size="xs" />}
      </div>
      {sub && <p className="mt-1 text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

// ---------- Badge ----------
const badgeTones: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-rose-50 text-rose-700',
  amber: 'bg-amber-50 text-amber-700',
  blue: 'bg-blue-50 text-blue-700',
  purple: 'bg-purple-50 text-purple-700',
  teal: 'bg-teal-50 text-teal-700',
  cyan: 'bg-cyan-50 text-cyan-700',
};

export function Badge({ children, tone = 'slate', className }: { children: React.ReactNode; tone?: keyof typeof badgeTones; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold', badgeTones[tone], className)}>
      {children}
    </span>
  );
}

export function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />;
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[8vh] backdrop-blur-[2px]" onClick={onClose}>
      <div
        className={cx('w-full rounded-2xl border border-slate-200 bg-white shadow-2xl', wide ? 'max-w-4xl' : 'max-w-lg')}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-[15px] font-bold text-slate-800">{title}</h3>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="بستن">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="max-h-[74vh] overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// ---------- Button ----------
export function Btn({ children, onClick, variant = 'primary', size = 'md', className, disabled, type = 'button', title }: {
  children: React.ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'soft'; size?: 'sm' | 'md'; className?: string; disabled?: boolean; type?: 'button' | 'submit'; title?: string;
}) {
  const base = 'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm';
  const variants = {
    primary: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
    soft: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
    ghost: 'text-slate-600 hover:bg-slate-100',
    outline: 'border border-slate-300 text-slate-700 hover:bg-slate-50 bg-white',
    danger: 'bg-rose-50 text-rose-700 hover:bg-rose-100',
  };
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} className={cx(base, sizes, variants[variant], className)}>
      {children}
    </button>
  );
}

// ---------- Tabs ----------
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void; className?: string }) {
  return (
    <div className={cx('inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/80 p-1', className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
            value === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ms-1 tabular-nums text-[10px] text-slate-400">({faNum(t.count)})</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- Table ----------
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cx('px-3 py-2 text-start text-[11px] font-semibold text-slate-500', className)}>{children}</th>;
}

export function TableShell({ children, cols }: { children: React.ReactNode; cols?: number }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        {cols ? <colgroup>{Array.from({ length: cols }).map((_, i) => <col key={i} />)}</colgroup> : null}
        {children}
      </table>
    </div>
  );
}

export function Tr({ children, onClick, className, active }: { children: React.ReactNode; onClick?: () => void; className?: string; active?: boolean }) {
  return (
    <tr
      onClick={onClick}
      className={cx('border-t border-slate-100 transition-colors', onClick && 'cursor-pointer hover:bg-slate-50', active && 'bg-emerald-50/40', className)}
    >
      {children}
    </tr>
  );
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cx('px-3 py-2.5 text-slate-700', className)}>{children}</td>;
}

// ---------- EmptyState ----------
export function EmptyState({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      {icon && <div className="text-slate-300">{icon}</div>}
      <p className="text-sm font-semibold text-slate-500">{title}</p>
      {sub && <p className="max-w-xs text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

// ---------- PageHeader ----------
export function PageHeader({ title, sub, actions }: { title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
        {sub && <p className="mt-1 text-[13px] text-slate-500">{sub}</p>}
      </div>
      <div className="flex items-center gap-2">{actions}</div>
    </div>
  );
}

// ---------- Sparkline ----------
export function Sparkline({ points, w = 88, h = 24, color = '#10b981' }: { points: number[]; w?: number; h?: number; color?: string }) {
  if (points.length < 2) return <span className="text-[10px] text-slate-300">—</span>;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = max - min || 1;
  const dir = 'rtl';
  void dir;
  const pts = points.map((v, i) => `${(i / (points.length - 1)) * w},${h - ((v - min) / span) * (h - 2) - 1}`);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---------- Skeleton / loader ----------
export function Loader({ label = 'در حال بارگذاری داشبورد…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-400">
      <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-slate-200 border-t-emerald-600" />
      <p className="text-xs font-medium">{label}</p>
    </div>
  );
}

// ---------- avatar ----------
export function Avatar({ name }: { name: string }) {
  const hues = ['bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700', 'bg-purple-100 text-purple-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700'];
  const h = hues[name.length % hues.length];
  return (
    <span className={cx('inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold', h)}>
      {name.slice(0, 1)}
    </span>
  );
}

// ---------- form primitives ----------
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

// ---------- ShowMore — الگوی «متن فیدشونده» مقاله‌های طولانی ----------
// محتوای بلند تا ارتفاع مشخصی نمایش داده می‌شود، لبه‌اش به‌نرمی محو می‌شود و
// با دکمه «نمایش بیشتر» بقیه با انیمیشن باز می‌شود (و برعکس).
export function ShowMore({
  children, collapsedHeight, fadeTo = '#ffffff',
  moreLabel = 'نمایش بیشتر', lessLabel = 'نمایش کمتر', className,
}: {
  children: React.ReactNode;
  collapsedHeight: number; // px — ارتفاع حالت جمع‌شده
  fadeTo?: string;        // رنگ پس‌زمینه‌ای که فید به سمت آن محو می‌شود
  moreLabel?: string;
  lessLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const innerRef = useRef<HTMLDivElement>(null);
  const [maxH, setMaxH] = useState<number | null>(collapsedHeight); // null = بدون محدودیت
  const [overflows, setOverflows] = useState(false);
  const maxRef = useRef<number | null>(collapsedHeight);
  maxRef.current = maxH;

  // آیا محتوا از ارتفاع جمع‌شده بلندتر است؟ (فقط آن‌وقت دکمه معنا دارد)
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > collapsedHeight + 8);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [collapsedHeight]);

  // انیمیشن باز/بسته: باز → تا scrollHeight و بعد آزادسازی؛ بسته → قفل روی ارتفاع فعلی و جمع‌شدن
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    if (open) {
      setMaxH(el.scrollHeight);
      const t = setTimeout(() => setMaxH(null), 540);
      return () => clearTimeout(t);
    }
    if (maxRef.current === null) {
      setMaxH(el.offsetHeight);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => setMaxH(collapsedHeight)); });
      return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); };
    }
    setMaxH(collapsedHeight);
  }, [open, collapsedHeight]);

  return (
    <div className={cx('relative', className)}>
      <div
        ref={innerRef}
        className="overflow-hidden transition-[max-height] duration-500 ease-in-out"
        style={{ maxHeight: maxH === null ? undefined : maxH }}
      >
        {children}
      </div>
      {overflows && !open && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-24"
          style={{ background: `linear-gradient(to top, ${fadeTo} 8%, ${fadeTo}d9 45%, ${fadeTo}00 100%)` }}
        />
      )}
      {overflows && (
        <div className={cx('relative z-10 flex justify-center', open ? 'mt-3' : '-mt-7')}>
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-emerald-700 shadow-sm transition-all hover:border-emerald-300 hover:bg-emerald-50 hover:shadow"
          >
            {open ? lessLabel : moreLabel}
            <ChevronDown className={cx('h-3.5 w-3.5 transition-transform duration-300', open && 'rotate-180')} />
          </button>
        </div>
      )}
    </div>
  );
}
