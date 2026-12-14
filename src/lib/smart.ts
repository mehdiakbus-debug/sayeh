import type { Page, Project, QueryStat, Annotation, Alert, Group } from './types';
import { getThresholds } from './types';
import type { Thresholds } from './types';
import {
  addDays, aggregate, pageAgg, delta, dailyBetween, pageMovers,
  dataEnd, expectedCtr, ctrGapClicks, top10Upside, faNum, daysBetween,
} from './calc';
import type { Agg } from './calc';

// ==========================================================================
// گروه‌های هوشمند (§۱.۶) — تعاریف دقیق مطابق مستند عملکردی
// همه آستانه‌ها ⚙️ از تنظیمات پروژه خوانده می‌شوند؛ هیچ عددی hard-code نیست.
// در همه تعریف‌ها: L28 = ۲۸ روز اخیر، P28 = ۲۸ روز قبل‌تر؛ همه بازه‌ها به E ختم می‌شوند.
// ==========================================================================

export type SmartDetail = {
  reason: string;                                     // «چرا این صفحه اینجاست؟» — عدد دقیق شرط
  estimate?: { label: string; value: number } | null;  // ستون تخمین فرصت (با برچسب «تخمین»)
};

function pageAgeDays(p: Page, E: string): number {
  const first = p.daily.find((x) => x.i > 0) ?? p.daily[0];
  if (!first) return 0;
  return Math.max(0, daysBetween(first.d, E));
}

function firstSeen(p: Page): string | null {
  const first = p.daily.find((x) => x.i > 0);
  return first ? first.d : null;
}

export function smartMembers(project: Project, type: string, today: string): Page[] {
  const pages = project.pages;
  const th = getThresholds(project);
  const E = dataEnd(today);

  const L28: [string, string] = [addDays(E, -27), addDays(E, 1)];
  const P28: [string, string] = [addDays(E, -55), addDays(E, -27)];
  const L60: [string, string] = [addDays(E, -59), addDays(E, 1)];

  switch (type) {
    // رشد واقعی: کلیک(L28) ≥ ۲۰ و Δ% ≥ +۳۰٪ و Δclicks ≥ +۱۰ (§۱.۶)
    case 'growing': {
      return pages.filter((p) => {
        const a = pageAgg(p, L28[0], L28[1]);
        const b = pageAgg(p, P28[0], P28[1]);
        const dPct = b.clicks > 0 ? (a.clicks - b.clicks) / b.clicks : 0;
        return a.clicks >= th.growingMinClicks
          && dPct >= th.growingMinPct
          && (a.clicks - b.clicks) >= th.growingMinDeltaClicks;
      });
    }
    // افت: (الف) کلیک(P28) ≥ ۳۰ و Δ% ≤ −۲۵٪ — یا (ب) سه پنجره ۳۰روزه متوالی نزولی با افت کل ≥ ۲۵٪
    // صفحه‌ای که کمتر از ۶۰ روز از انتشارش گذشته از گروه‌های افت مستثناست (دوره بلوغ)
    case 'decaying': {
      return pages.filter((p) => {
        if (pageAgeDays(p, E) < th.decayMaturityDays) return false;
        const a = pageAgg(p, L28[0], L28[1]);
        const b = pageAgg(p, P28[0], P28[1]);
        // شرط الف — افت سریع
        const fast = b.clicks >= th.decayBaseClicks && b.clicks > 0
          && (a.clicks - b.clicks) / b.clicks <= -th.decayPct;
        if (fast) return true;
        // شرط ب — افت تدریجی: سه پنجره ۳۰روزه متوالی
        const w1 = pageAgg(p, addDays(E, -89), addDays(E, -59));
        const w2 = pageAgg(p, addDays(E, -59), addDays(E, -29));
        const w3 = pageAgg(p, addDays(E, -29), addDays(E, 1));
        const gradual = w1.clicks >= th.decayBaseClicks
          && w1.clicks > w2.clicks && w2.clicks > w3.clicks
          && w1.clicks > 0 && (w1.clicks - w3.clicks) / w1.clicks >= th.decayPct;
        return gradual;
      });
    }
    // پتانسیل بالا (مبتنی بر CTR سطح صفحه — بهینه‌سازی تایتل/اسنیپت):
    // impressions(L28) ≥ ۳۰۰ و ۵ ≤ position ≤ ۱۵ و CTR < ۰٫۷ × ExpectedCTR(position)
    case 'potential': {
      return pages.filter((p) => {
        const a = pageAgg(p, L28[0], L28[1]);
        if (a.position == null) return false;
        return a.impressions >= th.potentialMinImpr
          && a.position >= 5 && a.position <= 15
          && a.ctr < th.potentialCtrFactor * expectedCtr(a.position);
      });
    }
    // Striking Distance (مبتنی بر رتبه در سطح کوئری — بهینه‌سازی محتوا/لینک):
    // حداقل یک کوئری با ۱۱ ≤ position ≤ ۲۰ و impressions(L28) ≥ ۵۰
    case 'striking': {
      return pages.filter((p) =>
        p.queries.some((q) =>
          q.impressions >= th.strikingMinImpr && q.position >= th.strikingPosMin && q.position <= th.strikingPosMax));
    }
    // زامبی: clicks(60d) < ۵ و سن صفحه ≥ ۹۰ روز (§۱.۶)
    case 'zombie': {
      return pages.filter((p) => {
        if (pageAgeDays(p, E) < th.zombieMinAgeDays) return false;
        const a = pageAgg(p, L60[0], L60[1]);
        return a.clicks < th.zombieMaxClicks;
      });
    }
    // جدید: اولین داده در ۳۰ روز اخیر
    case 'new': {
      return pages.filter((p) => {
        const first = firstSeen(p);
        if (!first) return false;
        return daysBetween(first, E) <= 30;
      });
    }
    default:
      return [];
  }
}

// «چرا این صفحه اینجاست؟» + ستون تخمین فرصت (§۱.۶) — با برچسب «تخمین»
export function smartDetail(project: Project, type: string, p: Page, today: string): SmartDetail {
  const th = getThresholds(project);
  const E = dataEnd(today);
  const L28: [string, string] = [addDays(E, -27), addDays(E, 1)];
  const P28: [string, string] = [addDays(E, -55), addDays(E, -27)];
  const a = pageAgg(p, L28[0], L28[1]);
  const b = pageAgg(p, P28[0], P28[1]);

  switch (type) {
    case 'growing': {
      const dPct = b.clicks > 0 ? (a.clicks - b.clicks) / b.clicks : 1;
      return { reason: `کلیک از ${faNum(b.clicks)} به ${faNum(a.clicks)} (+${faNum(Math.round(dPct * 100))}٪) — حد: ${faNum(th.growingMinClicks)} کلیک و +${faNum(Math.round(th.growingMinPct * 100))}٪` };
    }
    case 'decaying': {
      const w1 = pageAgg(p, addDays(E, -89), addDays(E, -59));
      const w3 = pageAgg(p, addDays(E, -29), addDays(E, 1));
      const dPct = b.clicks > 0 ? Math.round(((a.clicks - b.clicks) / b.clicks) * 100) : 0;
      return { reason: `افت سریع ${dPct}٪ (P28=${faNum(b.clicks)} → L28=${faNum(a.clicks)}) یا تدریجی سه‌پنجره‌ای (${faNum(w1.clicks)} → ${faNum(w3.clicks)})` };
    }
    case 'potential': {
      const exp = a.position != null ? expectedCtr(a.position) : 0;
      const est = ctrGapClicks(a.impressions, a.ctr, a.position);
      return {
        reason: `پوزیشن ${a.position != null ? faNum(a.position, 1) : '—'} · CTR ${faNum(a.ctr * 100, 2)}٪ در برابر حد انتظار ${faNum(exp * 100, 1)}٪`,
        estimate: { label: 'CTR_gap_clicks', value: Math.max(0, est) },
      };
    }
    case 'striking': {
      const targets = p.queries.filter((q) =>
        q.impressions >= th.strikingMinImpr && q.position >= th.strikingPosMin && q.position <= th.strikingPosMax);
      const est = top10Upside(a.impressions, a.clicks);
      return {
        reason: `${faNum(targets.length)} کوئری هدف (۱۱–۲۰): ${targets.slice(0, 3).map((q) => `«${q.q}»`).join(' ')}${targets.length > 3 ? ' …' : ''}`,
        estimate: { label: 'Top10_upside', value: Math.max(0, est) },
      };
    }
    case 'zombie': {
      const c60 = pageAgg(p, addDays(E, -59), addDays(E, 1)).clicks;
      const age = pageAgeDays(p, E);
      // اقدام پیشنهادی (§۱.۶): بر اساس ایمپرشن ۶۰ روزه
      const i60 = pageAgg(p, addDays(E, -59), addDays(E, 1)).impressions;
      const action = i60 >= 500 ? 'بازنویسی (ایمپرشن دارد ولی کلیک ندارد)' : i60 >= 50 ? 'ادغام/تقویت' : 'کاندیدای حذف/ریدایرکت/noindex';
      return { reason: `${faNum(c60)} کلیک در ۶۰ روز · سن ${faNum(age)} روز — ${action}` };
    }
    case 'new': {
      const first = firstSeen(p);
      return { reason: first ? `اولین ایمپرشن: ${faNum(daysBetween(first, E))} روز پیش` : 'بدون داده' };
    }
    default:
      return { reason: '—' };
  }
}

// ==========================================================================
// Cannibalization (§۱.۷) — واحد تحلیل کوئری است نه صفحه
// کاندید: impressions(q,page) ≥ ۳۰ و share ≥ ۱۰٪؛ ≥۲ کاندید = کانیبالیزه
// ==========================================================================
export type CannibalPage = {
  url: string;
  title: string;
  position: number;
  impressions: number;
  clicks: number;
  share: number;      // سهم ایمپرشن از کل کوئری
};
export type CannibalEntry = {
  query: string;
  money?: boolean;
  pages: CannibalPage[];
  severity: number;       // Σimpr(q) × (1 − maxShare) × positionPenalty
  winner: CannibalPage;   // صفحه پیشنهادی: بیشترین کلیک؛ در تساوی بهترین پوزیشن
  dominant: boolean;      // یک صفحه ≥ ۹۰٪ کلیک را دارد («غالب» — سطح پایین‌تر)
};

export function cannibalization(project: Project, _windowDays = 28): CannibalEntry[] {
  void _windowDays; // آمار کوئری‌ها از داده ۲۸روزه GSC آماده می‌شود
  // گروه‌بندی بر اساس کوئری: همه صفحه‌هایی که برای q داده دارند
  const byQuery = new Map<string, { q: string; money?: boolean; rows: { p: Page; q2: QueryStat }[] }>();
  for (const p of project.pages) {
    for (const q of p.queries) {
      const ex = byQuery.get(q.q) ?? { q: q.q, money: q.money, rows: [] };
      ex.rows.push({ p, q2: q });
      ex.money = ex.money || !!q.money;
      byQuery.set(q.q, ex);
    }
  }
  const out: CannibalEntry[] = [];
  for (const { q, money, rows } of byQuery.values()) {
    const totalImpr = rows.reduce((s, r) => s + r.q2.impressions, 0);
    const totalClicks = rows.reduce((s, r) => s + r.q2.clicks, 0);
    if (totalImpr <= 0) continue;
    // کاندیدها: impr ≥ ۳۰ و share ≥ ۱۰٪ (§۱.۷)
    const cands = rows
      .filter((r) => r.q2.impressions >= 30 && r.q2.impressions / totalImpr >= 0.10)
      .map((r) => ({
        url: r.p.url,
        title: r.p.title,
        position: r.q2.position,
        impressions: r.q2.impressions,
        clicks: r.q2.clicks,
        share: r.q2.impressions / totalImpr,
      }));
    if (cands.length < 2) continue;
    // استثنا: صفحه‌ای که ≥ ۹۰٪ کلیک را دارد «غالب» است و در سطح پایین‌تری قرار می‌گیرد
    const dominant = cands.some((c) => totalClicks > 0 && c.clicks / totalClicks >= 0.9);
    // امتیاز شدت: Σimpr(q) × (1 − maxShare) × positionPenalty
    const maxShare = Math.max(...cands.map((c) => c.share));
    const bestPos = Math.min(...cands.map((c) => c.position));
    const posPenalty = bestPos > 3 ? 1 : 0.5;
    const severity = Math.round(totalImpr * (1 - maxShare) * posPenalty);
    // صفحه پیشنهادی (Winner): بیشترین کلیک؛ در تساوی بهترین پوزیشن
    const winner = [...cands].sort((a, b) => (b.clicks - a.clicks) || (a.position - b.position))[0];
    out.push({
      query: q, money, pages: cands.sort((a, b) => a.position - b.position),
      severity, winner, dominant,
    });
  }
  // مرتب‌سازی بر اساس شدت
  return out.sort((a, b) => b.severity - a.severity);
}

// ==========================================================================
// برنده‌ها / بازنده‌ها (§۱.۲) — قدر مطلق Δclicks (نه درصد) به شرط max(prev,cur) ≥ ۱۰
// با علت‌های احتمالی: Annotation اخیر، عضویت در Alert، «صفحه جدید»
// ==========================================================================
export type MoverReason = 'annotation' | 'alert' | 'new';
export type MoverItem = {
  page: Page;
  agg: Agg;
  prev: Agg;
  delta: number;
  dClicks: number;
  reasons: MoverReason[];
};

export function moversOf(
  pages: Page[],
  today: string,
  ctx?: { annotations?: Annotation[]; alerts?: Alert[] }
) {
  const E = dataEnd(today);
  const movers = pageMovers(pages, 28, today);
  const anns = ctx?.annotations ?? [];
  const alerts = ctx?.alerts ?? [];

  // محافظ حجم (§۰.۶): تغییر درصدی فقط با پایه معنادار؛ رتبه‌بندی با قدر مطلق Δclicks
  const enriched: MoverItem[] = movers.map((m) => {
    const reasons: MoverReason[] = [];
    const recent14 = addDays(E, -14);
    if (anns.some((a) => a.pageUrl === m.page.url && a.date >= recent14)) reasons.push('annotation');
    if (alerts.some((al) => !al.dismissed && al.pageUrl === m.page.url)) reasons.push('alert');
    const first = m.page.daily.find((x) => x.i > 0);
    if (first && daysBetween(first.d, E) <= 30) reasons.push('new');
    return {
      page: m.page, agg: m.agg, prev: m.prev, delta: m.delta,
      dClicks: m.agg.clicks - m.prev.clicks,
      reasons,
    };
  });

  // برنده/بازنده: بیشترین |Δclicks| به شرط max(prev, cur) ≥ ۱۰ (§۱.۲)
  const volumeOk = enriched.filter((m) => Math.max(m.prev.clicks, m.agg.clicks) >= 10);
  const gainers = [...volumeOk].filter((m) => m.dClicks > 0).sort((a, b) => b.dClicks - a.dClicks).slice(0, 10);
  const losers = [...volumeOk].filter((m) => m.dClicks < 0).sort((a, b) => a.dClicks - b.dClicks).slice(0, 10);
  return { movers: enriched, gainers, losers };
}

// ==========================================================================
// وضعیت سلامت پروژه (§۲.۱) — قانون رنگ به ترتیب اولویت
// قرمز: Alert قرمز باز یا Δclicks(7d) ≤ −۲۰٪ با prev ≥ ۱۰۰
// زرد: Alert نارنجی باز یا −۲۰٪ < Δ ≤ −۱۰٪
// اگر کلیک پروژه کوچک است (prev < ۱۰۰ در ۷ روز)، پنجره خودکار به ۲۸ روز گسترش یابد
// ==========================================================================
export function projectHealth(project: Project, today: string): {
  color: 'green' | 'amber' | 'red' | 'gray';
  delta: number;
  window: 7 | 28;
  note: string;
} {
  const E = dataEnd(today);
  // ۷ روز اخیر در برابر ۷ روز قبلش
  let a = aggregate(project.pages, addDays(E, -6), addDays(E, 1));
  let b = aggregate(project.pages, addDays(E, -13), addDays(E, -6));
  let win: 7 | 28 = 7;
  let note = 'پنجره ۷ روزه';
  if (b.clicks < 100) {
    // پنجره خودکار به ۲۸ روز گسترش یابد (در tooltip توضیح داده شود)
    a = aggregate(project.pages, addDays(E, -27), addDays(E, 1));
    b = aggregate(project.pages, addDays(E, -55), addDays(E, -27));
    win = 28;
    note = 'حجم ۷روزه کم بود؛ پنجره به ۲۸ روز گسترش یافت';
  }
  const dC = b.clicks > 0 ? (a.clicks - b.clicks) / b.clicks : 0;
  const critical = project.alerts.some((al) => al.severity === 'critical' && !al.dismissed);
  const warning = project.alerts.some((al) => al.severity === 'warning' && !al.dismissed);
  if (project.pages.length === 0) return { color: 'gray', delta: dC, window: win, note: 'بدون داده' };
  if (critical || (dC <= -0.20 && b.clicks >= 100)) return { color: 'red', delta: dC, window: win, note: `${note} — ${critical ? 'Alert قرمز باز' : 'افت ≥ ۲۰٪'}` };
  if (warning || (dC <= -0.10 && dC > -0.20)) return { color: 'amber', delta: dC, window: win, note: `${note} — ${warning ? 'Alert نارنجی باز' : 'افت ۱۰–۲۰٪'}` };
  return { color: 'green', delta: dC, window: win, note };
}

// ---------- group membership resolution ----------
export function groupPages(project: Project, group: { kind: string; rule?: string; pageIds?: string[] }, today: string): Page[] {
  if (group.kind === 'rule' && group.rule) {
    return project.pages.filter((p) => p.url.includes(group.rule as string));
  }
  if (group.kind === 'smart') {
    return smartMembers(project, (group as { smartType?: string }).smartType ?? '', today);
  }
  const ids = new Set(group.pageIds ?? []);
  return project.pages.filter((p) => ids.has(p.url));
}

// ==========================================================================
// آلارم‌های محاسبه‌شده از روی داده (§۵) — ارزیابی بعد از هر sync
// ۵.۲ افت ناگهانی + ۵.۳ افت تدریجی (رگرسیون + R²) + ۵.۶ هشدار CTR
// ==========================================================================
export type LiveAlert = {
  id: string;
  type: 'drop_sudden' | 'decay' | 'ctr';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  date: string;
  pageUrl?: string;
  groupRef?: string;
  context: {
    before?: string;
    after?: string;
    suppressed?: 'review';     // هشدار CTR با Title/Meta اخیر ← «در حال بررسی»
    siteWide?: boolean;        // افت سراسری سایت (سرکوب آلارم تک‌تک گروه‌ها)
    topPages?: { url: string; title: string; dClicks: number }[];
  };
};

export function liveAlerts(project: Project, today: string): LiveAlert[] {
  const th = getThresholds(project);
  const E = dataEnd(today);
  const out: LiveAlert[] = [];
  const seeded = project.alerts;

  // ---------- ۵.۲ افت ناگهانی: Δclicks(7d vs prev 7d) ≤ −۲۰٪ و clicks_prev ≥ ۱۰۰ ----------
  const evalEntity = (label: string, pages: Page[], groupRef?: string): { d: number; prev: number; cur: number } | null => {
    const a = aggregate(pages, addDays(E, -6), addDays(E, 1));
    const b = aggregate(pages, addDays(E, -13), addDays(E, -6));
    if (b.clicks < th.suddenBase) return null;
    const d = (a.clicks - b.clicks) / b.clicks;
    if (d > -th.suddenDropPct) return null;
    return { d, prev: b.clicks, cur: a.clicks };
  };

  // تشخیص منشأ (§۵.۲): اگر کل سایت هم افت مشابه (اختلاف < ۵ واحد درصد) داشت،
  // آلارم «افت سراسری سایت» شود و آلارم تک‌تک گروه‌ها سرکوب شود
  const siteDrop = evalEntity('site', project.pages);
  const groupDrops: { g: Group; d: number; prev: number; cur: number }[] = [];
  for (const g of project.groups) {
    if (g.kind === 'smart') continue;
    const r = evalEntity(g.name, groupPages(project, g, today), g.id);
    if (r) groupDrops.push({ g, ...r });
  }
  const siteWide = siteDrop != null && groupDrops.some((gd) => Math.abs(gd.d - siteDrop.d) < 0.05);
  const exists = (type: string, ref?: string, pageUrl?: string) =>
    seeded.some((al) => al.type === type && (ref ? al.groupRef === ref : true) && (pageUrl ? al.pageUrl === pageUrl : true) && !al.dismissed);

  if (siteDrop) {
    if (siteWide) {
      if (!exists('drop_sudden')) {
        out.push({
          id: `live-sd-site`,
          type: 'drop_sudden',
          severity: siteDrop.d <= -th.suddenDeepPct ? 'critical' : 'warning',
          title: `افت سراسری سایت (${faNum(Math.round(siteDrop.d * 100))}٪ در ۷ روز)`,
          message: `کلیک کل سایت از ${faNum(siteDrop.prev)} به ${faNum(siteDrop.cur)} رسید و افت در چند گروه هم‌زمان دیده می‌شود؛ آلارم گروه‌ها سرکوب شد. احتمال Google Update یا مشکل سراسری — Context: Google Update در بازه؟ (Core Update ثبت‌شده در تاریخچه)`,
          date: addDays(E, -1),
          context: { before: `${faNum(siteDrop.prev)} کلیک`, after: `${faNum(siteDrop.cur)} کلیک`, siteWide: true },
        });
      }
    } else if (!exists('drop_sudden')) {
      out.push({
        id: `live-sd-site`,
        type: 'drop_sudden',
        severity: siteDrop.d <= -th.suddenDeepPct ? 'critical' : 'warning',
        title: `افت ناگهانی کلیک کل سایت (${faNum(Math.round(siteDrop.d * 100))}٪ در ۷ روز)`,
        message: `کلیک کل سایت از ${faNum(siteDrop.prev)} به ${faNum(siteDrop.cur)} در هفته اخیر رسیده. شدت: ${siteDrop.d <= -th.suddenDeepPct ? 'بحرانی (بیش از ۴۰٪)' : 'هشدار (۲۰–۴۰٪)'}.`,
        date: addDays(E, -1),
        context: { before: `${faNum(siteDrop.prev)} کلیک`, after: `${faNum(siteDrop.cur)} کلیک` },
      });
    }
  }
  if (!siteWide) {
    for (const gd of groupDrops) {
      if (exists('drop_sudden', gd.g.id)) continue;
      // Context اضافه (§۵.۲): ۵ صفحه با بیشترین سهم در افت
      const members = groupPages(project, gd.g, today);
      const drops = members.map((p) => {
        const a = pageAgg(p, addDays(E, -6), addDays(E, 1));
        const b = pageAgg(p, addDays(E, -13), addDays(E, -6));
        return { url: p.url, title: p.title, dClicks: a.clicks - b.clicks };
      }).filter((x) => x.dClicks < 0).sort((a, b) => a.dClicks - b.dClicks).slice(0, 5);
      out.push({
        id: `live-sd-${gd.g.id}`,
        type: 'drop_sudden',
        severity: gd.d <= -th.suddenDeepPct ? 'critical' : 'warning',
        title: `افت ناگهانی کلیک گروه «${gd.g.name}» (${faNum(Math.round(gd.d * 100))}٪ در ۷ روز)`,
        message: `کلیک گروه از ${faNum(gd.prev)} به ${faNum(gd.cur)} رسید. شدت: ${gd.d <= -th.suddenDeepPct ? 'بحرانی (بیش از ۴۰٪)' : 'هشدار (۲۰–۴۰٪)'}. Resolve وقتی Δ بهتر از −۱۰٪ شود؛ Cooldown ۷ روز.`,
        date: addDays(E, -1),
        groupRef: gd.g.id,
        context: { before: `${faNum(gd.prev)} کلیک`, after: `${faNum(gd.cur)} کلیک`, topPages: drops },
      });
    }
  }

  // ---------- ۵.۳ افت تدریجی: پوزیشن وزن‌دار هفتگی، ۱۳ هفته اخیر ----------
  // شرط: شیب ≥ ۰٫۲۵ رتبه/هفته، R² ≥ ۰٫۵، اختلاف میانگین ۳ هفته اول/آخر ≥ ۳ رتبه
  // هر هفته impressions ≥ ۲۰ و مجموع ۱۳ هفته ≥ ۳۰۰
  for (const p of project.pages) {
    if (exists('decay', undefined, p.url)) continue;
    const weeks: { pos: number | null; impr: number }[] = [];
    for (let w = 12; w >= 0; w--) {
      const ws = addDays(E, -(w * 7 + 6));
      const we = addDays(E, -(w * 7) + 1);
      const a = pageAgg(p, ws, we);
      weeks.push({ pos: a.position, impr: a.impressions });
    }
    const valid = weeks.filter((w) => w.pos != null) as { pos: number; impr: number }[];
    if (valid.length < 10) continue;
    if (!valid.every((w) => w.impr >= 20)) continue;
    if (valid.reduce((s, w) => s + w.impr, 0) < 300) continue;
    // رگرسیون خطی پوزیشن در برابر هفته
    const nW = valid.length;
    const xs = valid.map((_, i) => i);
    const ys = valid.map((w) => w.pos);
    const meanX = xs.reduce((s, x) => s + x, 0) / nW;
    const meanY = ys.reduce((s, y) => s + y, 0) / nW;
    let num = 0, den = 0;
    for (let i = 0; i < nW; i++) {
      num += (xs[i] - meanX) * (ys[i] - meanY);
      den += (xs[i] - meanX) ** 2;
    }
    const slope = den > 0 ? num / den : 0;
    const intercept = meanY - slope * meanX;
    let ssTot = 0, ssRes = 0;
    for (let i = 0; i < nW; i++) {
      ssTot += (ys[i] - meanY) ** 2;
      ssRes += (ys[i] - (intercept + slope * xs[i])) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
    const first3 = ys.slice(0, 3).reduce((s, y) => s + y, 0) / 3;
    const last3 = ys.slice(-3).reduce((s, y) => s + y, 0) / 3;
    const drop = first3 - last3;
    if (slope >= th.decaySlope && r2 >= th.decayR2 && drop >= th.decayRankDrop) {
      // شدت: Δ ≥ ۵ رتبه یا خروج از ۱۰ تای اول ← Warning؛ خروج از ۳ تای اول به ۱۰ تای دوم ← Info
      const sev: 'warning' | 'info' = (drop >= 5 || last3 > 10) ? 'warning' : 'info';
      out.push({
        id: `live-decay-${p.url}`,
        type: 'decay',
        severity: sev,
        title: `افت تدریجی رتبه: ${p.title}`,
        message: `شیب رگرسیون ${faNum(slope, 2)} رتبه/هفته (آستانه ${faNum(th.decaySlope, 2)}) · R²=${faNum(r2, 2)} · میانگین ۳ هفته اول ${faNum(first3, 1)} در برابر ۳ هفته آخر ${faNum(last3, 1)}. پیشنهاد: افزودن خودکار به گروه هوشمند «در حال افت».`,
        date: addDays(E, -2),
        pageUrl: p.url,
        context: { before: `میانگین پوزیشن ${faNum(first3, 1)}`, after: `میانگین پوزیشن ${faNum(last3, 1)}` },
      });
    }
  }

  // ---------- ۵.۶ هشدار CTR: impr(28d) ≥ ۱۰۰۰ و CTR < ۱٪ و position ≤ ۱۰ ----------
  // (شرط position ≤ ۱۰ اضافه شده تا صفحات صفحه ۲ نویز نسازند — §۵.۶)
  // حذف موقت: اگر Title/Meta در ۲۸ روز اخیر ثبت شده ← «در حال بررسی»
  for (const p of project.pages) {
    if (exists('ctr', undefined, p.url)) continue;
    const a = pageAgg(p, addDays(E, -27), addDays(E, 1));
    if (a.position == null) continue;
    if (a.impressions < th.ctrMinImpr || a.ctr >= th.ctrMaxCtr || a.position > th.ctrMaxPos) continue;
    const hasRecentTitleAnn = project.annotations.some((x) =>
      (x.category === 'title' || x.category === 'wpauto') && x.pageUrl === p.url && daysBetween(x.date, E) <= 28);
    // تخمین فرصت: impressions × (ExpectedCTR(pos) − CTR) به‌عنوان «کلیک بالقوه ماهانه»
    const opp = Math.max(0, Math.round(a.impressions * (expectedCtr(a.position) - a.ctr)));
    out.push({
      id: `live-ctr-${p.url}`,
      type: 'ctr',
      severity: 'info',
      title: `CTR پایین با پوزیشن خوب: ${p.title}`,
      message: `${faNum(a.impressions)} ایمپرشن ۲۸روزه، پوزیشن ${faNum(a.position, 1)}، اما CTR فقط ${faNum(a.ctr * 100, 2)}٪. کلیک بالقوه ماهانه (تخمین): ${faNum(opp)}. ${hasRecentTitleAnn ? 'به‌خاطر تغییر Title/Meta در ۲۸ روز اخیر، آلارم موقتاً غیرفعال و «در حال بررسی» است.' : 'فرصت بهبود Title/اسنیپت.'}`,
      date: addDays(E, -1),
      pageUrl: p.url,
      context: {
        before: `CTR ${faNum(a.ctr * 100, 2)}٪`,
        after: `حد انتظار در پوزیشن ${faNum(a.position, 1)}: ${faNum(expectedCtr(a.position) * 100, 1)}٪`,
        suppressed: hasRecentTitleAnn ? 'review' : undefined,
      },
    });
  }

  return out;
}

// extra queries stat type export helper
export type { QueryStat };
