import type { Daily, Page, Annotation } from './types';

// ---------- deterministic RNG ----------
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- dates ----------
export const DAY = 86400000;
export const TOTAL_DAYS = 180;

export function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(isoDate: string, n: number): string {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return '';
  return iso(new Date(d.getTime() + n * DAY));
}
export function daysBetween(a: string, b: string): number {
  if (!a || !b) return 0;
  const t = (new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / DAY;
  return Number.isNaN(t) ? 0 : Math.round(t);
}
export function todayISO(): string {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

// Jalali display
const faDateFmt = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
const faDateShort = new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' });
const faWeekday = new Intl.DateTimeFormat('fa-IR', { weekday: 'long' });
export function faDate(isoDate: string): string { return faDateFmt.format(new Date(isoDate + 'T00:00:00Z')); }
export function faDateShortFmt(isoDate: string): string { return faDateShort.format(new Date(isoDate + 'T00:00:00Z')); }
export function faWeekdayFmt(isoDate: string): string { return faWeekday.format(new Date(isoDate + 'T00:00:00Z')); }

// ---------- numbers ----------
export function faNum(n: number, digits = 0): string {
  return n.toLocaleString('fa-IR', { maximumFractionDigits: digits });
}
export function faPct(x: number, digits = 1): string {
  const v = x * 100;
  return v.toLocaleString('fa-IR', { maximumFractionDigits: digits }) + '٪';
}
export function faSignedPct(x: number, digits = 1): string {
  const sign = x > 0 ? '+' : x < 0 ? '−' : '';
  return sign + Math.abs(x * 100).toLocaleString('fa-IR', { maximumFractionDigits: digits }) + '٪';
}
export function faCompact(n: number): string {
  if (n >= 10000) return (n / 1000).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' هزار';
  return faNum(Math.round(n));
}

// ---------- series utilities ----------
export function dailyBetween(page: Page, from: string, to: string): Daily[] {
  // to exclusive
  return page.daily.filter((x) => x.d >= from && x.d < to);
}

export type Agg = { clicks: number; impressions: number; ctr: number; position: number | null; days: number };

export function aggregate(pages: Page[], from: string, to: string): Agg {
  let clicks = 0, impressions = 0, wPos = 0, wSum = 0, days = 0;
  for (const p of pages) {
    for (const x of dailyBetween(p, from, to)) {
      clicks += x.c; impressions += x.i; days++;
      if (x.p != null && x.i > 0) { wPos += x.p * x.i; wSum += x.i; }
    }
  }
  return {
    clicks, impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position: wSum > 0 ? wPos / wSum : null,
    days,
  };
}

export function pageAgg(page: Page, from: string, to: string): Agg {
  return aggregate([page], from, to);
}

// current window [today-period, today] vs previous window
export function windowPair(period: number, today: string): { cur: [string, string]; prev: [string, string] } {
  const end = addDays(today, 1); // exclusive tomorrow
  const curStart = addDays(today, -(period - 1));
  const prevEnd = curStart;
  const prevStart = addDays(curStart, -period);
  return { cur: [curStart, end], prev: [prevStart, prevEnd] };
}

export function delta(cur: number, prev: number): number {
  if (prev === 0) return cur > 0 ? 1 : 0;
  return (cur - prev) / prev;
}

// pages within a set with per-page window aggregates
export type PageMover = { page: Page; agg: Agg; prev: Agg; delta: number };

export function pageMovers(pages: Page[], period: number, today: string): PageMover[] {
  const { cur, prev } = windowPair(period, today);
  return pages.map((page) => {
    const a = pageAgg(page, cur[0], cur[1]);
    const b = pageAgg(page, prev[0], prev[1]);
    return { page, agg: a, prev: b, delta: delta(a.clicks, b.clicks) };
  });
}

export function topQueries(pages: Page[], _from: string, _to: string, limit = 10) {
  // نکته: آمار کوئری‌ها از داده‌های ثابت ۲۸روزه سرچ کنسول ساخته شده‌اند؛
  // پارامترهای from/to صرفاً برای هم‌خوانی امضا حفظ شده‌اند تا با انتخاب دوره کاربر گمراه‌کننده نباشد.
  void _from; void _to;
  const map = new Map<string, { q: string; clicks: number; impressions: number; position: number; money?: boolean }>();
  for (const p of pages) {
    for (const q of p.queries) {
      const ex = map.get(q.q) ?? { q: q.q, clicks: 0, impressions: 0, position: q.position, money: q.money };
      ex.clicks += q.clicks; ex.impressions += q.impressions;
      map.set(q.q, ex);
    }
  }
  const arr = [...map.values()];
  return arr.sort((a, b) => b.clicks - a.clicks).slice(0, limit);
}

// annotations relevant to a set of pages + site-wide
export function annotationsFor(annotations: Annotation[], pageUrls: string[]): Annotation[] {
  const urls = new Set(pageUrls);
  return annotations.filter((a) => a.scope === 'site' || (a.pageUrl && urls.has(a.pageUrl)));
}

// effect report for an annotation (before/after windows + control)
export type EffectVerdict = 'positive' | 'negative' | 'neutral' | 'insufficient' | 'concurrent';

export type EffectReport = {
  verdict: EffectVerdict;
  before: Agg;
  after: Agg;
  controlBefore: Agg;
  controlAfter: Agg;
  controlDelta: number;
  pageDelta: number;
  windowDays: number;
  afterDays: number; // روزهای واقعیِ سپری‌شده بعد از تغییر (وقتی ناقص است از windowDays کمتر است)
  pageDeltaDaily: number | null; // مقایسه نرمال‌شده با میانگین روزانه (فقط وقتی پنجره ناقص است)
  controlDeltaDaily: number | null;
  otherAnnotations: Annotation[];
};

export function effectReport(
  annotation: Annotation,
  pages: Page[],
  annotations: Annotation[],
  windowDays: number,
  today: string
): EffectReport | null {
  const url = annotation.pageUrl;
  const page = pages.find((p) => p.url === url);
  if (!page) return null;

  const before: [string, string] = [addDays(annotation.date, -windowDays), annotation.date];
  const afterEnd = addDays(annotation.date, windowDays);
  const after: [string, string] = [annotation.date, afterEnd];

  // if not enough days after annotation
  const daysAfter = daysBetween(annotation.date, today);
  if (daysAfter < windowDays) {
    // پنجره ناقص: برای مقایسه منصفانه از میانگین روزانه استفاده می‌کنیم
    const b = pageAgg(page, before[0], before[1]);
    const a = pageAgg(page, after[0], after[1]);
    const cb = aggregate(pages.filter((p) => p.url !== url), before[0], before[1]);
    const ca = aggregate(pages.filter((p) => p.url !== url), after[0], after[1]);
    const d = Math.max(1, daysAfter);
    const pageDeltaDaily = b.clicks > 0 ? delta(a.clicks / d, b.clicks / windowDays) : null;
    const controlDeltaDaily = cb.clicks > 0 ? delta(ca.clicks / d, cb.clicks / windowDays) : null;
    return {
      verdict: 'insufficient', before: b, after: a,
      controlBefore: cb, controlAfter: ca,
      controlDelta: 0, pageDelta: 0, windowDays, afterDays: d, pageDeltaDaily, controlDeltaDaily,
      otherAnnotations: [],
    };
  }

  const b = pageAgg(page, before[0], before[1]);
  const a = pageAgg(page, after[0], after[1]);

  // control: whole site excluding this page
  const others = pages.filter((p) => p.url !== url);
  const cb = aggregate(others, before[0], before[1]);
  const ca = aggregate(others, after[0], after[1]);
  const controlDelta = delta(ca.clicks, cb.clicks);
  const pageDelta = delta(a.clicks, b.clicks);

  // concurrent annotations in overlapping window (same page or site-wide), ±windowDays/2
  const near = (x: Annotation) => {
    if (x.id === annotation.id) return false;
    const dist = Math.abs(daysBetween(x.date, annotation.date));
    const scopeMatch = x.scope === 'site' || x.pageUrl === url;
    return scopeMatch && dist <= Math.ceil(windowDays / 2) + 3;
  };
  const otherAnnotations = annotations.filter(near);

  let verdict: EffectVerdict;
  const rel = pageDelta - controlDelta;
  // حداقل حجم مطلق برای معنادار بودن: اختلاف چند کلیک روی صفحه کوچک نویز است
  const smallVolume = Math.max(a.clicks, b.clicks) < 10;
  if (otherAnnotations.length > 0) verdict = 'concurrent';
  else if (smallVolume && Math.abs(rel) <= 0.15) verdict = 'neutral';
  else if (rel > 0.1) verdict = 'positive';
  else if (rel < -0.1) verdict = 'negative';
  else verdict = 'neutral';

  return { verdict, before: b, after: a, controlBefore: cb, controlAfter: ca, controlDelta, pageDelta, windowDays, afterDays: windowDays, pageDeltaDaily: null, controlDeltaDaily: null, otherAnnotations };
}
