import type { Page, Project, QueryStat } from './types';
import { addDays, aggregate, pageAgg, delta, dailyBetween, pageMovers } from './calc';

// ---------- Smart groups detection ----------

export function smartMembers(project: Project, type: string, today: string): Page[] {
  const pages = project.pages;
  switch (type) {
    case 'growing': {
      const cur = [addDays(today, -27), addDays(today, 1)];
      const prev = [addDays(today, -55), addDays(today, -27)];
      const last7 = [addDays(today, -6), addDays(today, 1)];
      return pages.filter((p) => {
        const a = pageAgg(p, cur[0], cur[1]);
        const b = pageAgg(p, prev[0], prev[1]);
        const l7 = pageAgg(p, last7[0], last7[1]);
        // رشد واقعی: پایه قبل از صفر + ۱۵٪ رشد؛ یا صفحه نوظهور با ترافیک قابل‌توجه
        const grew = b.clicks > 0 ? a.clicks >= b.clicks * 1.15 : a.clicks >= 140;
        // هنوز داغ است (افت بعد از کمپین را حذف می‌کند)
        const stillHot = l7.clicks >= (a.clicks / 4) * 0.6;
        return grew && stillHot;
      });
    }
    case 'decaying': {
      // position worsened vs 3 months ago AND clicks declining (Content Decay)
      const cur = [addDays(today, -27), addDays(today, 1)];
      const old = [addDays(today, -117), addDays(today, -89)];
      return pages.filter((p) => {
        const a = pageAgg(p, cur[0], cur[1]);
        const o = pageAgg(p, old[0], old[1]);
        if (a.position == null || o.position == null) return false;
        if (a.position > 18) return false; // fallen off the map → zombie lens, not decay
        const posWorse = a.position - o.position >= 1.4;
        const clicksDown = a.clicks < o.clicks * 0.92;
        return posWorse && clicksDown && o.clicks >= 40;
      });
    }
    case 'potential': {
      const win = [addDays(today, -27), addDays(today, 1)];
      return pages.filter((p) => {
        const a = pageAgg(p, win[0], win[1]);
        return a.impressions >= 12000 && a.ctr <= 0.012 && a.position != null && a.position >= 5 && a.position <= 15;
      });
    }
    case 'striking': {
      const win = [addDays(today, -27), addDays(today, 1)];
      return pages.filter((p) => {
        const a = pageAgg(p, win[0], win[1]);
        // Striking Distance واقعی: رتبه ۵ تا ۱۵ + تقاضای معنادار؛ صفحاتی که با یک فشار کوچک به صفحه اول می‌رسند
        // (بدون شرط کلیک ۵۰۰+ که دقیقاً صفحات کم‌ترافیکِ با بیشترین پتانسیل را حذف می‌کند)
        return a.impressions >= 600 && a.position != null && a.position >= 5 && a.position <= 15;
      }).sort((x, y) => {
        const ax = pageAgg(x, win[0], win[1]);
        const ay = pageAgg(y, win[0], win[1]);
        return ay.impressions - ax.impressions;
      });
    }
    case 'zombie': {
      const win = [addDays(today, -59), addDays(today, 1)];
      return pages.filter((p) => {
        const a = pageAgg(p, win[0], win[1]);
        return a.clicks < 5;
      });
    }
    case 'new': {
      return pages.filter((p) => {
        const first = p.daily.find((x) => x.i > 0);
        if (!first) return false;
        const ageMs = new Date(today + 'T00:00:00Z').getTime() - new Date(first.d + 'T00:00:00Z').getTime();
        return ageMs <= 30 * 86400000;
      });
    }
    default:
      return [];
  }
}

// ---------- Cannibalization ----------
export type CannibalEntry = {
  query: string;
  money?: boolean;
  pages: { url: string; title: string; position: number; impressions: number; clicks: number }[];
};

export function cannibalization(project: Project, minImpr = 120): CannibalEntry[] {
  const map = new Map<string, CannibalEntry>();
  for (const p of project.pages) {
    for (const q of p.queries) {
      if (q.impressions < minImpr) continue;
      const ex = map.get(q.q) ?? { query: q.q, money: q.money, pages: [] };
      ex.pages.push({ url: p.url, title: p.title, position: q.position, impressions: q.impressions, clicks: q.clicks });
      ex.money = ex.money || !!q.money;
      map.set(q.q, ex);
    }
  }
  return [...map.values()].filter((e) => e.pages.length >= 2)
    .map((e) => ({ ...e, pages: e.pages.sort((a, b) => a.position - b.position) }))
    .sort((a, b) => b.pages.length - a.pages.length || b.query.localeCompare(a.query));
}

// ---------- project health ----------
export function projectHealth(project: Project, today: string): { color: 'green' | 'amber' | 'red'; delta: number } {
  const cur = [addDays(today, -27), addDays(today, 1)];
  const prev = [addDays(today, -55), addDays(today, -27)];
  const a = aggregate(project.pages, cur[0], cur[1]);
  const b = aggregate(project.pages, prev[0], prev[1]);
  const deltaC = delta(a.clicks, b.clicks);
  const critical = project.alerts.some((al) => al.severity === 'critical' && !al.dismissed);
  if (critical || deltaC < -0.08) return { color: 'red', delta: deltaC };
  if (deltaC > 0.05) return { color: 'green', delta: deltaC };
  return { color: 'amber', delta: deltaC };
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

export function moversOf(pages: Page[], today: string, period = 28) {
  void period;
  const movers = pageMovers(pages, 28, today);
  // پایه‌ی حداقلی برای درصد معنادار (جلوگیری از تورم +۱۰۰٪ صفحات بدون کلیک قبلی)
  const MIN_BASE = 15;
  const gainers = [...movers]
    .filter((m) => m.prev.clicks >= MIN_BASE && m.delta > 0.1)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 5);
  const losers = [...movers]
    .filter((m) => m.prev.clicks >= MIN_BASE && m.delta < -0.1)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 5);
  return { movers, gainers, losers };
}

// extra queries stat type export helper
export type { QueryStat };
