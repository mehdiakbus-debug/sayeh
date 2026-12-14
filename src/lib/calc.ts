import type { Daily, Page, Annotation, AnnotationCategory, Group } from './types';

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

// تأخیر داده سرچ کنسول (§۰.۱): آخرین روزِ موجود (E) معمولاً امروز منهای ۲ یا ۳ است.
// تمام بازه‌ها به E ختم می‌شوند، نه «امروز»؛ در UI همیشه «داده تا تاریخ X» نوشته شود.
export const GSC_DELAY_DAYS = 2;

export function dataEnd(today: string): string {
  return addDays(today, -GSC_DELAY_DAYS);
}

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

// ---------- جدول CTR مرجع (§۰.۷) — برای تشخیص «CTR پایین نسبت به پوزیشن» ----------
const EXPECTED_CTR_TABLE: readonly [number, number][] = [
  [1, 0.27], [2, 0.15], [3, 0.10], [4, 0.07], [5, 0.055], [6, 0.045], [7, 0.035],
  [8, 0.03], [9, 0.025], [10, 0.022], [15, 0.015], [20, 0.008], [Infinity, 0.008],
];
export function expectedCtr(pos: number | null | undefined): number {
  if (pos == null || !Number.isFinite(pos) || pos < 1) return EXPECTED_CTR_TABLE[0][1];
  for (const [maxPos, ctr] of EXPECTED_CTR_TABLE) {
    if (pos <= maxPos) return ctr;
  }
  return 0.008;
}

// تخمین فرصت «پتانسیل بالا» (§۱.۶) — با برچسب «تخمین»
export function ctrGapClicks(impressions: number, ctr: number, pos: number | null): number {
  const gap = Math.max(0, expectedCtr(pos) - ctr);
  return Math.round(impressions * gap);
}
// تخمین فرصت «Striking Distance» (§۱.۶): impressions × ExpectedCTR(8) − clicks
export function top10Upside(impressions: number, clicks: number): number {
  return Math.round(impressions * expectedCtr(8) - clicks);
}

// ---------- نمایش Δ طبق §۰.۳ ----------
// prev=0 و cur>0 ← «جدید» بدون درصد؛ هر دو صفر ← «—»؛ ΔPosition = اختلاف رتبه (منفی یعنی بهبود).
export type DeltaView =
  | { kind: 'pct'; v: number }
  | { kind: 'new' }
  | { kind: 'none' }
  | { kind: 'pos'; d: number };

export function deltaView(cur: number, prev: number): DeltaView {
  if (prev === 0 && cur > 0) return { kind: 'new' };
  if (prev === 0 && cur === 0) return { kind: 'none' };
  if (prev === 0) return { kind: 'none' };
  return { kind: 'pct', v: (cur - prev) / prev };
}
export function posDeltaView(cur: number | null, prev: number | null): DeltaView {
  if (cur == null || prev == null) return { kind: 'none' };
  return { kind: 'pos', d: cur - prev };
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

// دوره جاری [E−N+1, E] و دوره قبلی [E−2N+1, E−N] — هم‌طول، بلافاصله قبل (§۰.۳)
// E = آخرین روز داده (امروز منهای تأخیر GSC). همه‌ی بازه‌ها به E ختم می‌شوند.
export function windowPair(period: number, today: string): { cur: [string, string]; prev: [string, string] } {
  const e = dataEnd(today);
  const end = addDays(e, 1); // exclusive: روز بعد از E
  const curStart = addDays(e, -(period - 1));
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
  // پارامترهای from/to صرفاً برای هم‌خوانی امضا حفظ شده‌اند.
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

// ==========================================================================
// گزارش اثر (§۳.۳) — موتور کامل
// گام ۱: Δt | گام ۲: گروه کنترل (هم‌گروه + تطبیق اندازه + fallback سایت)
// گام ۳: AdjustedLift = (1+Δt)/(1+Δc) − 1 | گام ۴: نویز σ و سطح اطمینان
// ==========================================================================
export type EffectStatus = 'waiting' | 'insufficient' | 'concurrent' | 'ok';
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'none';
export type EffectVerdict = 'positive' | 'negative' | 'neutral' | 'none';

export type EffectControl = {
  label: string;          // نام گروه کنترل یا «بقیه سایت»
  pages: number;
  before: Agg;
  after: Agg;
  delta: number;          // Δc — تغییر نسبی کلیک کنترل
  kind: 'group' | 'site-fallback' | 'manual';
};

export type EffectMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

export type EffectReport = {
  status: EffectStatus;
  n: number;
  skip: number;
  T: string;              // تاریخ Annotation
  E: string;              // آخرین روز داده
  readyAt: string;        // T + N + skip
  daysToReady: number;    // مثبت = روز مانده تا داده کامل
  before: Agg;            // [T−N, T−1]
  after: Agg;             // [T+1+skip, T+N+skip]
  control: EffectControl | null; // null = بدون گروه کنترل (سایت-محور)
  pageDelta: number;      // Δt
  controlDelta: number | null;   // Δc
  adjustedLift: number | null;   // (1+Δt)/(1+Δc) − 1 — روی کلیک
  expectedAfter: number | null;  // before_t × (1+Δc)
  incrementalClicks: number | null; // after_t − ExpectedAfter
  adjPositionChange: number | null; // Δpos_t − Δpos_c (واحد: رتبه)
  primaryMetric: EffectMetric;
  primaryLabel: string;
  primaryLift: number | null;
  noise: { sigma: number | null; windows: number; level: ConfidenceLevel };
  verdict: EffectVerdict;
  concurrent: Annotation[];
  minVolumeOk: boolean;   // Σclicks_before ≥ حد
  coverageOk: boolean;    // ≥۸۰٪ روزهای پنجره داده دارند
  scope: 'page' | 'site' | 'group';
};

// متریک اصلی هر دسته (§۳.۳):
// Title→CTR (ثانویه کلیک)، Content→کلیک/پوزیشن، Link→پوزیشن/کلیک، Technical→ایمپرشن/کلیک
const CATEGORY_PRIMARY: Record<AnnotationCategory, { metric: EffectMetric; label: string }> = {
  title: { metric: 'ctr', label: 'CTR (ثانویه: کلیک)' },
  content: { metric: 'clicks', label: 'کلیک و پوزیشن' },
  link: { metric: 'position', label: 'پوزیشن (ثانویه: کلیک)' },
  technical: { metric: 'impressions', label: 'ایمپرشن (ثانویه: کلیک)' },
  google: { metric: 'clicks', label: 'کلیک' },
  uiux: { metric: 'clicks', label: 'کلیک' },
  wpauto: { metric: 'clicks', label: 'کلیک' },
  task: { metric: 'clicks', label: 'کلیک' },
  other: { metric: 'clicks', label: 'کلیک' },
};

function stdDev(xs: number[]): number {
  if (xs.length === 0) return 0;
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  const varSum = xs.reduce((s, x) => s + (x - mean) * (x - mean), 0);
  return Math.sqrt(varSum / xs.length);
}

export type EffectOptions = {
  skip?: number;
  groups?: Group[];
  controlGroupId?: string; // انتخاب دستی گروه کنترل
  minClicks?: number;      // حد حجم (پیش‌فرض ۱۰۰)
};

export function effectReport(
  annotation: Annotation,
  pages: Page[],
  annotations: Annotation[],
  n: number,
  today: string,
  opts: EffectOptions = {}
): EffectReport | null {
  const skip = opts.skip ?? 0;
  const minClicks = opts.minClicks ?? 100;
  const E = dataEnd(today);
  const T = annotation.date;
  const readyAt = addDays(T, n + skip);
  const daysToReady = daysBetween(E, readyAt);

  const scope = annotation.scope;
  const url = annotation.pageUrl;
  const page = scope === 'page' && url ? pages.find((p) => p.url === url) : null;
  if (scope === 'page' && !page) return null;
  const group = scope === 'group' && annotation.groupId
    ? (opts.groups ?? []).find((g) => g.id === annotation.groupId) ?? null
    : null;
  if (scope === 'group' && !group) return null;

  // پنجره‌ها (§۳.۳): Before=[T−N, T−1]، After=[T+1+skip, T+N+skip]؛ روز T حذف می‌شود
  const beforeWin: [string, string] = [addDays(T, -n), T];
  const afterWin: [string, string] = [addDays(T, 1 + skip), addDays(T, n + skip + 1)];
  const inWindow = (d: string) => d >= beforeWin[0] && d <= addDays(T, n + skip);

  const treated: Page[] = scope === 'page' ? [page!] : scope === 'group' ? groupPagesOf(pages, group!) : pages;
  const treatedUrls = new Set(treated.map((p) => p.url));
  const before = aggregate(treated, beforeWin[0], beforeWin[1]);
  const after = aggregate(treated, afterWin[0], afterWin[1]);

  // صفحاتی که در بازه [T−N, T+N+skip] Annotation دارند، از کنترل حذف می‌شوند
  const contaminated = (p: Page) =>
    annotations.some((x) => x.id !== annotation.id && x.scope === 'page' && x.pageUrl === p.url && inWindow(x.date));

  // ---------- گام ۲: انتخاب گروه کنترل ----------
  let control: EffectControl | null = null;
  if (scope === 'page' && page) {
    let cPages: Page[] = [];
    let label = '';
    let kind: EffectControl['kind'] = 'group';

    if (opts.controlGroupId) {
      const g = opts.groups?.find((x) => x.id === opts.controlGroupId);
      if (g) {
        cPages = groupPagesOf(pages, g).filter((p) => p.url !== url && !contaminated(p));
        label = g.name;
        kind = 'manual';
      }
    } else {
      // بزرگ‌ترین گروه غیر هوشمندِ شامل URL
      const containers = (opts.groups ?? [])
        .map((g) => ({ g, members: groupPagesOf(pages, g) }))
        .filter((x) => x.g.kind !== 'smart' && x.members.some((p) => p.url === url))
        .sort((a, b) => b.members.length - a.members.length);
      const best = containers[0];
      if (best) {
        label = best.g.name;
        cPages = best.members.filter((p) => p.url !== url && !contaminated(p));
      }
    }

    // تطبیق اندازه (matched control): ۰٫۵× ≤ clicks_before ≤ ۲× نسبت به treated
    const treatedClicks = before.clicks;
    const matched = cPages.filter((p) => {
      const b = pageAgg(p, beforeWin[0], beforeWin[1]);
      return treatedClicks > 0 ? b.clicks >= 0.5 * treatedClicks && b.clicks <= 2 * treatedClicks : b.clicks > 0;
    });
    const sumBefore = matched.reduce((s, p) => s + pageAgg(p, beforeWin[0], beforeWin[1]).clicks, 0);

    // اگر کنترل کمتر از ۵ صفحه شد یا Σclicks_before(control) < ۱۰۰:
    // کل سایت منهای treated و منهای صفحات دارای Annotation در بازه
    if (matched.length < 5 || sumBefore < minClicks) {
      const fallback = pages.filter((p) => p.url !== url && !contaminated(p));
      control = {
        label: 'بقیه سایت', pages: fallback.length, kind: 'site-fallback',
        before: aggregate(fallback, beforeWin[0], beforeWin[1]),
        after: aggregate(fallback, afterWin[0], afterWin[1]),
        delta: 0,
      };
    } else {
      control = {
        label, pages: matched.length, kind,
        before: aggregate(matched, beforeWin[0], beforeWin[1]),
        after: aggregate(matched, afterWin[0], afterWin[1]),
        delta: 0,
      };
    }
  }
  // اگر Annotation سایت-محور است، کنترل داخلی وجود ندارد (§۳.۳)
  // اگر گروه-محور است: کنترل = بقیه سایت (منهای اعضای گروه و صفحات آلوده)
  if (scope === 'group' && group) {
    const fallback = pages.filter((p) => !treatedUrls.has(p.url) && !contaminated(p));
    if (fallback.length > 0) {
      control = {
        label: 'بقیه سایت', pages: fallback.length, kind: 'site-fallback',
        before: aggregate(fallback, beforeWin[0], beforeWin[1]),
        after: aggregate(fallback, afterWin[0], afterWin[1]),
        delta: 0,
      };
    }
  }

  if (control) {
    control.delta = control.before.clicks > 0
      ? (control.after.clicks - control.before.clicks) / control.before.clicks
      : (control.after.clicks > 0 ? 1 : 0);
  }

  // ---------- گام ۱: Δt ----------
  const pageDelta = before.clicks > 0 ? (after.clicks - before.clicks) / before.clicks : (after.clicks > 0 ? 1 : 0);
  const controlDelta = control ? control.delta : null;

  // ---------- گام ۳: اثر تعدیل‌شده ----------
  const adjustedLift = controlDelta != null && (1 + controlDelta) !== 0
    ? (1 + pageDelta) / (1 + controlDelta) - 1
    : pageDelta;
  const expectedAfter = controlDelta != null ? before.clicks * (1 + controlDelta) : null;
  const incrementalClicks = expectedAfter != null ? after.clicks - expectedAfter : null;
  const adjPositionChange = control && before.position != null && after.position != null
    ? (after.position - before.position) - ((control.after.position ?? 0) - (control.before.position ?? 0))
    : null;

  // AdjustedLift روی متریک اصلی دسته
  const pm = CATEGORY_PRIMARY[annotation.category];
  const primaryMetric = pm.metric;
  const relLift = (tb: number, ta: number, cb: number, ca: number): number | null => {
    if (tb <= 0 || cb <= 0) return null;
    const dt = (ta - tb) / tb;
    const dc = (ca - cb) / cb;
    return (1 + dt) / (1 + dc) - 1;
  };
  let primaryLift: number | null = null;
  if (primaryMetric === 'clicks') {
    primaryLift = adjustedLift;
  } else if (primaryMetric === 'ctr') {
    primaryLift = control
      ? relLift(before.ctr, after.ctr, control.before.ctr, control.after.ctr)
      : (before.ctr > 0 ? (after.ctr - before.ctr) / before.ctr : null);
  } else if (primaryMetric === 'impressions') {
    primaryLift = control
      ? relLift(before.impressions, after.impressions, control.before.impressions, control.after.impressions)
      : (before.impressions > 0 ? (after.impressions - before.impressions) / before.impressions : null);
  } else if (primaryMetric === 'position') {
    primaryLift = adjPositionChange;
  }
  if (primaryLift == null && primaryMetric !== 'position') primaryLift = adjustedLift;

  // ---------- تغییرهای هم‌زمان در [T−N, T+N+skip] ----------
  // همان URL، گروه‌های حاوی آن، یا scope سایت (به‌خصوص Google Update و Technical Fix)
  const concurrent = annotations.filter((x) => {
    if (x.id === annotation.id) return false;
    if (x.includeInImpact === false || x.isMinor) return false;
    if (!inWindow(x.date)) return false;
    if (x.scope === 'site') return true;
    if (scope === 'group' && group) {
      // حاشیه‌نویسی صفحه‌ای روی اعضای همین گروه یا حاشیه‌نویسی همین گروه = هم‌زمان
      if (x.scope === 'group') return x.groupId === group.id;
      return x.pageUrl != null && treatedUrls.has(x.pageUrl);
    }
    if (scope === 'page' && url) {
      if (x.pageUrl === url) return true;
      return (opts.groups ?? []).some((g) =>
        g.kind !== 'smart' &&
        groupPagesOf(pages, g).some((p) => p.url === url) &&
        x.pageUrl != null &&
        groupPagesOf(pages, g).some((p) => p.url === x.pageUrl));
    }
    return false;
  });

  // حد حجم: Σclicks_before < ۱۰۰ ← «داده کافی نیست» (§۰.۶ + §۳.۳)
  const minVolumeOk = before.clicks >= minClicks;
  const expectedDays = n;
  const daysWithData = treated.reduce((mx, p) =>
    Math.max(mx, dailyBetween(p, beforeWin[0], beforeWin[1]).filter((x) => x.i > 0 || x.c > 0).length), 0);
  const coverageOk = daysWithData >= expectedDays * 0.8;

  // ---------- گام ۴: نویز تاریخی (σ) ----------
  const noise = { sigma: null as number | null, windows: 0, level: 'none' as ConfidenceLevel };
  {
    // ۹۰ روز قبل از Before را به پنجره‌های غیرهمپوشان N روزه بشکن (از جدید به قدیم)؛
    // پنجره‌های دارای Annotation حذف می‌شوند.
    const noiseStart = addDays(beforeWin[0], -90);
    const wins: [string, string][] = [];
    let cursor = beforeWin[0];
    while (addDays(cursor, -n) >= noiseStart && wins.length < 8) {
      const wStart = addDays(cursor, -n);
      const hasAnn = annotations.some((x) =>
        x.includeInImpact !== false && !x.isMinor && inRange(x.date, wStart, cursor));
      if (!hasAnn) wins.push([wStart, cursor]);
      cursor = wStart;
    }
    // برای هر جفت پنجره‌ی متوالی، همان AdjustedLift را (treated در برابر control) حساب کن
    const pairLifts: number[] = [];
    for (let k = 0; k + 1 < wins.length; k++) {
      const [ns, ne] = wins[k];       // جدیدتر
      const [os, oe] = wins[k + 1];   // قدیمی‌تر
      const tOld = aggregate(treated, os, oe);
      const tNew = aggregate(treated, ns, ne);
      const cOldP = cPagesFor(control, pages, url, scope, annotations, opts.groups ?? [], os, oe, treatedUrls);
      const cNewP = cPagesFor(control, pages, url, scope, annotations, opts.groups ?? [], ns, ne, treatedUrls);
      const cOld = cOldP.length ? aggregate(cOldP, os, oe) : null;
      const cNew = cNewP.length ? aggregate(cNewP, ns, ne) : null;
      const l = relLiftPair(tOld, tNew, cOld, cNew);
      if (l != null) pairLifts.push(l);
    }
    noise.windows = wins.length;
    // حداقل ۳ پنجره‌ی تاریخی؛ در غیر این صورت «اطمینان قابل محاسبه نیست»
    if (wins.length >= 3 && pairLifts.length >= 2) {
      const sigma = stdDev(pairLifts);
      noise.sigma = sigma;
      const absL = Math.abs(primaryLift ?? 0);
      noise.level = absL > 2 * sigma ? 'high' : absL > sigma ? 'medium' : 'low';
    }
  }

  // ---------- وضعیت نهایی و Verdict (به ترتیب اولویت) ----------
  let verdict: EffectVerdict = 'none';
  let status: EffectStatus;
  if (daysToReady > 0) status = 'waiting';
  else if (!minVolumeOk || !coverageOk) status = 'insufficient';
  else if (concurrent.length > 0) status = 'concurrent';
  else {
    status = 'ok';
    // Verdict فقط اگر سطح اطمینان ≥ متوسط باشد (§۳.۳)
    if (noise.level === 'high' || noise.level === 'medium') {
      const pl = primaryLift ?? 0;
      const neutralBand = primaryMetric === 'position' ? 0.5 : 0.02;
      const absPl = Math.abs(pl);
      verdict = absPl < neutralBand ? 'neutral' : pl > 0 ? 'positive' : 'negative';
    }
  }

  return {
    status, n, skip, T, E, readyAt, daysToReady,
    before, after, control,
    pageDelta, controlDelta, adjustedLift, expectedAfter, incrementalClicks, adjPositionChange,
    primaryMetric, primaryLabel: pm.label, primaryLift,
    noise, verdict, concurrent, minVolumeOk, coverageOk, scope,
  };
}

// ---- helpers ----
function inRange(d: string, s: string, e: string): boolean {
  return d >= s && d < e;
}
function groupPagesOf(pages: Page[], g: Group): Page[] {
  if (g.kind === 'rule' && g.rule) {
    const r = g.rule;
    return pages.filter((p) => p.url.includes(r));
  }
  const ids = new Set(g.pageIds ?? []);
  return pages.filter((p) => ids.has(p.url));
}
function controlPagesOf(pages: Page[], url: string | undefined, label: string, groups: Group[]): Page[] {
  const g = groups.find((x) => x.name === label && x.kind !== 'smart');
  if (g) return groupPagesOf(pages, g).filter((p) => p.url !== url);
  return pages.filter((p) => p.url !== url);
}
function cPagesFor(
  control: EffectControl | null,
  pages: Page[],
  url: string | undefined,
  scope: 'page' | 'site' | 'group',
  annotations: Annotation[],
  groups: Group[],
  ws: string, we: string,
  treatedUrls?: Set<string>
): Page[] {
  if (!control) return [];
  if (scope === 'group') {
    // برای محاسبه نویز تاریخی: همان کنترل «بقیه سایت» در پنجره تاریخی
    const excl = treatedUrls ?? new Set<string>();
    return pages.filter((p) =>
      !excl.has(p.url) && !annotations.some((x) => x.scope === 'page' && x.pageUrl === p.url && inRange(x.date, ws, we)));
  }
  if (scope !== 'page') return [];
  if (control.kind === 'site-fallback') {
    return pages.filter((p) =>
      p.url !== url && !annotations.some((x) => x.scope === 'page' && x.pageUrl === p.url && inRange(x.date, ws, we)));
  }
  return controlPagesOf(pages, url, control.label, groups);
}
function relLiftPair(tOld: Agg, tNew: Agg, cOld: Agg | null, cNew: Agg | null): number | null {
  if (tOld.clicks <= 0) return null;
  const dt = (tNew.clicks - tOld.clicks) / tOld.clicks;
  if (!cOld || cOld.clicks <= 0 || !cNew) return dt;
  const dc = (cNew.clicks - cOld.clicks) / cOld.clicks;
  return (1 + dt) / (1 + dc) - 1;
}

// ---------- دوره بررسی خودکار (§۳.۴) ----------
// هر Annotation (به‌جز Google Update / is_minor / include_in_impact=false) دو Review دارد:
// +۷ روز (N=7، «سیگنال اولیه») و +۲۸ روز (N=28، «نتیجه‌ی نهایی»).
// Review وقتی اجرا می‌شود که داده‌ی کامل در دسترس باشد (معمولاً ۲ تا ۳ روز بعد از موعد).
export type ReviewSlot = { n: number; label: string; readyAt: string; ready: boolean };

export function reviewSlots(ann: Annotation, today: string): ReviewSlot[] {
  if (ann.isMinor || ann.includeInImpact === false || ann.category === 'google') return [];
  const E = dataEnd(today);
  return [
    { n: 7, label: 'سیگنال اولیه (۷روزه)', readyAt: addDays(ann.date, 7), ready: addDays(ann.date, 7) <= E },
    { n: 28, label: 'نتیجه‌ی نهایی (۲۸روزه)', readyAt: addDays(ann.date, 28), ready: addDays(ann.date, 28) <= E },
  ];
}
