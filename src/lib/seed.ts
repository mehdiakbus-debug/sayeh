import type {
  Alert, Annotation, AppState, Daily, Group, Page, PageKind, Project, QueryStat, Task, VerifyReport, WpMeta,
} from './types';
import { mulberry32, addDays, todayISO, aggregate, pageAgg, delta, windowPair, faSignedPct, faNum } from './calc';

// ------------------------------------------------------------------
// Demo data generator — deterministic, relative to today
// ------------------------------------------------------------------

type WPt = { d: number; c: number; p: number; ctr?: number };
type QSpec =
  | { kind: 'auto'; q: string; w?: number; pos?: number; money?: boolean }
  | { kind: 'x'; q: string; clicks: number; impressions: number; position: number; money?: boolean };

type PageSpec = {
  url: string;
  title: string;
  kind: PageKind;
  wps: WPt[];
  qs?: QSpec[];
  ctr?: number;
  wp?: { postId: number; cats: string[]; lastMod: number; status?: 'publish' | 'draft' | 'deleted'; noindex?: boolean };
};

const DEFAULT_CTR = 0.024;

function wdFactor(d: string): number {
  const day = new Date(d + 'T00:00:00Z').getUTCDay(); // 0 Sun .. 6 Sat
  if (day === 5) return 0.9;
  if (day === 4) return 0.96;
  if (day === 6) return 1.06;
  return 1;
}

function buildSeries(rand: () => number, wps: WPt[], baseCtr: number, today: string): Daily[] {
  const sorted = [...wps].sort((a, b) => b.d - a.d); // d desc
  const out: Daily[] = [];
  const interp = (a: WPt, b: WPt, t: number) => ({
    c: a.c + (b.c - a.c) * t,
    p: a.p + (b.p - a.p) * t,
    ctr: (a.ctr ?? baseCtr) + ((b.ctr ?? baseCtr) - (a.ctr ?? baseCtr)) * t,
  });
  for (let daysAgo = 179; daysAgo >= 0; daysAgo--) {
    const d = addDays(today, -daysAgo);
    if (daysAgo > sorted[0].d) { out.push({ d, c: 0, i: 0, p: null }); continue; }
    let val: { c: number; p: number; ctr: number };
    if (daysAgo === sorted[0].d) val = { c: sorted[0].c, p: sorted[0].p, ctr: sorted[0].ctr ?? baseCtr };
    else {
      let seg = null as null | { a: WPt; b: WPt; t: number };
      for (let k = 0; k < sorted.length - 1; k++) {
        if (sorted[k].d >= daysAgo && daysAgo >= sorted[k + 1].d) {
          const span = sorted[k].d - sorted[k + 1].d;
          seg = { a: sorted[k], b: sorted[k + 1], t: span === 0 ? 0 : (sorted[k].d - daysAgo) / span };
          break;
        }
      }
      if (!seg) val = { c: sorted[sorted.length - 1].c, p: sorted[sorted.length - 1].p, ctr: sorted[sorted.length - 1].ctr ?? baseCtr };
      else val = interp(seg.a, seg.b, seg.t);
    }
    const wd = wdFactor(d);
    const n1 = Math.exp((rand() - 0.5) * 0.26);
    const n2 = Math.exp((rand() - 0.5) * 0.34);
    let i = Math.max(0, Math.round((val.c / val.ctr) * wd * n1));
    let cc = Math.max(0, Math.round(val.c * wd * n2));
    if (cc > i) i = Math.max(i, Math.round(cc / val.ctr));
    cc = Math.min(cc, i);
    const pos = i === 0 ? null : Math.round((val.p + (rand() - 0.5) * 0.9) * 10) / 10;
    out.push({ d, c: cc, i, p: pos });
  }
  return out;
}

function buildQueries(rand: () => number, spec: PageSpec, page: Page, today: string): QueryStat[] {
  const { cur } = windowPair(28, today);
  const agg = pageAgg(page, cur[0], cur[1]);
  const auto = (spec.qs ?? []).filter((q): q is Extract<QSpec, { kind: 'auto' }> => q.kind === 'auto');
  const explicit = (spec.qs ?? []).filter((q): q is Extract<QSpec, { kind: 'x' }> => q.kind === 'x');
  const wSum = auto.reduce((s, q) => s + (q.w ?? 1), 0) || 1;
  const posAvg = agg.position ?? 8;
  const gen: QueryStat[] = auto.map((q) => {
    const clicks = Math.max(1, Math.round((agg.clicks * (q.w ?? 1)) / wSum * (0.75 + rand() * 0.4)));
    const qctr = (spec.ctr ?? DEFAULT_CTR) * (0.55 + rand() * 0.7);
    const impressions = Math.max(clicks * 2, Math.round(clicks / qctr));
    const position = Math.max(1, Math.round((posAvg + (q.pos ?? 0) + (rand() - 0.5) * 1.6) * 10) / 10);
    return { q: q.q, clicks, impressions, position, money: q.money };
  });
  return [...explicit.map((e) => ({ q: e.q, clicks: e.clicks, impressions: e.impressions, position: e.position, money: e.money })), ...gen]
    .sort((a, b) => b.clicks - a.clicks);
}

function buildPage(rand: () => number, spec: PageSpec, today: string): Page {
  const daily = buildSeries(rand, spec.wps, spec.ctr ?? DEFAULT_CTR, today);
  const page: Page = { url: spec.url, title: spec.title, kind: spec.kind, daily, queries: [] };
  page.queries = buildQueries(rand, spec, page, today);
  if (spec.wp) {
    const wp: WpMeta = {
      postId: spec.wp.postId,
      status: spec.wp.status ?? 'publish',
      taxonomies: spec.wp.cats,
      lastModified: addDays(today, -spec.wp.lastMod),
      yoast: {
        title: `${spec.title} | ته‌بازار`,
        description: `راهنمای تخصصی ${spec.title} — بررسی، مقایسه و قیمت روز`,
        canonical: spec.url,
        noindex: spec.wp.noindex ?? false,
        schema: true,
      },
    };
    page.wp = wp;
  }
  return page;
}

const daysAgoISO = (today: string, n: number) => addDays(today, -n);
let uidCounter = 1;
const uid = (p: string) => `${p}${uidCounter++}`;

// ==================================================================
// Project 1 — فروشگاه ته‌بازار (tehbazaar.ir)
// ==================================================================

function projectTehbazaar(rand: () => number, today: string): Project {
  const specs: PageSpec[] = [
    // ---- blog (20) ----
    {
      url: '/blog/laptop-buying-guide', title: 'راهنمای خرید لپ‌تاپ [کامل ۱۴۰۵]', kind: 'blog', ctr: 0.026,
      wps: [{ d: 180, c: 38, p: 6.8 }, { d: 48, c: 36, p: 7.1 }, { d: 45, c: 34, p: 7.2 }, { d: 38, c: 52, p: 6.4 }, { d: 20, c: 58, p: 5.6 }, { d: 0, c: 66, p: 5.1 }],
      qs: [
        { kind: 'x', q: 'خرید لپ تاپ', clicks: 210, impressions: 3800, position: 6.9, money: true },
        { kind: 'auto', q: 'راهنمای خرید لپ تاپ', w: 3, pos: -1.4 },
        { kind: 'auto', q: 'بهترین لپ تاپ برای دانشجو', w: 1.2, pos: 0.8 },
        { kind: 'auto', q: 'لپ تاپ چی بخرم', w: 1, pos: 1.2 },
      ],
      wp: { postId: 1021, cats: ['تکنولوژی', 'لپ‌تاپ'], lastMod: 45 },
    },
    {
      url: '/blog/best-laptops-2026', title: '۷ لپ‌تاپ برتر ۱۴۰۵؛ انتخاب کارشناسان', kind: 'blog',
      wps: [{ d: 180, c: 30, p: 11.5 }, { d: 35, c: 31, p: 11.6 }, { d: 30, c: 42, p: 9.8 }, { d: 10, c: 54, p: 8.3 }, { d: 0, c: 60, p: 7.6 }],
      qs: [
        { kind: 'auto', q: 'بهترین لپ تاپ 1405', w: 3, pos: -1.8 },
        { kind: 'auto', q: 'بهترین لپ تاپ ارزان', w: 1.4, pos: 0.6 },
        { kind: 'auto', q: 'لپ تاپ پیشنهادی', w: 1, pos: 1.4 },
      ],
      wp: { postId: 1088, cats: ['تکنولوژی', 'لپ‌تاپ'], lastMod: 30 },
    },
    {
      url: '/blog/phone-buying-guide', title: 'راهنمای خرید گوشی موبایل', kind: 'blog',
      wps: [{ d: 180, c: 44, p: 5.2 }, { d: 26, c: 42, p: 5.4 }, { d: 20, c: 47, p: 5.0 }, { d: 15, c: 44, p: 5.6 }, { d: 0, c: 46, p: 6.0 }],
      qs: [
        { kind: 'auto', q: 'راهنمای خرید گوشی', w: 3, pos: -1.2 },
        { kind: 'auto', q: 'گوشی چی بخرم', w: 1.4, pos: 0.9 },
        { kind: 'auto', q: 'مقایسه گوشی ها', w: 1, pos: 1.3 },
      ],
      wp: { postId: 1054, cats: ['موبایل'], lastMod: 20 },
    },
    {
      url: '/blog/ssd-vs-hdd', title: 'تفاوت SSD و HDD؛ کدام بهتر است؟', kind: 'blog',
      wps: [{ d: 180, c: 22, p: 7.8 }, { d: 90, c: 22, p: 8.0 }, { d: 0, c: 23, p: 8.3 }],
      qs: [
        { kind: 'auto', q: 'تفاوت ssd و hdd', w: 3, pos: -0.9 },
        { kind: 'auto', q: 'ssd بهتره یا hdd', w: 1.4, pos: 0.7 },
      ],
      wp: { postId: 1010, cats: ['تکنولوژی'], lastMod: 40 },
    },
    {
      url: '/blog/printer-guide', title: 'راهنمای خرید پرینتر (لیزری یا جوهرافشون؟)', kind: 'blog',
      wps: [{ d: 180, c: 12, p: 14 }, { d: 100, c: 1.5, p: 20 }, { d: 65, c: 0.05, p: 28 }, { d: 0, c: 0.04, p: 30 }],
      qs: [{ kind: 'auto', q: 'راهنمای خرید پرینتر', w: 2, pos: 2 }],
      wp: { postId: 1005, cats: ['تکنولوژی'], lastMod: 10 },
    },
    {
      url: '/blog/router-guide', title: 'راهنمای خرید مودم و روتر', kind: 'blog',
      wps: [{ d: 180, c: 9, p: 16 }, { d: 100, c: 0.5, p: 24 }, { d: 0, c: 0.03, p: 31 }],
      qs: [{ kind: 'auto', q: 'بهترین مودم', w: 2, pos: 3 }],
      wp: { postId: 998, cats: ['تکنولوژی'], lastMod: 200 },
    },
    {
      url: '/blog/monitor-guide', title: 'راهنمای خرید مانیتور؛ رفرش ریت و پنل', kind: 'blog',
      wps: [{ d: 180, c: 18, p: 9.5 }, { d: 60, c: 20, p: 8.2 }, { d: 0, c: 22, p: 7.6 }],
      qs: [
        { kind: 'auto', q: 'راهنمای خرید مانیتور', w: 3, pos: -1.1 },
        { kind: 'auto', q: 'مانیتور گیمینگ', w: 1.2, pos: 1.2 },
      ],
      wp: { postId: 1042, cats: ['تکنولوژی', 'نقد و بررسی'], lastMod: 60 },
    },
    {
      url: '/blog/headphone-guide', title: 'راهنمای خرید هدفون; بهترین‌های ۱۴۰۵', kind: 'blog', ctr: 0.009,
      wps: [{ d: 180, c: 12, p: 7.9 }, { d: 0, c: 13, p: 7.4 }],
      qs: [
        { kind: 'auto', q: 'بهترین هدفون', w: 3, pos: -0.6 },
        { kind: 'auto', q: 'هدفون گیمینگ', w: 1.2, pos: 1.1 },
      ],
      wp: { postId: 1051, cats: ['تکنولوژی'], lastMod: 90 },
    },
    {
      url: '/blog/keyboard-guide', title: 'راهنمای خرید کیبورد مکانیکی', kind: 'blog', ctr: 0.011,
      wps: [{ d: 180, c: 10, p: 8.1 }, { d: 0, c: 11, p: 7.8 }],
      qs: [
        { kind: 'auto', q: 'کیبورد مکانیکی چی بخرم', w: 2, pos: -0.4 },
        { kind: 'auto', q: 'بهترین کیبورد', w: 1.2, pos: 0.9 },
      ],
      wp: { postId: 1032, cats: ['تکنولوژی'], lastMod: 75 },
    },
    {
      url: '/blog/mouse-guide', title: 'راهنمای انتخاب ماوس گیمینگ', kind: 'blog',
      wps: [{ d: 25, c: 2, p: 12.5 }, { d: 15, c: 4, p: 10.5 }, { d: 0, c: 14, p: 8.5 }],
      qs: [
        { kind: 'auto', q: 'بهترین ماوس گیمینگ', w: 2, pos: 0.5 },
        { kind: 'auto', q: 'راهنمای خرید ماوس', w: 1, pos: 1 },
      ],
      wp: { postId: 1120, cats: ['تکنولوژی', 'گیمینگ'], lastMod: 2 },
    },
    {
      url: '/blog/gaming-pc-guide', title: 'راهنمای اسمبل PC گیمینگ ۱۴۰۵', kind: 'blog',
      wps: [{ d: 180, c: 95, p: 3.1 }, { d: 120, c: 80, p: 4.5 }, { d: 60, c: 52, p: 7.8 }, { d: 0, c: 34, p: 11.2 }],
      qs: [
        { kind: 'auto', q: 'اسمبل کامپیوتر', w: 3, pos: 1.1 },
        { kind: 'auto', q: 'اسمبل pc گیمینگ', w: 1.6, pos: 0.6 },
        { kind: 'auto', q: 'پیشنهاد اسمبل', w: 1, pos: 1.8 },
      ],
      wp: { postId: 1001, cats: ['تکنولوژی', 'گیمینگ'], lastMod: 150 },
    },
    {
      url: '/blog/smart-home', title: 'خانه هوشمند چیست و از کجا شروع کنیم؟', kind: 'blog',
      wps: [{ d: 180, c: 4, p: 20 }, { d: 100, c: 0.5, p: 26 }, { d: 0, c: 0.03, p: 33 }],
      qs: [{ kind: 'auto', q: 'خانه هوشمند', w: 2, pos: 4 }],
      wp: { postId: 991, cats: ['تکنولوژی'], lastMod: 300 },
    },
    {
      url: '/blog/gpu-buying', title: 'راهنمای خرید کارت گرافیک ۱۴۰۵', kind: 'blog',
      wps: [{ d: 180, c: 20, p: 9.8 }, { d: 60, c: 17, p: 10.4 }, { d: 8, c: 17, p: 10.6 }, { d: 6, c: 26, p: 9.2 }, { d: 0, c: 34, p: 8.0 }],
      qs: [
        { kind: 'auto', q: 'راهنمای خرید کارت گرافیک', w: 3, pos: -1 },
        { kind: 'auto', q: 'بهترین کارت گرافیک', w: 1.4, pos: 0.5 },
      ],
      wp: { postId: 1065, cats: ['تکنولوژی', 'گیمینگ'], lastMod: 8 },
    },
    {
      url: '/blog/ram-guide', title: 'راهنمای خرید رم کامپیوتر (DDR4/DDR5)', kind: 'blog',
      wps: [{ d: 18, c: 1, p: 14 }, { d: 8, c: 5, p: 11.5 }, { d: 0, c: 11, p: 8.8 }],
      qs: [
        { kind: 'auto', q: 'راهنمای خرید رم', w: 2, pos: 0.6 },
        { kind: 'auto', q: 'ram چند باشه', w: 1, pos: 1.4 },
      ],
      wp: { postId: 1123, cats: ['تکنولوژی'], lastMod: 1 },
    },
    {
      url: '/blog/psu-guide', title: 'راهنمای خرید پاور (Power Supply)', kind: 'blog',
      wps: [{ d: 180, c: 3, p: 21 }, { d: 100, c: 0.4, p: 27 }, { d: 0, c: 0.03, p: 34 }],
      qs: [{ kind: 'auto', q: 'پاور چند واتی بخرم', w: 2, pos: 3 }],
      wp: { postId: 985, cats: ['تکنولوژی'], lastMod: 400 },
    },
    {
      url: '/blog/cpu-guide', title: 'راهنمای انتخاب پردازنده (CPU)', kind: 'blog',
      wps: [{ d: 180, c: 26, p: 8.5 }, { d: 0, c: 27, p: 8.2 }],
      qs: [
        { kind: 'auto', q: 'بهترین پردازنده', w: 2, pos: -0.5 },
        { kind: 'auto', q: 'پردازنده چی بخرم', w: 1.2, pos: 0.7 },
      ],
      wp: { postId: 1026, cats: ['تکنولوژی'], lastMod: 5 },
    },
    {
      url: '/blog/second-hand-laptop', title: 'خرید لپ‌تاپ دست دوم؛ چک‌لیست کامل', kind: 'blog',
      wps: [{ d: 180, c: 40, p: 7.2 }, { d: 60, c: 32, p: 9.4 }, { d: 0, c: 26, p: 11.8 }],
      qs: [
        { kind: 'auto', q: 'لپ تاپ دست دوم', w: 3, pos: -1 },
        { kind: 'auto', q: 'خرید لپ تاپ کارکرده', w: 1.2, pos: 0.8 },
      ],
      wp: { postId: 1015, cats: ['لپ‌تاپ'], lastMod: 120 },
    },
    {
      url: '/blog/backup-guide', title: 'راهنمای بکاپ‌گیری از داده‌ها', kind: 'blog',
      wps: [{ d: 180, c: 2, p: 22 }, { d: 100, c: 0.3, p: 28 }, { d: 0, c: 0.02, p: 36 }],
      qs: [{ kind: 'auto', q: 'بکاپ گیری', w: 2, pos: 4 }],
      wp: { postId: 972, cats: ['تکنولوژی'], lastMod: 500 },
    },
    {
      url: '/blog/webcam-guide', title: 'راهنمای خرید وبکم برای کلاس آنلاین', kind: 'blog', ctr: 0.011,
      wps: [{ d: 180, c: 24, p: 7.6 }, { d: 10, c: 25, p: 7.4 }, { d: 3, c: 0, p: 60 }],
      qs: [
        { kind: 'auto', q: 'بهترین وبکم', w: 2, pos: -0.3 },
        { kind: 'auto', q: 'وبکم برای کلاس آنلاین', w: 1, pos: 0.8 },
      ],
      wp: { postId: 1048, cats: ['تکنولوژی'], lastMod: 3, noindex: true },
    },
    {
      url: '/blog/office-chair', title: 'راهنمای خرید صندلی اداری ارگونومیک', kind: 'blog',
      wps: [{ d: 12, c: 0.5, p: 15 }, { d: 6, c: 3, p: 12 }, { d: 0, c: 10, p: 9.6 }],
      qs: [{ kind: 'auto', q: 'بهترین صندلی اداری', w: 2, pos: 0.4 }],
      wp: { postId: 1126, cats: ['تکنولوژی'], lastMod: 1 },
    },
    // ---- products (18) ----
    {
      url: '/product/laptop-asus-vivobook-15', title: 'لپ‌تاپ ایسوس ویووبوک ۱۵ X1502ZA', kind: 'product',
      wps: [{ d: 180, c: 55, p: 5.2 }, { d: 30, c: 62, p: 4.7 }, { d: 14, c: 58, p: 4.9 }, { d: 12, c: 40, p: 6.4 }, { d: 0, c: 36, p: 7.0 }],
      qs: [
        { kind: 'x', q: 'قیمت لپ تاپ ایسوس', clicks: 96, impressions: 1450, position: 13.8, money: true },
        { kind: 'x', q: 'خرید لپ تاپ', clicks: 95, impressions: 1600, position: 11.4, money: true },
        { kind: 'auto', q: 'لپ تاپ ایسوس vivobook 15', w: 2, pos: -2.2 },
        { kind: 'auto', q: 'asus x1502za', w: 1.2, pos: -2.8 },
      ],
    },
    {
      url: '/product/laptop-lenovo-ideapad-3', title: 'لپ‌تاپ لنوو آی‌دیاپاد ۳ 15ITL6', kind: 'product',
      wps: [{ d: 180, c: 48, p: 4.6 }, { d: 9, c: 46, p: 4.8 }, { d: 6, c: 44, p: 5.0 }, { d: 5, c: 28, p: 6.6 }, { d: 0, c: 27, p: 6.7 }],
      qs: [
        { kind: 'auto', q: 'قیمت لپ تاپ لنوو ideapad', w: 2, pos: -1.5 },
        { kind: 'auto', q: 'لپ تاپ لنوو ideapad 3', w: 1.4, pos: -1.9 },
      ],
    },
    {
      url: '/product/laptop-hp-pavilion-15', title: 'لپ‌تاپ اچ‌پی Pavilion 15-eg2', kind: 'product',
      wps: [{ d: 180, c: 42, p: 5.0 }, { d: 9, c: 40, p: 5.1 }, { d: 6, c: 38, p: 5.3 }, { d: 5, c: 24, p: 6.8 }, { d: 0, c: 23, p: 6.9 }],
      qs: [
        { kind: 'auto', q: 'قیمت لپ تاپ hp pavilion', w: 2, pos: -1.2 },
        { kind: 'auto', q: 'لپ تاپ اچ پی pavilion 15', w: 1.3, pos: -1.6 },
      ],
    },
    {
      url: '/product/laptop-dell-inspiron-15', title: 'لپ‌تاپ دل Inspirion 15 3520', kind: 'product',
      wps: [{ d: 180, c: 36, p: 5.4 }, { d: 6, c: 30, p: 5.6 }, { d: 5, c: 18, p: 6.9 }, { d: 0, c: 17, p: 7.0 }],
      qs: [
        { kind: 'auto', q: 'قیمت لپ تاپ دل inspiron', w: 2, pos: -1 },
        { kind: 'auto', q: 'dell inspiron 15', w: 1.2, pos: -1.6 },
      ],
    },
    {
      url: '/product/laptop-apple-macbook-air-m3', title: 'لپ‌تاپ اپل مک‌بوک Air M3', kind: 'product',
      wps: [{ d: 180, c: 30, p: 6.5 }, { d: 40, c: 34, p: 5.6 }, { d: 0, c: 46, p: 4.9 }],
      qs: [
        { kind: 'auto', q: 'قیمت مک بوک ایر m3', w: 2.5, pos: -1.4 },
        { kind: 'auto', q: 'خرید مک بوک ایر', w: 1.4, pos: -0.9, money: true },
        { kind: 'auto', q: 'macbook air m3', w: 1, pos: -2.1 },
      ],
    },
    {
      url: '/product/phone-samsung-galaxy-s24', title: 'گوشی سامسونگ گلکسی S24 5G', kind: 'product',
      wps: [{ d: 180, c: 70, p: 4.2 }, { d: 9, c: 68, p: 4.3 }, { d: 6, c: 68, p: 4.4 }, { d: 5, c: 40, p: 5.6 }, { d: 0, c: 39, p: 5.7 }],
      qs: [
        { kind: 'x', q: 'قیمت گوشی سامسونگ', clicks: 480, impressions: 6100, position: 5.1, money: true },
        { kind: 'auto', q: 'گلکسی s24', w: 2, pos: -1.2 },
        { kind: 'auto', q: 'خرید سامسونگ s24', w: 1.2, pos: -0.8, money: true },
      ],
    },
    {
      url: '/product/phone-iphone-15-pro', title: 'گوشی آیفون ۱۵ پرو مکس', kind: 'product',
      wps: [{ d: 180, c: 88, p: 3.9 }, { d: 9, c: 92, p: 3.8 }, { d: 6, c: 90, p: 3.9 }, { d: 5, c: 72, p: 4.6 }, { d: 0, c: 71, p: 4.7 }],
      qs: [
        { kind: 'auto', q: 'قیمت آیفون 15 پرو مکس', w: 2.5, pos: -1, money: true },
        { kind: 'auto', q: 'خرید آیفون 15 پرو', w: 1.6, pos: -0.7, money: true },
        { kind: 'auto', q: 'iphone 15 pro max', w: 1, pos: -1.8 },
      ],
    },
    {
      url: '/product/phone-xiaomi-redmi-note-13', title: 'گوشی شیائومی ردمی نوت ۱۳', kind: 'product',
      wps: [{ d: 180, c: 58, p: 6.8 }, { d: 90, c: 52, p: 8.2 }, { d: 6, c: 46, p: 9.4 }, { d: 5, c: 34, p: 9.6 }, { d: 0, c: 33, p: 9.7 }],
      qs: [
        { kind: 'auto', q: 'قیمت شیائومی redmi note 13', w: 2.5, pos: -1.1, money: true },
        { kind: 'auto', q: 'خرید ردمی نوت 13', w: 1.2, pos: -0.6, money: true },
      ],
    },
    {
      url: '/product/phone-samsung-galaxy-s23', title: 'گوشی سامسونگ گلکسی S23 (کارکرده)', kind: 'product',
      wps: [{ d: 180, c: 50, p: 5.8 }, { d: 90, c: 38, p: 8.6 }, { d: 0, c: 20, p: 12.6 }],
      qs: [
        { kind: 'x', q: 'قیمت گوشی سامسونگ', clicks: 130, impressions: 1900, position: 12.1, money: true },
        { kind: 'auto', q: 'گلکسی s23 کارکرده', w: 2, pos: 0.2 },
      ],
    },
    {
      url: '/product/tablet-samsung-tab-s9', title: 'تبلت سامسونگ گلکسی Tab S9', kind: 'product',
      wps: [{ d: 180, c: 32, p: 6.2 }, { d: 6, c: 28, p: 6.4 }, { d: 5, c: 16, p: 7.3 }, { d: 0, c: 15, p: 7.4 }],
      qs: [
        { kind: 'auto', q: 'قیمت تبلت سامسونگ tab s9', w: 2, pos: -1, money: true },
        { kind: 'auto', q: 'خرید تبلت سامسونگ', w: 1.1, pos: -0.5, money: true },
      ],
    },
    {
      url: '/product/old-tablet-lenovo-tab-m8', title: 'تبلت لنوو Tab M8 (مدل قدیمی)', kind: 'product',
      wps: [{ d: 180, c: 14, p: 8.8 }, { d: 6, c: 12, p: 9.0 }, { d: 5, c: 0, p: 60 }],
      qs: [{ kind: 'auto', q: 'تبلت لنوو tab m8', w: 2, pos: -0.5 }],
    },
    {
      url: '/product/monitor-lg-27gp850', title: 'مانیتور ال‌جی 27GP850 Ultragear', kind: 'product',
      wps: [{ d: 180, c: 20, p: 11.5 }, { d: 0, c: 24, p: 9.8 }],
      qs: [
        { kind: 'auto', q: 'قیمت مانیتور lg ultragear', w: 2, pos: -1, money: true },
        { kind: 'auto', q: 'مانیتور گیمینگ 27 اینچ', w: 1.2, pos: 0.4 },
      ],
    },
    {
      url: '/product/monitor-dell-u2723qe', title: 'مانیتور دل U2723QE 4K', kind: 'product',
      wps: [{ d: 180, c: 16, p: 12.8 }, { d: 0, c: 18, p: 11.2 }],
      qs: [
        { kind: 'auto', q: 'قیمت مانیتور dell 4k', w: 2, pos: -0.8, money: true },
        { kind: 'auto', q: 'مانیتور 4k حرفه ای', w: 1.1, pos: 0.5 },
      ],
    },
    {
      url: '/product/ssd-samsung-980-pro-1tb', title: 'SSD سامسونگ 980 Pro ظرفیت ۱ ترابایت', kind: 'product',
      wps: [{ d: 180, c: 34, p: 5.6 }, { d: 6, c: 35, p: 5.6 }, { d: 0, c: 35, p: 5.5 }],
      qs: [
        { kind: 'auto', q: 'قیمت ssd سامسونگ 980 pro', w: 2, pos: -0.9, money: true },
        { kind: 'auto', q: 'خرید ssd 1 ترابایت', w: 1.1, pos: -0.4, money: true },
      ],
    },
    {
      url: '/product/ssd-kingston-nv2-1tb', title: 'SSD کینگستون NV2 ظرفیت ۱ ترابایت', kind: 'product',
      wps: [{ d: 180, c: 22, p: 7.4 }, { d: 0, c: 20, p: 8.1 }],
      qs: [
        { kind: 'auto', q: 'قیمت ssd kingston nv2', w: 2, pos: -0.8, money: true },
        { kind: 'auto', q: 'ssd ارزان 1tb', w: 1.1, pos: 0.6 },
      ],
    },
    {
      url: '/product/headphone-sony-wh1000xm5', title: 'هدفون سونی WH-1000XM5', kind: 'product', ctr: 0.008,
      wps: [{ d: 180, c: 9, p: 8.4 }, { d: 0, c: 9, p: 8.2 }],
      qs: [
        { kind: 'auto', q: 'قیمت هدفون سونی xm5', w: 2, pos: -0.7, money: true },
        { kind: 'auto', q: 'سونی wh1000xm5', w: 1.1, pos: -1.3 },
      ],
    },
    {
      url: '/product/mouse-logitech-g502', title: 'ماوس گیمینگ لاجیتیک G502 X', kind: 'product',
      wps: [{ d: 180, c: 26, p: 6.4 }, { d: 6, c: 27, p: 6.4 }, { d: 0, c: 27, p: 6.2 }],
      qs: [
        { kind: 'auto', q: 'قیمت ماوس لاجیتیک g502', w: 2, pos: -0.8, money: true },
        { kind: 'auto', q: 'ماوس گیمینگ لاجیتیک', w: 1.1, pos: -0.2 },
      ],
    },
    {
      url: '/product/keyboard-keychron-k2', title: 'کیبورد وایرلس کیکرون K2', kind: 'product',
      wps: [{ d: 180, c: 18, p: 8.8 }, { d: 0, c: 19, p: 8.5 }],
      qs: [
        { kind: 'auto', q: 'قیمت کیبورد keychron k2', w: 2, pos: -0.7, money: true },
        { kind: 'auto', q: 'کیبورد مکانیکی وایرلس', w: 1.1, pos: 0.3 },
      ],
    },
    // ---- landings (8) ----
    {
      url: '/landing/laptop-deals', title: 'تخفیف‌های ویژه لپ‌تاپ | تا ۳۵٪ تخفیف', kind: 'landing',
      wps: [{ d: 180, c: 29, p: 5.6, ctr: 0.008 }, { d: 20, c: 29, p: 5.8, ctr: 0.008 }, { d: 18, c: 46, p: 5.8, ctr: 0.013 }, { d: 0, c: 48, p: 4.9, ctr: 0.013 }],
      qs: [
        { kind: 'auto', q: 'تخفیف لپ تاپ', w: 3, pos: -0.9, money: true },
        { kind: 'auto', q: 'لپ تاپ تخفیف دار', w: 1.4, pos: 0.2, money: true },
        { kind: 'auto', q: 'فروش ویژه لپ تاپ', w: 1, pos: 0.6, money: true },
      ],
    },
    {
      url: '/landing/nvme-ssd-sale', title: 'فروش ویژه SSD NVMe', kind: 'landing',
      wps: [{ d: 180, c: 20, p: 7.2 }, { d: 0, c: 22, p: 7.0 }],
      qs: [{ kind: 'auto', q: 'تخفیف ssd nvme', w: 2, pos: -0.5, money: true }],
    },
    {
      url: '/landing/gaming-bundles', title: 'پکیج‌های گیمینگ ویژه', kind: 'landing',
      wps: [{ d: 180, c: 14, p: 9.0 }, { d: 0, c: 15, p: 8.8 }],
      qs: [{ kind: 'auto', q: 'پکیج گیمینگ تخفیفی', w: 2, pos: -0.4 }],
    },
    {
      url: '/landing/student-laptop', title: 'لپ‌تاپ دانشجویی با شرایط ویژه', kind: 'landing',
      wps: [{ d: 180, c: 18, p: 8.2 }, { d: 0, c: 19, p: 8.0 }],
      qs: [{ kind: 'auto', q: 'لپ تاپ دانشجویی ارزان', w: 2, pos: -0.6, money: true }],
    },
    {
      url: '/landing/black-friday', title: 'بلک‌فرایدی ته‌بازار ۱۴۰۵', kind: 'landing',
      wps: [{ d: 180, c: 20, p: 7.2 }, { d: 40, c: 15, p: 7.0 }, { d: 25, c: 180, p: 2.9 }, { d: 21, c: 320, p: 2.4 }, { d: 14, c: 90, p: 4.2 }, { d: 0, c: 22, p: 7.8 }],
      qs: [{ kind: 'auto', q: 'بلک فرایدی ته بازار', w: 2, pos: -0.6, money: true }],
    },
    {
      url: '/landing/office-equipment', title: 'تجهیزات اداری برای شرکت‌ها', kind: 'landing',
      wps: [{ d: 180, c: 10, p: 10.5 }, { d: 0, c: 11, p: 10.2 }],
      qs: [{ kind: 'auto', q: 'تجهیزات اداری خرید', w: 2, pos: -0.3, money: true }],
    },
    {
      url: '/landing/refurbished-laptops', title: 'لپ‌تاپ استوک با گارانتی', kind: 'landing',
      wps: [{ d: 180, c: 6, p: 13 }, { d: 100, c: 0.5, p: 18 }, { d: 0, c: 0.04, p: 22 }],
      qs: [{ kind: 'auto', q: 'لپ تاپ استوک', w: 2, pos: 3, money: true }],
    },
    {
      url: '/landing/new-year-sale', title: 'فروش ویژه نوروز (بهار ۱۴۰۶)', kind: 'landing',
      wps: [{ d: 180, c: 2, p: 15 }, { d: 100, c: 0.3, p: 17 }, { d: 0, c: 0.02, p: 18 }],
      qs: [{ kind: 'auto', q: 'تخفیف نوروزی', w: 2, pos: 3, money: true }],
    },
    // ---- categories (6) ----
    {
      url: '/category/laptop', title: 'خرید لپ‌تاپ; قیمت روز انواع لپ‌تاپ', kind: 'category',
      wps: [{ d: 180, c: 120, p: 3.4 }, { d: 0, c: 128, p: 3.2 }],
      qs: [
        { kind: 'x', q: 'خرید لپ تاپ', clicks: 980, impressions: 12500, position: 3.8, money: true },
        { kind: 'auto', q: 'قیمت لپ تاپ', w: 2, pos: -0.5, money: true },
        { kind: 'auto', q: 'لپ تاپ ارزان', w: 1.1, pos: 0.8, money: true },
      ],
    },
    {
      url: '/category/phone', title: 'خرید گوشی موبایل; قیمت روز گوشی', kind: 'category',
      wps: [{ d: 180, c: 95, p: 4.1 }, { d: 0, c: 90, p: 4.3 }],
      qs: [
        { kind: 'x', q: 'قیمت گوشی سامسونگ', clicks: 620, impressions: 8200, position: 4.2, money: true },
        { kind: 'auto', q: 'خرید گوشی موبایل', w: 2, pos: -0.6, money: true },
        { kind: 'auto', q: 'قیمت گوشی', w: 1.4, pos: -0.4, money: true },
      ],
    },
    {
      url: '/category/tablet', title: 'خرید تبلت; انواع تبلت با قیمت روز', kind: 'category',
      wps: [{ d: 180, c: 44, p: 5.6 }, { d: 0, c: 42, p: 5.8 }],
      qs: [
        { kind: 'auto', q: 'خرید تبلت', w: 2, pos: -0.7, money: true },
        { kind: 'auto', q: 'قیمت تبلت', w: 1.3, pos: -0.5, money: true },
      ],
    },
    {
      url: '/category/monitor', title: 'خرید مانیتور; قیمت انواع مانیتور', kind: 'category',
      wps: [{ d: 180, c: 30, p: 6.8 }, { d: 0, c: 32, p: 6.6 }],
      qs: [
        { kind: 'auto', q: 'خرید مانیتور', w: 2, pos: -0.8, money: true },
        { kind: 'auto', q: 'قیمت مانیتور', w: 1.2, pos: -0.5, money: true },
      ],
    },
    {
      url: '/category/gaming', title: 'تجهیزات گیمینگ', kind: 'category',
      wps: [{ d: 180, c: 26, p: 7.2 }, { d: 0, c: 27, p: 7.1 }],
      qs: [
        { kind: 'auto', q: 'تجهیزات گیمینگ', w: 2, pos: -0.4 },
        { kind: 'auto', q: 'لوازم گیمینگ', w: 1.2, pos: 0.2 },
      ],
    },
    {
      url: '/category/accessories', title: 'لوازم جانبی کامپیوتر و موبایل', kind: 'category',
      wps: [{ d: 180, c: 35, p: 6.0 }, { d: 0, c: 34, p: 6.2 }],
      qs: [
        { kind: 'auto', q: 'لوازم جانبی کامپیوتر', w: 2, pos: -0.5 },
        { kind: 'auto', q: 'خرید لوازم جانبی', w: 1.1, pos: 0.1, money: true },
      ],
    },
  ];

  const pages = specs.map((s) => buildPage(rand, s, today));

  const groups: Group[] = [
    { id: 'g-blog', name: 'مقالات', kind: 'rule', rule: '/blog/', pageIds: [], createdAt: daysAgoISO(today, 120), wpSynced: true, color: '#2563eb', note: 'سینک‌شده با دسته‌بندی وردپرس «مقالات»' },
    { id: 'g-product', name: 'محصولات', kind: 'rule', rule: '/product/', pageIds: [], createdAt: daysAgoISO(today, 118), color: '#ea580c' },
    { id: 'g-landing', name: 'لندینگ‌ها', kind: 'rule', rule: '/landing/', pageIds: [], createdAt: daysAgoISO(today, 90), color: '#0891b2' },
    { id: 'g-category', name: 'دسته‌بندی‌ها', kind: 'rule', rule: '/category/', pageIds: [], createdAt: daysAgoISO(today, 118), color: '#7c3aed' },
    { id: 'g-pillars', name: 'ستون‌های اصلی', kind: 'manual', pageIds: ['/blog/laptop-buying-guide', '/blog/phone-buying-guide', '/blog/gpu-buying', '/blog/ssd-vs-hdd', '/blog/cpu-guide', '/blog/monitor-guide'], createdAt: daysAgoISO(today, 60), color: '#059669', note: 'پیلارهای محتوایی که همه لینک‌ها به آن‌ها ختم می‌شوند' },
    { id: 'g-bf', name: 'کمپین بلک‌فرایدی', kind: 'manual', pageIds: ['/landing/black-friday', '/landing/laptop-deals', '/landing/nvme-ssd-sale'], createdAt: daysAgoISO(today, 45), color: '#db2777', note: 'صفحات کمپین بلک‌فرایدی ۱۴۰۵' },
  ];

  const annotations: Annotation[] = [
    { id: 'an1', scope: 'page', pageUrl: '/blog/laptop-buying-guide', date: daysAgoISO(today, 45), category: 'content', note: 'بازنویسی کامل محتوا + افزودن بخش مقایسه ۱۴۰۵ و جدول مشخصات', source: 'user', taskRef: 't5' },
    { id: 'an2', scope: 'site', date: daysAgoISO(today, 25), category: 'google', note: 'Core Update نوامبر ۲۰۲۶ — موج دوم از روز بعد', source: 'user' },
    { id: 'an3', scope: 'page', pageUrl: '/landing/laptop-deals', date: daysAgoISO(today, 18), category: 'title', note: 'انجام تسک: تغییر Title به «تخفیف‌های ویژه لپ‌تاپ | تا ۳۵٪ تخفیف»', source: 'task', taskRef: 't6' },
    { id: 'an4', scope: 'page', pageUrl: '/blog/phone-buying-guide', date: daysAgoISO(today, 20), category: 'content', note: 'آپدیت بخش معرفی گوشی‌های جدید + جدول مقایسه', source: 'user' },
    { id: 'an5', scope: 'page', pageUrl: '/blog/best-laptops-2026', date: daysAgoISO(today, 30), category: 'link', note: 'کمپین لینک‌سازی داخلی از ۱۲ مقاله مرتبط', source: 'user' },
    { id: 'an6', scope: 'site', date: daysAgoISO(today, 75), category: 'technical', note: 'رفع خطای robots.txt (بلاک تصادفی دسته‌بندی‌ها)', source: 'user' },
    { id: 'an7', scope: 'page', pageUrl: '/category/laptop', date: daysAgoISO(today, 33), category: 'uiux', note: 'ری‌دیزاین صفحه دسته‌بندی لپ‌تاپ (فیلترهای جدید)', source: 'user' },
    { id: 'an8', scope: 'page', pageUrl: '/blog/gpu-buying', date: daysAgoISO(today, 8), category: 'content', note: 'آپدیت بخش قیمت کارت‌های گرافیک + جدول بنچمارک', source: 'user' },
    { id: 'an9', scope: 'page', pageUrl: '/blog/printer-guide', date: daysAgoISO(today, 10), category: 'title', note: 'تغییر Title توسط مدیر سایت در وردپرس (ثبت خودکار)', source: 'wp' },
    { id: 'an10', scope: 'page', pageUrl: '/blog/cpu-guide', date: daysAgoISO(today, 5), category: 'content', note: 'آپدیت محتوا در وردپرس توسط سردبیر (ثبت خودکار)', source: 'wp' },
    { id: 'an11', scope: 'page', pageUrl: '/blog/ssd-vs-hdd', date: daysAgoISO(today, 40), category: 'task', note: 'انجام تسک: آپدیت محتوای مقاله SSD/HDD', source: 'task', taskRef: 't9' },
    { id: 'an12', scope: 'page', pageUrl: '/category/phone', date: daysAgoISO(today, 60), category: 'link', note: 'لینک‌سازی از ۳ سایت خبری تکنولوژی', source: 'user' },
  ];

  // ---------- derived alerts ----------
  const alerts: Alert[] = [];
  const findGroup = (id: string) => pages.filter((p) => p.url.includes(groups.find((g) => g.id === id)!.rule!));
  const prod = findGroup('g-product');
  const a7 = aggregate(prod, daysAgoISO(today, 6), addDays(today, 1));
  const b7 = aggregate(prod, daysAgoISO(today, 13), daysAgoISO(today, 6));
  const d7 = delta(a7.clicks, b7.clicks);
  alerts.push({
    id: 'al-prod', type: 'drop_sudden', severity: d7 < -0.12 ? 'critical' : 'warning',
    title: `افت ناگهانی کلیک گروه محصولات (${faSignedPct(d7)} در ۷ روز)`,
    message: `کلیک گروه «محصولات» از ${faNum(b7.clicks)} به ${faNum(a7.clicks)} در هفته اخیر رسیده؛ هم‌زمان با موج دوم Core Update نوامبر. پیشنهاد: بررسی صفحات افت‌کرده و مقایسه با رقبا.`,
    date: daysAgoISO(today, 2), groupRef: 'g-product',
  });
  const gaming = pages.find((p) => p.url === '/blog/gaming-pc-guide')!;
  alerts.push({
    id: 'al-decay1', type: 'decay', severity: 'warning',
    title: 'افت تدریجی رتبه: راهنمای اسمبل PC (۳ به ۱۱)',
    message: `رتبه میانگین «راهنمای اسمبل PC گیمینگ» طی ۳ ماه از حدود ۴.۶ به ۱۱.۲ رسیده و کلیک ۲۸روزه به ${Math.round(pageAgg(gaming, daysAgoISO(today, 27), addDays(today, 1)).clicks)} رسیده. کاندیدای بازنویسی محتوا.`,
    date: daysAgoISO(today, 4), pageUrl: '/blog/gaming-pc-guide',
  });
  alerts.push({
    id: 'al-decay2', type: 'decay', severity: 'warning',
    title: 'افت تدریجی: گوشی گلکسی S23 (۵.۸ به ۱۲.۶)',
    message: 'رتبه صفحه گلکسی S23 طی ۳ ماه از ۵.۸ به ۱۲.۶ افت کرده؛ علت احتمالی: کاهش جست‌وجوی مدل قدیمی و رقابت با صفحات S24.',
    date: daysAgoISO(today, 3), pageUrl: '/product/phone-samsung-galaxy-s23',
  });
  alerts.push({
    id: 'al-deindex', type: 'deindex', severity: 'critical',
    title: 'از ایندکس خارج شد: راهنمای خرید وبکم',
    message: 'URL که دیروز ایندکس بود، امروز Excluded شد — پلاگین وردپرس افزودن noindex توسط Yoast (خطای ادمین) را گزارش کرد. Impressions از حدود ۲٫۶ هزار در روز به صفر رسید.',
    date: daysAgoISO(today, 3), pageUrl: '/blog/webcam-guide',
  });
  alerts.push({
    id: 'al-404', type: 'tech', severity: 'critical',
    title: 'خطای 404 در صفحه تبلت لنوو Tab M8',
    message: 'Status Code صفحه از ۲۰۰ به ۴۰۴ تغییر کرده. URL در اسلایدر صفحه اصلی هنوز لینک شده و ۱۲ لینک داخلی به آن اشاره می‌کنند.',
    date: daysAgoISO(today, 5), pageUrl: '/product/old-tablet-lenovo-tab-m8',
  });
  alerts.push({
    id: 'al-canon', type: 'tech', severity: 'warning',
    title: 'تغییر Canonical در دسته‌بندی تجهیزات گیمینگ',
    message: 'Canonical صفحه /category/gaming به صفحه /category/accessories تغییر کرده — احتمالاً خطای قالب. ریسک: از ایندکس خارج شدن صفحه اصلی.',
    date: daysAgoISO(today, 9), pageUrl: '/category/gaming',
  });
  alerts.push({
    id: 'al-ctr', type: 'ctr', severity: 'info',
    title: '۴ صفحه با ایمپرشن بالا و CTR حدود ۱٪',
    message: '«راهنمای خرید هدفون»، «راهنمای خرید کیبورد مکانیکی»، «هدفون سونی XM5» و «راهنمای خرید وبکم» مجموعاً بیش از ۱۴۰ هزار ایمپرشن در ۲۸ روز دارند اما CTR حدود ۱٪ است — فرصت بهبود Title و متا.',
    date: daysAgoISO(today, 1), pageUrl: '/blog/headphone-guide',
  });
  alerts.push({
    id: 'al-money', type: 'money', severity: 'critical',
    title: 'کوئری پولساز به صفحه ۲ افتاد: «قیمت لپ تاپ ایسوس»',
    message: 'کوئری تگ‌شده به‌عنوان پولساز از رتبه ۶ (صفحه ۱) به ۱۳.۸ (صفحه ۲) افتاد. کلیک این کوئری در صفحه محصول ۵۸٪ کم شده. اقدام فوری: بهینه‌سازی Title و اسکیما محصول.',
    date: daysAgoISO(today, 1), pageUrl: '/product/laptop-asus-vivobook-15',
  });

  // ---------- tasks ----------
  const snap = (url: string): Task['metrics'] => {
    const p = pages.find((x) => x.url === url)!;
    const a = pageAgg(p, daysAgoISO(today, 27), addDays(today, 1));
    return { clicks: a.clicks, impressions: a.impressions, ctr: a.ctr, position: a.position };
  };
  const mkVerify = (url: string, doneDaysAgo: number, verdict: 'success' | 'partial' | 'fail', note: string): VerifyReport => {
    const p = pages.find((x) => x.url === url)!;
    const before = pageAgg(p, daysAgoISO(today, doneDaysAgo + 30), daysAgoISO(today, doneDaysAgo));
    const after = pageAgg(p, daysAgoISO(today, doneDaysAgo), daysAgoISO(today, Math.max(0, doneDaysAgo - 30)));
    const others = pages.filter((x) => x.url !== url);
    const cb = aggregate(others, daysAgoISO(today, doneDaysAgo + 30), daysAgoISO(today, doneDaysAgo));
    const ca = aggregate(others, daysAgoISO(today, doneDaysAgo), daysAgoISO(today, Math.max(0, doneDaysAgo - 30)));
    return {
      checkedAt: daysAgoISO(today, Math.max(0, doneDaysAgo - 30)),
      verdict,
      before: { clicks: before.clicks, impressions: before.impressions, ctr: before.ctr, position: before.position },
      after: { clicks: after.clicks, impressions: after.impressions, ctr: after.ctr, position: after.position },
      controlDelta: delta(ca.clicks, cb.clicks),
      note,
    };
  };

  const tasks: Task[] = [
    { id: 't5', title: 'بازنویسی راهنمای خرید لپ‌تاپ + بخش مقایسه ۱۴۰۵', status: 'verified', priority: 'high', assignee: 'سارا', createdAt: daysAgoISO(today, 52), doneAt: daysAgoISO(today, 45), pageUrl: '/blog/laptop-buying-guide', groupId: 'g-blog', source: 'page', metrics: snap('/blog/laptop-buying-guide'), verifyReport: mkVerify('/blog/laptop-buying-guide', 45, 'success', 'رشد کلیک +۵۵٪ در مقابل +۶٪ کل سایت؛ اثر معنادار تایید شد.') },
    { id: 't6', title: 'بهبود Title لندینگ تخفیف لپ‌تاپ', status: 'done', priority: 'medium', assignee: 'سارا', createdAt: daysAgoISO(today, 25), doneAt: daysAgoISO(today, 18), pageUrl: '/landing/laptop-deals', groupId: 'g-landing', source: 'alert', alertRef: 'al-ctr', metrics: snap('/landing/laptop-deals') },
    { id: 't9', title: 'آپدیت محتوای مقاله تفاوت SSD و HDD', status: 'verified', priority: 'medium', assignee: 'امیر', createdAt: daysAgoISO(today, 48), doneAt: daysAgoISO(today, 40), pageUrl: '/blog/ssd-vs-hdd', groupId: 'g-blog', source: 'page', metrics: snap('/blog/ssd-vs-hdd'), verifyReport: mkVerify('/blog/ssd-vs-hdd', 40, 'partial', 'رشد جزئی (+۴٪) نزدیک به میانگین سایت؛ اثر مشخصی از این تغییر دیده نمی‌شود.') },
    { id: 't11', title: 'تغییر ساختار URL صفحات قدیمی دسته‌بندی', status: 'verified', priority: 'medium', assignee: 'امیر', createdAt: daysAgoISO(today, 60), doneAt: daysAgoISO(today, 50), source: 'manual', metrics: undefined, verifyReport: { checkedAt: daysAgoISO(today, 20), verdict: 'fail', before: { clicks: 38600, impressions: 1450000, ctr: 0.0266, position: 6.1 }, after: { clicks: 35200, impressions: 1380000, ctr: 0.0255, position: 6.6 }, controlDelta: 0.03, note: 'پس از مهاجرت URL، افت ۹٪ در مقابل رشد ۳٪ بقیه سایت — نیازمند بازبینی ریدایرکت‌ها.' } },
    { id: 't4', title: 'رفع 404 صفحه تبلت لنوو M8', status: 'doing', priority: 'urgent', assignee: 'امیر', createdAt: daysAgoISO(today, 4), due: daysAgoISO(today, 0), pageUrl: '/product/old-tablet-lenovo-tab-m8', source: 'alert', alertRef: 'al-404', metrics: snap('/product/old-tablet-lenovo-tab-m8') },
    { id: 't12', title: 'بازیابی رتبه کوئری «قیمت لپ تاپ ایسوس»', status: 'doing', priority: 'urgent', assignee: 'سارا', createdAt: daysAgoISO(today, 1), due: daysAgoISO(today, 3), pageUrl: '/product/laptop-asus-vivobook-15', groupId: 'g-product', queries: ['قیمت لپ تاپ ایسوس', 'لپ تاپ ایسوس vivobook 15'], source: 'alert', alertRef: 'al-money', metrics: snap('/product/laptop-asus-vivobook-15') },
    { id: 't2', title: 'بازنویسی راهنمای اسمبل PC (رفع Content Decay)', status: 'todo', priority: 'high', assignee: 'سارا', createdAt: daysAgoISO(today, 3), due: daysAgoISO(today, -5), pageUrl: '/blog/gaming-pc-guide', groupId: 'g-blog', source: 'alert', alertRef: 'al-decay1', metrics: snap('/blog/gaming-pc-guide') },
    { id: 't8', title: 'رفع کانیبالیزیشن کوئری «خرید لپ تاپ»', status: 'todo', priority: 'high', assignee: 'سارا', createdAt: daysAgoISO(today, 6), pageUrl: '/blog/laptop-buying-guide', groupId: 'g-blog', queries: ['خرید لپ تاپ'], source: 'smart', metrics: snap('/blog/laptop-buying-guide') },
    { id: 't1', title: 'بهبود Title سه صفحه پتانسیل بالا (CTR زیر ۱٪)', status: 'todo', priority: 'high', assignee: 'نگار', createdAt: daysAgoISO(today, 2), due: daysAgoISO(today, 0), pageUrl: '/blog/headphone-guide', groupId: 'g-blog', queries: ['بهترین هدفون', 'هدفون گیمینگ'], source: 'smart', metrics: snap('/blog/headphone-guide') },
    { id: 't3', title: 'بررسی و ریدایرکت ۹ صفحه زامبی', status: 'todo', priority: 'medium', assignee: 'امیر', createdAt: daysAgoISO(today, 8), pageUrl: '/blog/printer-guide', source: 'smart', metrics: snap('/blog/printer-guide') },
    { id: 't7', title: 'لینک‌سازی داخلی برای صفحات Striking Distance', status: 'todo', priority: 'medium', assignee: 'نگار', createdAt: daysAgoISO(today, 10), source: 'smart', metrics: snap('/product/monitor-lg-27gp850') },
    { id: 't10', title: 'ساخت لندینگ نوروز ۱۴۰۶ + کلاستر محتوا', status: 'doing', priority: 'medium', assignee: 'نگار', createdAt: daysAgoISO(today, 12), due: daysAgoISO(today, -10), source: 'manual' },
  ];

  return {
    id: 'p1', name: 'فروشگاه ته‌بازار', domain: 'tehbazaar.ir', kindLabel: 'فروشگاهی / محتوایی',
    pages, groups, annotations, alerts, tasks,
    gsc: { property: 'sc-domain:tehbazaar.ir', connected: true, lastSync: daysAgoISO(today, 0) },
    wp: {
      connected: true, site: 'tehbazaar.ir/wp-json', lastSync: daysAgoISO(today, 0),
      taxonomies: [
        { type: 'category', name: 'تکنولوژی', count: 86, syncedGroup: 'g-blog' },
        { type: 'category', name: 'لپ‌تاپ', count: 24 },
        { type: 'category', name: 'موبایل', count: 31 },
        { type: 'category', name: 'نقد و بررسی', count: 18 },
        { type: 'tag', name: 'best-2026', count: 12 },
        { type: 'tag', name: 'گیمینگ', count: 9 },
        { type: 'author', name: 'مهدی کریمی', count: 45 },
        { type: 'author', name: 'سارا احمدی', count: 38 },
        { type: 'posttype', name: 'مقاله', count: 120, syncedGroup: 'g-blog' },
        { type: 'posttype', name: 'محصول', count: 310, syncedGroup: 'g-product' },
        { type: 'posttype', name: 'لندینگ', count: 8, syncedGroup: 'g-landing' },
      ],
      autoLog: [
        { date: daysAgoISO(today, 5), pageUrl: '/blog/cpu-guide', action: 'آپدیت محتوا توسط سردبیر', category: 'content' },
        { date: daysAgoISO(today, 10), pageUrl: '/blog/printer-guide', action: 'تغییر Title توسط مدیر سایت', category: 'title' },
        { date: daysAgoISO(today, 3), pageUrl: '/blog/webcam-guide', action: 'افزودن noindex (Yoast) — خطای ادمین', category: 'technical' },
        { date: daysAgoISO(today, 12), pageUrl: '/blog/best-laptops-2026', action: 'انتشار از پیش‌نویس', category: 'content' },
      ],
    },
  };
}

// ==================================================================
// Project 2 — مجله دیجی‌نیو (dignew.ir)
// ==================================================================

function projectDiginew(rand: () => number, today: string): Project {
  const specs: PageSpec[] = [
    { url: '/news/iphone-17-review', title: 'بررسی آیفون ۱۷؛ نقطه قوت واقعی کجاست؟', kind: 'news', wps: [{ d: 14, c: 2, p: 12 }, { d: 12, c: 45, p: 3.2 }, { d: 5, c: 20, p: 6.8 }, { d: 0, c: 12, p: 8.9 }], qs: [{ kind: 'auto', q: 'بررسی آیفون 17', w: 2, pos: 0.4 }] },
    { url: '/news/oneplus-13-launch', title: 'آنونس رسمی وان‌پلاس ۱۳ در چین', kind: 'news', wps: [{ d: 30, c: 2, p: 13 }, { d: 28, c: 38, p: 4.1 }, { d: 10, c: 14, p: 9.5 }, { d: 0, c: 8, p: 12.6 }], qs: [{ kind: 'auto', q: 'وان پلاس 13', w: 2, pos: 1 }] },
    { url: '/news/galaxy-s25-rumors', title: 'شایعات گلکسی S25؛ چه خبر است؟', kind: 'news', wps: [{ d: 60, c: 2, p: 14 }, { d: 58, c: 30, p: 4.5 }, { d: 20, c: 10, p: 10.4 }, { d: 0, c: 4, p: 15.2 }], qs: [{ kind: 'auto', q: 'گلکسی s25', w: 2, pos: 1.5 }] },
    { url: '/news/chatgpt-update', title: 'آپدیت بزرگ ChatGPT; قابلیت‌های جدید', kind: 'news', wps: [{ d: 10, c: 2, p: 11 }, { d: 8, c: 55, p: 2.9 }, { d: 0, c: 40, p: 5.5 }], qs: [{ kind: 'auto', q: 'آپدیت چت جی پی تی', w: 2, pos: 0.6 }] },
    { url: '/news/steam-deck-2', title: 'استیم دک ۲ تأیید شد', kind: 'news', wps: [{ d: 45, c: 2, p: 12 }, { d: 43, c: 35, p: 4.8 }, { d: 0, c: 9, p: 11.9 }], qs: [{ kind: 'auto', q: 'steam deck 2', w: 2, pos: 1 }] },
    { url: '/news/snapdragon-8-gen4', title: 'اسنپدراگون 8 نسل ۴ معرفی شد', kind: 'news', wps: [{ d: 80, c: 2, p: 12 }, { d: 78, c: 28, p: 5.6 }, { d: 0, c: 7, p: 13.5 }], qs: [{ kind: 'auto', q: 'snapdragon 8 gen 4', w: 2, pos: 1.2 }] },
    { url: '/news/ps5-slim-price', title: 'قیمت PS5 Slim در ایران اعلام شد', kind: 'news', wps: [{ d: 120, c: 2, p: 12 }, { d: 118, c: 60, p: 3.4 }, { d: 40, c: 25, p: 7.9 }, { d: 0, c: 14, p: 10.8 }], qs: [{ kind: 'auto', q: 'قیمت ps5 slim', w: 2, pos: 0.8, money: true }] },
    { url: '/news/rtx-5090', title: 'معرفی RTX 5090; عجایب انویدیا', kind: 'news', wps: [{ d: 90, c: 2, p: 12 }, { d: 88, c: 75, p: 2.7 }, { d: 30, c: 30, p: 6.4 }, { d: 0, c: 18, p: 9.7 }], qs: [{ kind: 'auto', q: 'rtx 5090', w: 2, pos: 0.9 }] },
    { url: '/guide/phone-comparison', title: 'مقایسه کامل گوشی‌های ۱۴۰۵', kind: 'guide', wps: [{ d: 80, c: 4, p: 13 }, { d: 40, c: 18, p: 7.9 }, { d: 0, c: 32, p: 5.8 }], qs: [{ kind: 'auto', q: 'مقایسه گوشی ها 1405', w: 2, pos: 0.3 }] },
    { url: '/guide/best-camera-phones', title: 'بهترین گوشی‌های دوربین‌دار ۱۴۰۵', kind: 'guide', wps: [{ d: 180, c: 14, p: 9.6 }, { d: 60, c: 16, p: 9.1 }, { d: 0, c: 20, p: 8.4 }], qs: [{ kind: 'auto', q: 'بهترین گوشی دوربین دار', w: 2, pos: 0 }] },
    { url: '/guide/smartwatch-guide', title: 'راهنمای خرید ساعت هوشمند', kind: 'guide', ctr: 0.011, wps: [{ d: 180, c: 11, p: 10.8 }, { d: 0, c: 12, p: 10.1 }], qs: [{ kind: 'auto', q: 'بهترین ساعت هوشمند', w: 2, pos: 0.4 }] },
    { url: '/guide/vpn-guide', title: 'راهنمای انتخاب VPN مطمئن', kind: 'guide', wps: [{ d: 180, c: 18, p: 8.2 }, { d: 0, c: 19, p: 8.0 }], qs: [{ kind: 'auto', q: 'بهترین vpn', w: 2, pos: 0.3 }] },
    { url: '/category/mobile', title: 'اخبار و مقالات گوشی موبایل', kind: 'category', wps: [{ d: 180, c: 60, p: 4.0 }, { d: 0, c: 66, p: 3.8 }], qs: [{ kind: 'auto', q: 'اخبار موبایل', w: 2, pos: -0.6 }] },
    { url: '/category/gadgets', title: 'دنیای گجت‌ها', kind: 'category', wps: [{ d: 180, c: 30, p: 6.5 }, { d: 0, c: 32, p: 6.3 }], qs: [{ kind: 'auto', q: 'گجت های جدید', w: 2, pos: 0 }] },
  ];
  const pages = specs.map((s) => buildPage(rand, s, today));
  const groups: Group[] = [
    { id: 'g2-news', name: 'اخبار', kind: 'rule', rule: '/news/', pageIds: [], createdAt: daysAgoISO(today, 200), color: '#dc2626' },
    { id: 'g2-guides', name: 'راهنماها', kind: 'rule', rule: '/guide/', pageIds: [], createdAt: daysAgoISO(today, 200), color: '#2563eb', wpSynced: true },
    { id: 'g2-cat', name: 'دسته‌بندی‌ها', kind: 'rule', rule: '/category/', pageIds: [], createdAt: daysAgoISO(today, 200), color: '#7c3aed' },
  ];
  const newsPages = pages.filter((p) => p.url.includes('/news/'));
  const a = aggregate(newsPages, daysAgoISO(today, 27), addDays(today, 1));
  const b = aggregate(newsPages, daysAgoISO(today, 55), daysAgoISO(today, 27));
  const d28 = delta(a.clicks, b.clicks);
  const annotations: Annotation[] = [
    { id: 'an2-1', scope: 'site', date: daysAgoISO(today, 25), category: 'google', note: 'Core Update نوامبر ۲۰۲۶', source: 'user' },
    { id: 'an2-2', scope: 'page', pageUrl: '/guide/phone-comparison', date: daysAgoISO(today, 20), category: 'content', note: 'آپدیت جدول مقایسه + افزودن ۴ گوشی جدید', source: 'user' },
  ];
  const alerts: Alert[] = [
    { id: 'al2-2', type: 'ctr', severity: 'info', title: 'CTR زیر ۱٪ در راهنمای ساعت هوشمند', message: 'ایمپرشن بالا اما CTR پایین — فرصت بهبود Title و افزودن جدول قیمت.', date: daysAgoISO(today, 1), pageUrl: '/guide/smartwatch-guide' },
  ];
  if (d28 < -0.06) {
    alerts.unshift({
      id: 'al2-1', type: 'drop_sudden', severity: 'warning',
      title: `افت کلیک دسته اخبار (${faSignedPct(d28)} در ۲۸ روز)`,
      message: `کلیک گروه «اخبار» از ${faNum(b.clicks)} به ${faNum(a.clicks)} رسیده. چرخه عمر خبری طبیعی است اما ۳ خبر قدیمی کاندیدای ریدایرکت به راهنماها هستند.`,
      date: daysAgoISO(today, 2), groupRef: 'g2-news',
    });
  }
  const tasks: Task[] = [
    { id: 't2-1', title: 'آپدیت جدول مقایسه گوشی‌های ۱۴۰۵', status: 'doing', priority: 'medium', assignee: 'سارا', createdAt: daysAgoISO(today, 6), pageUrl: '/guide/phone-comparison', source: 'page' },
    { id: 't2-2', title: 'بازنویسی ۴ خبر قدیمی افت‌کرده', status: 'todo', priority: 'low', assignee: 'نگار', createdAt: daysAgoISO(today, 9), source: 'smart' },
  ];
  return {
    id: 'p2', name: 'مجله دیجی‌نیو', domain: 'dignew.ir', kindLabel: 'مجله تکنولوژی',
    pages, groups, annotations,
    alerts,
    tasks,
    gsc: { property: 'sc-domain:dignew.ir', connected: true, lastSync: daysAgoISO(today, 0) },
    wp: {
      connected: true, site: 'dignew.ir/wp-json', lastSync: daysAgoISO(today, 0),
      taxonomies: [
        { type: 'category', name: 'اخبار', count: 340, syncedGroup: 'g2-news' },
        { type: 'category', name: 'راهنما', count: 96, syncedGroup: 'g2-guides' },
        { type: 'author', name: 'رضا توکلی', count: 122 },
        { type: 'posttype', name: 'خبر', count: 340 },
      ],
      autoLog: [
        { date: daysAgoISO(today, 20), pageUrl: '/guide/phone-comparison', action: 'آپدیت محتوا توسط نویسنده', category: 'content' },
        { date: daysAgoISO(today, 2), pageUrl: '/news/chatgpt-update', action: 'انتشار خبر جدید', category: 'content' },
      ],
    },
  };
}

// ==================================================================
// Project 3 — کلینیک سلامت مهر (mehrclinic.ir)
// ==================================================================

function projectMehr(rand: () => number, today: string): Project {
  const specs: PageSpec[] = [
    { url: '/services/skin-care', title: 'خدمات پوست و جوانسازی', kind: 'service', wps: [{ d: 180, c: 22, p: 5.0 }, { d: 9, c: 12, p: 10.2 }, { d: 6, c: 11, p: 10.6 }, { d: 5, c: 8, p: 12.0 }, { d: 0, c: 7, p: 12.2 }], qs: [{ kind: 'auto', q: 'کلینیک پوست', w: 2, pos: 1, money: true }] },
    { url: '/services/hair-transplant', title: 'کاشت موی طبیعی', kind: 'service', wps: [{ d: 180, c: 30, p: 4.2 }, { d: 90, c: 24, p: 6.0 }, { d: 0, c: 14, p: 12.8 }], qs: [{ kind: 'auto', q: 'کاشت مو قیمت', w: 2, pos: 1.5, money: true }] },
    { url: '/services/dental-implant', title: 'ایمپلنت دندان', kind: 'service', wps: [{ d: 180, c: 26, p: 4.8 }, { d: 6, c: 18, p: 8.9 }, { d: 5, c: 13, p: 10.2 }, { d: 0, c: 12, p: 10.4 }], qs: [{ kind: 'auto', q: 'قیمت ایمپلنت دندان', w: 2, pos: 1.2, money: true }] },
    { url: '/services/laser-hair-removal', title: 'لیزر موهای زائد', kind: 'service', wps: [{ d: 180, c: 18, p: 6.2 }, { d: 0, c: 12, p: 9.8 }], qs: [{ kind: 'auto', q: 'لیزر موهای زائد قیمت', w: 2, pos: 1.4, money: true }] },
    { url: '/services/nutrition', title: 'مشاوره تغذیه و رژیم', kind: 'service', wps: [{ d: 180, c: 12, p: 7.5 }, { d: 0, c: 10, p: 8.6 }], qs: [{ kind: 'auto', q: 'متخصص تغذیه', w: 2, pos: 1.1, money: true }] },
    { url: '/blog/skin-care-routine', title: 'روتین مراقبت پوست در خانه', kind: 'blog', wps: [{ d: 60, c: 2, p: 12 }, { d: 30, c: 10, p: 8.8 }, { d: 0, c: 16, p: 6.9 }], qs: [{ kind: 'auto', q: 'روتین پوستی', w: 2, pos: 0.5 }] },
    { url: '/blog/hair-loss-causes', title: '۱۰ علت ریزش مو که جدی می‌گیرید', kind: 'blog', wps: [{ d: 180, c: 14, p: 7.8 }, { d: 0, c: 15, p: 7.6 }], qs: [{ kind: 'auto', q: 'علت ریزش مو', w: 2, pos: 0.4 }] },
    { url: '/blog/teeth-whitening', title: 'بلیچینگ دندان چقدر دوام دارد؟', kind: 'blog', wps: [{ d: 180, c: 10, p: 9.2 }, { d: 0, c: 9, p: 9.5 }], qs: [{ kind: 'auto', q: 'بلیچینگ دندان', w: 2, pos: 0.8 }] },
    { url: '/blog/derma-tips', title: 'نکات مراقبت درماتولوژی', kind: 'blog', wps: [{ d: 180, c: 6, p: 15 }, { d: 0, c: 0.03, p: 26 }], qs: [{ kind: 'auto', q: 'مراقبت پوست', w: 2, pos: 3 }] },
    { url: '/blog/laser-aftercare', title: 'مراقبت‌های بعد از لیزر', kind: 'blog', wps: [{ d: 40, c: 2, p: 14 }, { d: 0, c: 8, p: 9.9 }], qs: [{ kind: 'auto', q: 'مراقبت بعد از لیزر', w: 2, pos: 1 }] },
    { url: '/blog/food-supplements', title: 'مکمل‌های غذایی؛ راهنمای کامل', kind: 'blog', wps: [{ d: 180, c: 8, p: 11.5 }, { d: 0, c: 7, p: 12.2 }], qs: [{ kind: 'auto', q: 'بهترین مکمل غذایی', w: 2, pos: 1.2 }] },
    { url: '/blog/old-article', title: '۱۰ نکته سلامت پوست', kind: 'blog', wps: [{ d: 180, c: 4, p: 18 }, { d: 0, c: 0.02, p: 29 }], qs: [{ kind: 'auto', q: 'سلامت پوست', w: 2, pos: 4 }] },
  ];
  const pages = specs.map((s) => buildPage(rand, s, today));
  const groups: Group[] = [
    { id: 'g3-services', name: 'خدمات', kind: 'rule', rule: '/services/', pageIds: [], createdAt: daysAgoISO(today, 300), color: '#0891b2' },
    { id: 'g3-blog', name: 'مقالات سلامت', kind: 'rule', rule: '/blog/', pageIds: [], createdAt: daysAgoISO(today, 300), color: '#2563eb', wpSynced: true },
  ];
  const svc = pages.filter((p) => p.url.includes('/services/'));
  const a7 = aggregate(svc, daysAgoISO(today, 6), addDays(today, 1));
  const b7 = aggregate(svc, daysAgoISO(today, 13), daysAgoISO(today, 6));
  const d7 = delta(a7.clicks, b7.clicks);
  const hair = pages.find((p) => p.url === '/services/hair-transplant')!;
  const annotations: Annotation[] = [
    { id: 'an3-1', scope: 'site', date: daysAgoISO(today, 25), category: 'google', note: 'Core Update نوامبر ۲۰۲۶ — آسیب جدی به صفحات خدمات', source: 'user' },
    { id: 'an3-2', scope: 'page', pageUrl: '/blog/skin-care-routine', date: daysAgoISO(today, 30), category: 'content', note: 'بهبود محتوای روتین پوستی + ویدیو', source: 'user' },
  ];
  const tasks: Task[] = [
    { id: 't3-1', title: 'بررسی صفحات آسیب‌دیده از Core Update', status: 'todo', priority: 'urgent', assignee: 'سارا', createdAt: daysAgoISO(today, 20), pageUrl: '/services/hair-transplant', source: 'alert' },
    { id: 't3-2', title: 'حذف ۲ صفحه زامبی قدیمی', status: 'todo', priority: 'low', assignee: 'امیر', createdAt: daysAgoISO(today, 12), source: 'smart' },
  ];
  return {
    id: 'p3', name: 'کلینیک سلامت مهر', domain: 'mehrclinic.ir', kindLabel: 'پزشکی / خدماتی',
    pages, groups, annotations,
    alerts: [
      { id: 'al3-1', type: 'drop_sudden', severity: 'critical', title: `افت ناگهانی کلیک گروه خدمات (${faSignedPct(d7)} در ۷ روز)`, message: `کلیک گروه «خدمات» از ${faNum(b7.clicks)} به ${faNum(a7.clicks)} رسید. هم‌زمان با Core Update. بررسی محتوای رقبا ضروری است.`, date: daysAgoISO(today, 2), groupRef: 'g3-services' },
      { id: 'al3-2', type: 'decay', severity: 'warning', title: 'افت تدریجی: کاشت مو (۴.۲ به ۱۲.۸)', message: `رتبه صفحه کاشت مو در ۳ ماه از ۴.۲ به ۱۲.۸ رسیده. کلیک ۲۸روزه فعلی: ${faNum(pageAgg(hair, daysAgoISO(today, 27), addDays(today, 1)).clicks)}.`, date: daysAgoISO(today, 5), pageUrl: '/services/hair-transplant' },
      { id: 'al3-3', type: 'deindex', severity: 'warning', title: '۲ صفحه زامبی کاندیدای حذف', message: 'مقالات «نکات درماتولوژی» و «۱۰ نکته سلامت پوست» در ۶۰ روز اخیر کلیک قابل‌توجهی نداشته‌اند.', date: daysAgoISO(today, 7), pageUrl: '/blog/derma-tips' },
    ],
    tasks,
    gsc: { property: 'sc-domain:mehrclinic.ir', connected: true, lastSync: daysAgoISO(today, 0) },
    wp: {
      connected: false, site: '—', lastSync: '—',
      taxonomies: [{ type: 'category', name: 'سلامت پوست', count: 24 }, { type: 'category', name: 'مقالات سلامت', count: 58 }],
      autoLog: [],
    },
  };
}

export function makeSeed(): AppState {
  const today = todayISO();
  const rand = mulberry32(20261213);
  const p1 = projectTehbazaar(rand, today);
  const p2 = projectDiginew(rand, today);
  const p3 = projectMehr(rand, today);
  return { version: 2, activeProjectId: 'p1', period: 28, seededAt: today, projects: [p1, p2, p3] };
}
