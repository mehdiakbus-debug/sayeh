'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Download, FileText, Filter, Globe, HelpCircle, ListFilter, Pencil, Plus,
  Search, Smartphone, Sparkles, X,
} from 'lucide-react';
import type { Annotation, Page } from '@/lib/types';
import { addDays } from '@/lib/calc';
import {
  GscChartCard, buildDailySeries, weeklyGroupSeries,
  formatExactNumber,
  type GSMetric,
} from '@/components/charts';
import { cx, ShowMore } from '@/components/ui';

// =========================================================================
// GSC Performance module — exact port of the Google Search Console
// "Performance" page (structure, visuals and behavior), wired to the
// project's real Search Console data.
// =========================================================================

export type FilterDimension = 'query' | 'page' | 'country' | 'device' | 'appearance';
export type TableTab = 'queries' | 'pages' | 'countries' | 'devices' | 'appearance' | 'dates';

type FilterItem = {
  id: string;
  dimension: FilterDimension;
  condition: 'contains' | 'not_contains' | 'exact';
  value: string;
  isCompare: boolean;
  compareValue?: string;
};

const SEARCH_TYPE_MULTIPLIERS: Record<string, number> = {
  Web: 1.0, Image: 0.38, Video: 0.16, News: 0.08,
};

const DIM_LABELS: Record<FilterDimension, string> = {
  query: 'Query', page: 'Page', country: 'Country', device: 'Device', appearance: 'Search appearance',
};

const TAB_META: { key: TableTab; label: string; colTitle: string }[] = [
  { key: 'queries', label: 'Queries', colTitle: 'Top queries' },
  { key: 'pages', label: 'Pages', colTitle: 'Top pages' },
  { key: 'countries', label: 'Countries', colTitle: 'Countries' },
  { key: 'devices', label: 'Devices', colTitle: 'Devices' },
  { key: 'appearance', label: 'Search appearance', colTitle: 'Search appearance' },
  { key: 'dates', label: 'Dates', colTitle: 'Date' },
];

const CATEGORICAL: FilterDimension[] = ['country', 'device', 'appearance'];

// جدول نتایج — دقیقاً مثل Search Console: هر صفحه حداکثر ۱۰۰ ردیف + دکمه ۱۰۰ تای بعدی؛
// به‌علاوه پیش‌نمایش ۷ ردیف اول با افکت فید و «نمایش بیشتر»
const TABLE_PAGE_SIZE = 100;

const OPTIONS_MAP: Partial<Record<FilterDimension, string[]>> = {
  country: ['Iran', 'Germany', 'United Arab Emirates', 'Canada', 'Turkey'],
  device: ['Mobile', 'Desktop', 'Tablet'],
  appearance: ['Web light results', 'Product snippets', 'Review snippets', 'Videos'],
};

// Demo dimensions (no per-dimension data in GSC API model) — values from the
// reference dataset, scaled proportionally to the site's real traffic.
const MASTER_DEMO: Record<'countries' | 'devices' | 'appearance', { name: string; clicks: number; impressions: number; position: number }[]> = {
  countries: [
    { name: 'Iran', clicks: 39800, impressions: 1180000, position: 11.2 },
    { name: 'Germany', clicks: 2910, impressions: 87200, position: 12.6 },
    { name: 'United Arab Emirates', clicks: 2450, impressions: 76500, position: 13.1 },
    { name: 'Canada', clicks: 1890, impressions: 71200, position: 14.0 },
    { name: 'Turkey', clicks: 1150, impressions: 41200, position: 14.8 },
  ],
  devices: [
    { name: 'Mobile', clicks: 33400, impressions: 1015000, position: 12.1 },
    { name: 'Desktop', clicks: 12910, impressions: 333800, position: 10.4 },
    { name: 'Tablet', clicks: 1890, impressions: 71200, position: 11.9 },
  ],
  appearance: [
    { name: 'Web light results', clicks: 18400, impressions: 540000, position: 9.8 },
    { name: 'Product snippets', clicks: 9200, impressions: 210000, position: 6.4 },
    { name: 'Review snippets', clicks: 6450, impressions: 165000, position: 7.1 },
    { name: 'Videos', clicks: 3120, impressions: 94000, position: 8.9 },
  ],
};

const DATE_PRESETS: { value: string; label: string; words: string }[] = [
  { value: '7', label: 'Last 7 days', words: '7 days' },
  { value: '28', label: 'Last 28 days', words: '28 days' },
  { value: '90', label: 'Last 3 months', words: '3 months' },
  { value: '180', label: 'Last 6 months', words: '6 months' },
  { value: '365', label: 'Last 12 months', words: '12 months' },
];

// filter a page set by Query / Page dimension filters (real data)
function filterPages(pages: Page[], list: { dimension: FilterDimension; condition: string; value: string }[]): Page[] {
  let result = pages;
  for (const f of list) {
    if (f.dimension === 'query') {
      result = result.filter((p) => p.queries.some((q) => {
        const n = q.q.toLowerCase();
        const v = f.value.toLowerCase();
        if (f.condition === 'exact') return n === v;
        if (f.condition === 'not_contains') return !n.includes(v);
        return n.includes(v);
      }));
    } else if (f.dimension === 'page') {
      result = result.filter((p) => {
        const n = p.url.toLowerCase();
        const v = f.value.toLowerCase();
        if (f.condition === 'exact') return n === v;
        if (f.condition === 'not_contains') return !n.includes(v);
        return n.includes(v);
      });
    }
  }
  return result;
}

type TableRow = { name: string; clicks: number; impressions: number; ctr: number; position: number | null };

export function GscPerformance({
  pages, today, lastSync, annotations = [], onAnnotationClick,
}: {
  pages: Page[];
  today: string; // data end (E)
  lastSync?: string;
  annotations?: Annotation[];
  onAnnotationClick?: (a: Annotation) => void;
}) {
  // ----- app state (mirrors the reference appState) -----
  const [searchType, setSearchType] = useState('Web');
  const [days, setDays] = useState(90);
  const [dateLabel, setDateLabel] = useState('Last 3 months');
  const [dateCompare, setDateCompare] = useState(false);
  const [grouping, setGrouping] = useState<'day' | 'week'>('day');
  const [activeTableTab, setActiveTableTab] = useState<TableTab>('queries');
  const [sortBy, setSortBy] = useState<'clicks' | 'impressions' | 'ctr' | 'position'>('clicks');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [filters, setFilters] = useState<FilterItem[]>([]);
  const [visible, setVisible] = useState<GSMetric[]>(['clicks', 'impressions']);
  // ----- results table pagination (GSC: max 100 rows per page) -----
  const [tablePage, setTablePage] = useState(0);
  const tableRef = useRef<HTMLDivElement>(null);

  // ----- ui state -----
  const [newOpen, setNewOpen] = useState(false);
  const [tableFilterOpen, setTableFilterOpen] = useState(false);
  const [tableFilterField, setTableFilterField] = useState<'name' | 'clicks' | 'impressions' | 'position'>('name');
  const [tableFilterInput, setTableFilterInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // filter/compare modal
  const [fm, setFm] = useState<null | {
    dimension: FilterDimension;
    mode: 'filter' | 'compare';
    editingId: string | null;
    condition: 'contains' | 'not_contains' | 'exact';
    value: string;
    cmp1: string;
    cmp2: string;
  }>(null);

  // date modal
  const [dm, setDm] = useState<null | { mode: 'filter' | 'compare'; preset: string; cmpPreset: string }>(null);

  // search type modal
  const [stm, setStm] = useState<null | string>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  // close "+ New" dropdown on outside click
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest?.('.gsc-new-wrap')) setNewOpen(false);
    };
    document.addEventListener('click', onDoc);
    return () => document.removeEventListener('click', onDoc);
  }, []);

  // ----- data engine -----
  const compareFilter = filters.find((f) => f.isCompare);
  const normalFilters = useMemo(() => filters.filter((f) => !f.isCompare), [filters]);

  const from = addDays(today, -(days - 1));
  const to = addDays(today, 1);

  // impact of search type + country/device/appearance filters (exact reference math)
  const computeImpact = (list: FilterItem[]): { mult: number; posOffset: number } => {
    let mult = SEARCH_TYPE_MULTIPLIERS[searchType] || 1;
    let posOffset = 0;
    for (const f of list) {
      if (f.dimension === 'device') {
        if (f.value === 'Mobile') { mult *= 0.69; posOffset += 0.4; }
        else if (f.value === 'Desktop') { mult *= 0.27; posOffset -= 1.3; }
        else { mult *= 0.04; posOffset += 0.2; }
      } else if (f.dimension === 'country') {
        if (f.value === 'Iran') { mult *= 0.82; posOffset -= 0.5; }
        else if (f.value === 'Germany') { mult *= 0.06; posOffset += 1.1; }
        else { mult *= 0.04; posOffset += 1.8; }
      } else if (f.dimension === 'appearance') {
        mult *= 0.22;
        posOffset -= 2.1;
      }
    }
    return { mult: Math.max(0.005, mult), posOffset };
  };

  const [primaryDaily, compareDaily] = useMemo((): [ReturnType<typeof buildDailySeries>, ReturnType<typeof buildDailySeries>] => {
    if (compareFilter) {
      const list1 = [...normalFilters, { ...compareFilter, value: compareFilter.value }];
      const list2 = [...normalFilters, { ...compareFilter, value: compareFilter.compareValue ?? '' }];
      const i1 = computeImpact(list1);
      const i2 = computeImpact(list2);
      return [
        buildDailySeries(filterPages(pages, list1), from, to, i1.mult, i1.posOffset),
        buildDailySeries(filterPages(pages, list2), from, to, i2.mult, i2.posOffset),
      ];
    }
    if (dateCompare) {
      const impact = computeImpact(normalFilters);
      const p = filterPages(pages, normalFilters);
      const prevFrom = addDays(today, -(2 * days - 1));
      return [
        buildDailySeries(p, from, to, impact.mult, impact.posOffset),
        buildDailySeries(p, prevFrom, from, impact.mult, impact.posOffset),
      ];
    }
    const impact = computeImpact(normalFilters);
    return [buildDailySeries(filterPages(pages, normalFilters), from, to, impact.mult, impact.posOffset), []];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, filters, searchType, days, dateCompare, from, to, today]);

  const primary = useMemo(() => (grouping === 'week' ? weeklyGroupSeries(primaryDaily) : primaryDaily), [primaryDaily, grouping]);
  const compare = useMemo(() => (grouping === 'week' ? weeklyGroupSeries(compareDaily) : compareDaily), [compareDaily, grouping]);

  const compareLabels: [string, string] | undefined = useMemo(() => {
    if (compareFilter) return [compareFilter.value, compareFilter.compareValue ?? ''];
    if (dateCompare) {
      const words = DATE_PRESETS.find((p) => Number(p.value) === days)?.words ?? `${days} days`;
      return [`Last ${words}`, `Previous ${words}`];
    }
    return undefined;
  }, [compareFilter, dateCompare, days]);

  // real 90-day total clicks (to scale the demo dimensions proportionally)
  const real90Clicks = useMemo(() => buildDailySeries(pages, addDays(today, -89), addDays(today, 1)).reduce((s, d) => s + d.clicks, 0), [pages, today]);

  // ----- table rows -----
  const rowsAll = useMemo((): TableRow[] => {
    const tab = activeTableTab;
    const mult = SEARCH_TYPE_MULTIPLIERS[searchType] || 1;
    const effDays = primaryDaily.length || days;

    const activeQueryFilter = filters.find((f) => f.dimension === 'query');
    const activePageFilter = filters.find((f) => f.dimension === 'page');
    const activeCountryFilter = filters.find((f) => f.dimension === 'country');
    const activeDeviceFilter = filters.find((f) => f.dimension === 'device');

    let subScale = 1;
    if (tab !== 'devices' && activeDeviceFilter) {
      subScale *= activeDeviceFilter.value === 'Mobile' ? 0.69 : activeDeviceFilter.value === 'Desktop' ? 0.27 : 0.04;
    }
    if (tab !== 'countries' && activeCountryFilter) {
      subScale *= activeCountryFilter.value === 'Iran' ? 0.82 : 0.06;
    }

    if (tab === 'dates') {
      return [...primary].reverse().map((d) => ({
        name: d.fullDate, clicks: d.clicks, impressions: d.impressions, ctr: d.ctr, position: d.position,
      }));
    }

    if (tab === 'queries') {
      // real queries aggregated over the (query/page-filtered) page set
      const pgs = filterPages(pages, normalFilters);
      const map = new Map<string, { clicks: number; impressions: number; wp: number; wi: number }>();
      for (const p of pgs) {
        for (const q of p.queries) {
          const ex = map.get(q.q) ?? { clicks: 0, impressions: 0, wp: 0, wi: 0 };
          ex.clicks += q.clicks; ex.impressions += q.impressions;
          ex.wp += q.position * q.impressions; ex.wi += q.impressions;
          map.set(q.q, ex);
        }
      }
      let rows: TableRow[] = [...map.entries()].map(([name, v]) => {
        const c = Math.max(1, Math.round(v.clicks * mult * (effDays / 28) * subScale));
        const imp = Math.max(5, Math.round(v.impressions * mult * (effDays / 28) * subScale));
        return {
          name,
          clicks: c,
          impressions: imp,
          ctr: Number(((c / imp) * 100).toFixed(1)),
          position: v.wi > 0 ? Number((v.wp / v.wi).toFixed(1)) : null,
        };
      });
      if (activeQueryFilter) {
        rows = rows.filter((r) => {
          const n = r.name.toLowerCase();
          const v = activeQueryFilter.value.toLowerCase();
          if (activeQueryFilter.condition === 'exact') return n === v;
          if (activeQueryFilter.condition === 'not_contains') return !n.includes(v);
          return n.includes(v);
        });
      }
      return rows;
    }

    if (tab === 'pages') {
      const pgs = filterPages(pages, normalFilters);
      let rows: TableRow[] = pgs.map((p) => {
        let c = 0, imp = 0, wp = 0, wi = 0;
        for (const x of p.daily) {
          if (x.d >= from && x.d < to) {
            c += x.c; imp += x.i;
            if (x.p != null && x.i > 0) { wp += x.p * x.i; wi += x.i; }
          }
        }
        const cc = Math.max(1, Math.round(c * mult * subScale));
        const ii = Math.max(5, Math.round(imp * mult * subScale));
        return {
          name: p.url,
          clicks: cc,
          impressions: ii,
          ctr: Number(((cc / ii) * 100).toFixed(1)),
          position: wi > 0 ? Number((wp / wi).toFixed(1)) : null,
        };
      });
      if (activePageFilter) {
        rows = rows.filter((r) => {
          const n = r.name.toLowerCase();
          const v = activePageFilter.value.toLowerCase();
          if (activePageFilter.condition === 'exact') return n === v;
          if (activePageFilter.condition === 'not_contains') return !n.includes(v);
          return n.includes(v);
        });
      }
      return rows;
    }

    // countries / devices / appearance — reference dataset scaled to real traffic
    const items = MASTER_DEMO[tab];
    const masterScale = real90Clicks / 48200;
    let rows: TableRow[] = items.map((item) => {
      const c = Math.max(1, Math.round(item.clicks * masterScale * mult * (effDays / 90) * subScale));
      const imp = Math.max(5, Math.round(item.impressions * masterScale * mult * (effDays / 90) * subScale));
      return {
        name: item.name,
        clicks: c,
        impressions: imp,
        ctr: Number(((c / imp) * 100).toFixed(1)),
        position: item.position,
      };
    });
    if (tab === 'countries' && activeCountryFilter) rows = rows.filter((r) => r.name === activeCountryFilter.value);
    if (tab === 'devices' && activeDeviceFilter) rows = rows.filter((r) => r.name === activeDeviceFilter.value);
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, filters, normalFilters, activeTableTab, searchType, from, to, days, primary, primaryDaily, real90Clicks]);

  // inline table filter bar
  const rowsFiltered = useMemo(() => {
    const filterVal = tableFilterInput.trim().toLowerCase();
    if (!filterVal) return rowsAll;
    return rowsAll.filter((r) => {
      if (tableFilterField === 'name') return r.name.toLowerCase().includes(filterVal);
      const num = parseFloat(filterVal);
      if (Number.isNaN(num)) return true;
      if (tableFilterField === 'clicks') return r.clicks > num;
      if (tableFilterField === 'impressions') return r.impressions > num;
      if (tableFilterField === 'position') return (r.position ?? 99) < num;
      return true;
    });
  }, [rowsAll, tableFilterField, tableFilterInput]);

  const rowsSorted = useMemo(() => {
    const arr = [...rowsFiltered];
    arr.sort((a, b) => {
      const av = sortBy === 'position' ? (a.position ?? 99) : a[sortBy];
      const bv = sortBy === 'position' ? (b.position ?? 99) : b[sortBy];
      const diff = av - bv;
      return sortDir === 'desc' ? -diff : diff;
    });
    return arr;
  }, [rowsFiltered, sortBy, sortDir]);

  // صفحه فعلی جدول — با تغییر تب/فیلتر/مرتب‌سازی به صفحه اول برمی‌گردد
  const totalRows = rowsSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / TABLE_PAGE_SIZE));
  const safePage = Math.min(tablePage, totalPages - 1);
  const rowsPage = useMemo(
    () => rowsSorted.slice(safePage * TABLE_PAGE_SIZE, (safePage + 1) * TABLE_PAGE_SIZE),
    [rowsSorted, safePage]
  );
  const rangeFrom = totalRows === 0 ? 0 : safePage * TABLE_PAGE_SIZE + 1;
  const rangeTo = Math.min(totalRows, (safePage + 1) * TABLE_PAGE_SIZE);

  useEffect(() => { setTablePage(0); }, [activeTableTab, sortBy, sortDir, filters, searchType, days, tableFilterInput]);

  const gotoTablePage = (p: number) => {
    const next = Math.max(0, Math.min(totalPages - 1, p));
    setTablePage(next);
    if (next !== safePage) {
      // جدول را به دید کاربر برگردانیم تا ۱۰۰ ردیف بعدی را از ابتدا ببیند
      requestAnimationFrame(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };

  // ----- interactions -----
  const toggleMetric = (m: GSMetric) => {
    setVisible((v) => (v.includes(m) ? v.filter((x) => x !== m) : [...v, m]));
  };

  const removeFilter = (id: string) => setFilters((fs) => fs.filter((f) => f.id !== id));

  const clearAllFilters = () => {
    setFilters([]);
    setDateCompare(false);
    setDateLabel(`Last ${days === 90 ? '3 months' : days === 180 ? '6 months' : days === 365 ? '12 months' : days + ' days'}`);
  };

  const openFilterModal = (dimension: FilterDimension, existing?: FilterItem) => {
    setNewOpen(false);
    const isCat = CATEGORICAL.includes(dimension);
    const opts = OPTIONS_MAP[dimension] ?? [];
    setFm({
      dimension,
      mode: existing?.isCompare ? 'compare' : 'filter',
      editingId: existing?.id ?? null,
      condition: existing?.condition ?? (isCat ? 'exact' : 'contains'),
      value: existing?.value ?? (isCat ? opts[0] ?? '' : ''),
      cmp1: existing?.value ?? (isCat ? opts[0] ?? '' : ''),
      cmp2: existing?.compareValue ?? (isCat ? opts[1] ?? opts[0] ?? '' : ''),
    });
  };

  const applyFilterModal = () => {
    if (!fm) return;
    const isCat = CATEGORICAL.includes(fm.dimension);
    if (fm.mode === 'compare') {
      const v1 = isCat ? fm.cmp1 : fm.cmp1.trim();
      const v2 = isCat ? fm.cmp2 : fm.cmp2.trim();
      if (!v1 || !v2) {
        showToast('Please enter both values to compare.');
        return;
      }
      // Only one comparison can be active at a time in GSC
      setDateCompare(false);
      setFilters((fs) => [
        ...fs.filter((f) => !f.isCompare && f.id !== fm.editingId),
        { id: 'f-' + Date.now(), dimension: fm.dimension, condition: fm.condition, value: v1, isCompare: true, compareValue: v2 },
      ]);
    } else {
      const v1 = isCat ? fm.value : fm.value.trim();
      if (!v1) {
        showToast('Please enter a filter value.');
        return;
      }
      setFilters((fs) => [
        ...fs.filter((f) => f.id !== fm.editingId),
        { id: 'f-' + Date.now(), dimension: fm.dimension, condition: fm.condition, value: v1, isCompare: false },
      ]);
    }
    setFm(null);
  };

  const applyDateModal = () => {
    if (!dm) return;
    const preset = DATE_PRESETS.find((p) => p.value === (dm.mode === 'filter' ? dm.preset : dm.cmpPreset)) ?? DATE_PRESETS[2];
    setDays(Number(preset.value));
    if (dm.mode === 'filter') {
      setDateCompare(false);
      setDateLabel(preset.label);
    } else {
      setDateCompare(true);
      setFilters((fs) => fs.filter((f) => !f.isCompare));
      setDateLabel(`${preset.label} vs previous period`);
    }
    setDm(null);
  };

  const applySearchTypeModal = () => {
    if (stm) setSearchType(stm);
    setStm(null);
  };

  const sortTable = (column: 'clicks' | 'impressions' | 'ctr' | 'position') => {
    if (sortBy === column) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(column);
      setSortDir(column === 'position' ? 'asc' : 'desc');
    }
  };

  const handleTableRowClick = (dimension: TableTab, value: string) => {
    if (dimension === 'dates') {
      showToast(`Inspecting metrics for ${value}`);
      return;
    }
    const dimMap: Record<string, FilterDimension> = {
      queries: 'query', pages: 'page', countries: 'country', devices: 'device', appearance: 'appearance',
    };
    const filterDim = dimMap[dimension] ?? 'query';
    setFilters((fs) => [
      ...fs.filter((f) => f.dimension !== filterDim),
      { id: 'f-' + Date.now(), dimension: filterDim, condition: 'exact', value, isCompare: false },
    ]);
    if (filterDim === 'query' && activeTableTab === 'queries') setActiveTableTab('pages');
    else if (filterDim === 'page' && activeTableTab === 'pages') setActiveTableTab('queries');
  };

  const exportCSV = () => {
    const headers = ['Date,Clicks,Impressions,CTR,Position'];
    const lines = primary.map((d) => `"${d.fullDate}",${d.clicks},${d.impressions},${d.ctr}%,${d.position ?? ''}`);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...lines].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `gsc-performance-${searchType.toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported performance data to CSV.');
  };

  const lastUpdatedLabel = useMemo(() => {
    if (!lastSync) return '4 hours ago';
    const diffH = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(lastSync + 'T00:00:00Z')) / 3600000) + 4;
    if (diffH < 24) return `${Math.max(1, diffH)} hours ago`;
    return `${Math.round(diffH / 24)} days ago`;
  }, [lastSync, today]);

  const colTitle = TAB_META.find((t) => t.key === activeTableTab)?.colTitle ?? 'Top queries';
  const isCategoricalDim = fm ? CATEGORICAL.includes(fm.dimension) : false;
  const labelWord = fm?.dimension === 'query' ? 'Queries' : 'URLs';

  return (
    <div className="gsc-module space-y-4" dir="ltr">
      {/* GSC Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div className="flex items-center gap-3">
          <h1 className="text-[22px] font-normal text-[#202124] tracking-tight">Performance</h1>
          <span className="text-xs px-2 py-0.5 rounded bg-[#e8eaed] text-[#5f6368] font-medium">Search results</span>
        </div>
        <div className="flex items-center gap-4 self-end sm:self-auto">
          <span className="text-xs text-[#5f6368] flex items-center gap-1.5">
            <span>Last updated: {lastUpdatedLabel}</span>
            <span className="group relative cursor-help">
              <HelpCircle className="w-3.5 h-3.5 text-[#5f6368]" />
              <span className="pointer-events-none hidden group-hover:block absolute right-0 top-5 w-60 p-2.5 bg-[#202124] text-white text-[11px] rounded shadow-lg z-40 leading-relaxed">
                Data in Search Console is typically delayed by a few hours. Fresh data is available for recent dates.
              </span>
            </span>
          </span>
          <button
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1a73e8] hover:bg-blue-50 rounded transition tracking-wide uppercase"
          >
            <Download className="w-4 h-4" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Top Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setStm(searchType)} className="gsc-chip">
          <span>Search type: <strong className="font-medium text-[#202124]">{searchType}</strong></span>
          <Pencil className="w-3 h-3 text-[#5f6368] ml-0.5" />
        </button>

        <button onClick={() => setDm({ mode: dateCompare ? 'compare' : 'filter', preset: String(days), cmpPreset: String(Math.min(days, 90)) })} className="gsc-chip">
          <span>Date: <strong className="font-medium text-[#202124]">{dateLabel}</strong></span>
          <Pencil className="w-3 h-3 text-[#5f6368] ml-0.5" />
        </button>

        {/* Dynamic Active Filter Chips */}
        {filters.map((f) => {
          const prefix = !f.isCompare && f.condition === 'not_contains' ? 'not ' : '';
          return (
            <div
              key={f.id}
              onClick={() => openFilterModal(f.dimension, f)}
              className="gsc-chip active-filter"
              title="Click to edit filter"
            >
              <span>
                {DIM_LABELS[f.dimension]}: {prefix}<strong className="font-medium persian-text">{f.value}</strong>
                {f.isCompare && <> vs <strong className="font-medium persian-text">{f.compareValue}</strong></>}
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); removeFilter(f.id); }}
                className="hover:bg-blue-200/80 rounded-full p-0.5 ml-0.5 transition"
                title="Remove filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}

        {/* + New Filter */}
        <div className="relative gsc-new-wrap">
          <button
            onClick={() => setNewOpen((o) => !o)}
            className="gsc-chip text-[#1a73e8] border-[#dadce0] hover:bg-blue-50/70"
          >
            <Plus className="w-4 h-4 text-[#1a73e8]" />
            <span className="text-[#1a73e8] font-medium">New</span>
          </button>
          {newOpen && (
            <div className="absolute left-0 mt-1.5 w-52 bg-white rounded-lg shadow-lg border border-[#dadce0] py-1.5 z-30 text-sm">
              <button onClick={() => openFilterModal('query')} className="w-full text-left px-4 py-2 hover:bg-[#f1f3f4] flex items-center gap-3 text-[#3c4043]">
                <Search className="w-4 h-4 text-[#5f6368]" />
                <span>Query...</span>
              </button>
              <button onClick={() => openFilterModal('page')} className="w-full text-left px-4 py-2 hover:bg-[#f1f3f4] flex items-center gap-3 text-[#3c4043]">
                <FileText className="w-4 h-4 text-[#5f6368]" />
                <span>Page...</span>
              </button>
              <button onClick={() => openFilterModal('country')} className="w-full text-left px-4 py-2 hover:bg-[#f1f3f4] flex items-center gap-3 text-[#3c4043]">
                <Globe className="w-4 h-4 text-[#5f6368]" />
                <span>Country...</span>
              </button>
              <button onClick={() => openFilterModal('device')} className="w-full text-left px-4 py-2 hover:bg-[#f1f3f4] flex items-center gap-3 text-[#3c4043]">
                <Smartphone className="w-4 h-4 text-[#5f6368]" />
                <span>Device...</span>
              </button>
              <div className="my-1 border-t border-[#e8eaed]" />
              <button onClick={() => openFilterModal('appearance')} className="w-full text-left px-4 py-2 hover:bg-[#f1f3f4] flex items-center gap-3 text-[#3c4043]">
                <Sparkles className="w-4 h-4 text-[#5f6368]" />
                <span>Search appearance...</span>
              </button>
            </div>
          )}
        </div>

        {/* Clear all filters */}
        {(filters.length > 0 || dateCompare) && (
          <button
            onClick={clearAllFilters}
            className="text-xs font-medium text-[#5f6368] hover:text-[#202124] px-2 py-1 rounded hover:bg-[#e8eaed]/60 transition"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Main Performance Chart Card */}
      <div className="gsc-card overflow-hidden">
        <GscChartCard
          series={primary}
          compareSeries={compare}
          visible={visible}
          onToggleMetric={toggleMetric}
          grouping={grouping}
          onSetGrouping={setGrouping}
          annotations={annotations}
          showAnnotations
          onAnnotationClick={onAnnotationClick}
          height={315}
          onNotify={showToast}
          compareLabels={compareLabels}
        />
      </div>

      {/* Bottom Dimensions Data Table */}
      <div className="gsc-card overflow-hidden">
        {/* Dimension Tabs + Table Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#dadce0] bg-white">
          <div className="flex overflow-x-auto text-xs sm:text-[13px] font-medium text-[#5f6368]">
            {TAB_META.map((t) => (
              <button
                key={t.key}
                onClick={() => setActiveTableTab(t.key)}
                className={cx(
                  'px-5 py-3.5 border-b-2 uppercase tracking-wider whitespace-nowrap transition-colors',
                  activeTableTab === t.key
                    ? 'border-[#1a73e8] text-[#1a73e8]'
                    : 'border-transparent hover:text-[#202124]',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="px-3 py-2 sm:py-0 flex items-center justify-end border-t sm:border-t-0 border-[#e8eaed]">
            <button
              onClick={() => setTableFilterOpen((o) => !o)}
              className={cx('p-2 rounded-full text-[#5f6368] transition flex items-center gap-1.5 text-xs', tableFilterOpen ? 'bg-[#f1f3f4]' : 'hover:bg-[#f1f3f4]')}
              title="Filter rows"
            >
              <ListFilter className="w-4 h-4" />
              <span className="sm:hidden">Filter rows</span>
            </button>
          </div>
        </div>

        {/* Collapsible Table Row Filter Input Bar */}
        {tableFilterOpen && (
          <div className="px-4 py-2.5 bg-[#f8f9fa] border-b border-[#dadce0] flex flex-wrap items-center gap-2 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#5f6368]" />
            <select
              value={tableFilterField}
              onChange={(e) => setTableFilterField(e.target.value as typeof tableFilterField)}
              className="bg-white border border-[#dadce0] rounded px-2 py-1 text-[#3c4043] focus:outline-none focus:border-[#1a73e8]"
            >
              <option value="name">Top text</option>
              <option value="clicks">Clicks &gt;</option>
              <option value="impressions">Impressions &gt;</option>
              <option value="position">Position &lt;</option>
            </select>
            <input
              type="text"
              value={tableFilterInput}
              onChange={(e) => setTableFilterInput(e.target.value)}
              placeholder="Filter table rows..."
              className="bg-white border border-[#dadce0] rounded px-2.5 py-1 text-[#202124] w-56 focus:outline-none focus:border-[#1a73e8]"
            />
            <button
              onClick={() => { setTableFilterInput(''); setTableFilterOpen(false); }}
              className="text-[#5f6368] hover:text-[#202124] ml-auto p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Data Table — GSC pagination: max 100 rows per page + show-more preview of 7 rows */}
        <div ref={tableRef}>
          <ShowMore
            collapsedHeight={352}
            fadeTo="#ffffff"
            moreLabel="نمایش بیشتر"
            lessLabel="نمایش کمتر"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#dadce0] text-[#5f6368] bg-white select-none">
                    <th className="py-3 px-5 font-medium">{colTitle}</th>
                    {(['clicks', 'impressions', 'ctr', 'position'] as const).map((col) => (
                      <th
                        key={col}
                        onClick={() => sortTable(col)}
                        className={cx('py-3 font-medium text-right cursor-pointer hover:text-[#202124] transition', col === 'position' ? 'px-5' : 'px-4')}
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          <span className={cx('text-[#1a73e8]', sortBy !== col && 'hidden')}>
                            {sortDir === 'desc' ? '↓' : '↑'}
                          </span>
                          <span>{col === 'clicks' ? 'Clicks' : col === 'impressions' ? 'Impressions' : col === 'ctr' ? 'CTR' : 'Position'}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8eaed] text-[#202124]">
                  {rowsPage.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#5f6368] text-sm">No data available for the selected filters.</td>
                    </tr>
                  )}
                  {rowsPage.map((row) => (
                    <tr
                      key={row.name}
                      onClick={() => handleTableRowClick(activeTableTab, row.name)}
                      className="hover:bg-[#f1f3f4]/80 transition cursor-pointer group"
                    >
                      <td className="py-3 px-5 font-normal text-[#202124] group-hover:text-[#1a73e8] truncate max-w-[220px] sm:max-w-md persian-text">{row.name}</td>
                      <td className="py-3 px-4 text-right text-[#4285f4] font-medium">{formatExactNumber(row.clicks)}</td>
                      <td className="py-3 px-4 text-right text-[#5e35b1] font-medium">{formatExactNumber(row.impressions)}</td>
                      <td className="py-3 px-4 text-right text-[#5f6368]">{row.ctr.toFixed(1)}%</td>
                      <td className="py-3 px-5 text-right text-[#5f6368]">{row.position != null ? row.position.toFixed(1) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ShowMore>
        </div>

        {/* Pagination Footer — exact GSC: range + next/previous 100 rows */}
        <div className="px-5 py-2.5 border-t border-[#dadce0] flex items-center justify-between text-xs text-[#5f6368] bg-white">
          <span className="text-[11px] text-[#5f6368] hidden sm:inline">
            {totalRows > TABLE_PAGE_SIZE ? 'Showing up to 100 rows — use the arrows for the next 100.' : 'Tip: Click any row to filter the chart and report by that item.'}
          </span>
          <div className="flex items-center gap-3 ms-auto" dir="ltr">
            <button
              onClick={() => gotoTablePage(safePage - 1)}
              disabled={safePage === 0}
              title="Previous 100 rows"
              aria-label="Previous 100 rows"
              className={cx('p-1.5 rounded-full transition', safePage === 0 ? 'text-[#dadce0] cursor-default' : 'text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124]')}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="tabular-nums text-[#3c4043] font-medium min-w-[90px] text-center">
              {rangeFrom}–{rangeTo} of {totalRows}
            </span>
            <button
              onClick={() => gotoTablePage(safePage + 1)}
              disabled={safePage >= totalPages - 1}
              title="Next 100 rows"
              aria-label="Next 100 rows"
              className={cx('p-1.5 rounded-full transition', safePage >= totalPages - 1 ? 'text-[#dadce0] cursor-default' : 'text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124]')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* GSC INTERACTIVE MODALS                                                */}
      {/* ===================================================================== */}

      {/* 1. Filter / Compare Modal */}
      {fm && (
        <div className="fixed inset-0 modal-backdrop z-50 flex items-center justify-center p-4" onClick={() => setFm(null)}>
          <div className="bg-white rounded-lg shadow-xl border border-[#dadce0] w-full max-w-md overflow-hidden animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 pt-5 pb-0 border-b border-[#dadce0]">
              <h3 className="text-lg font-normal text-[#202124] mb-4">{DIM_LABELS[fm.dimension]}</h3>
              <div className="flex gap-6 text-xs font-medium uppercase tracking-wider">
                <button
                  onClick={() => setFm({ ...fm, mode: 'filter' })}
                  className={cx('pb-3 border-b-2', fm.mode === 'filter' ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-[#5f6368] hover:text-[#202124]')}
                >
                  Filter
                </button>
                <button
                  onClick={() => setFm({ ...fm, mode: 'compare' })}
                  className={cx('pb-3 border-b-2', fm.mode === 'compare' ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-[#5f6368] hover:text-[#202124]')}
                >
                  Compare
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm">
              {/* Single Filter Mode */}
              {fm.mode === 'filter' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-[#5f6368] mb-1.5">Condition</label>
                    <select
                      value={fm.condition}
                      onChange={(e) => setFm({ ...fm, condition: e.target.value as FilterItem['condition'] })}
                      className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] bg-white focus:outline-none focus:border-[#1a73e8]"
                    >
                      {isCategoricalDim ? (
                        <>
                          <option value="exact">Equals</option>
                          <option value="not_contains">Not equals</option>
                        </>
                      ) : (
                        <>
                          <option value="contains">{labelWord} containing</option>
                          <option value="not_contains">{labelWord} not containing</option>
                          <option value="exact">Exact {fm.dimension}</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#5f6368] mb-1.5">Value</label>
                    {isCategoricalDim ? (
                      <select
                        value={fm.value}
                        onChange={(e) => setFm({ ...fm, value: e.target.value })}
                        className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] bg-white focus:outline-none focus:border-[#1a73e8]"
                      >
                        {(OPTIONS_MAP[fm.dimension] ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={fm.value}
                        onChange={(e) => setFm({ ...fm, value: e.target.value })}
                        placeholder={fm.dimension === 'query' ? 'e.g. سئو' : 'e.g. /blog/seo-guide'}
                        className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                      />
                    )}
                  </div>
                </div>
              ) : (
                /* Compare Mode */
                <div className="space-y-4">
                  <p className="text-xs text-[#5f6368]">Compare two items directly on the performance chart.</p>
                  <div>
                    <label className="block text-xs text-[#5f6368] mb-1">First item (Solid line)</label>
                    {isCategoricalDim ? (
                      <select
                        value={fm.cmp1}
                        onChange={(e) => setFm({ ...fm, cmp1: e.target.value })}
                        className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] bg-white focus:outline-none focus:border-[#1a73e8]"
                      >
                        {(OPTIONS_MAP[fm.dimension] ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={fm.cmp1}
                        onChange={(e) => setFm({ ...fm, cmp1: e.target.value })}
                        placeholder={fm.dimension === 'query' ? 'e.g. سئو' : 'e.g. /blog/seo-guide'}
                        className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-[#5f6368] mb-1">Second item (Dashed line)</label>
                    {isCategoricalDim ? (
                      <select
                        value={fm.cmp2}
                        onChange={(e) => setFm({ ...fm, cmp2: e.target.value })}
                        className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] bg-white focus:outline-none focus:border-[#1a73e8]"
                      >
                        {(OPTIONS_MAP[fm.dimension] ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={fm.cmp2}
                        onChange={(e) => setFm({ ...fm, cmp2: e.target.value })}
                        placeholder={fm.dimension === 'query' ? 'e.g. گوگل' : 'e.g. /tools/search-console'}
                        className="w-full border border-[#dadce0] rounded px-3 py-2 text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-[#f8f9fa] border-t border-[#dadce0] flex justify-end gap-2">
              <button onClick={() => setFm(null)} className="px-4 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-blue-50 rounded transition">Cancel</button>
              <button onClick={applyFilterModal} className="px-5 py-1.5 text-sm font-medium bg-[#1a73e8] text-white hover:bg-[#1557b0] rounded shadow-sm transition">Apply</button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Date Range Modal */}
      {dm && (
        <div className="fixed inset-0 modal-backdrop z-50 flex items-center justify-center p-4" onClick={() => setDm(null)}>
          <div className="bg-white rounded-lg shadow-xl border border-[#dadce0] w-full max-w-md overflow-hidden animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 pt-5 pb-0 border-b border-[#dadce0]">
              <h3 className="text-lg font-normal text-[#202124] mb-4">Date range</h3>
              <div className="flex gap-6 text-xs font-medium uppercase tracking-wider">
                <button
                  onClick={() => setDm({ ...dm, mode: 'filter' })}
                  className={cx('pb-3 border-b-2', dm.mode === 'filter' ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-[#5f6368] hover:text-[#202124]')}
                >
                  Filter
                </button>
                <button
                  onClick={() => setDm({ ...dm, mode: 'compare' })}
                  className={cx('pb-3 border-b-2', dm.mode === 'compare' ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-[#5f6368] hover:text-[#202124]')}
                >
                  Compare
                </button>
              </div>
            </div>

            <div className="p-6 space-y-3 text-sm">
              {dm.mode === 'filter' ? (
                <div className="space-y-2">
                  {DATE_PRESETS.map((p) => (
                    <label key={p.value} className="flex items-center gap-3 p-2 rounded hover:bg-[#f1f3f4] cursor-pointer">
                      <input
                        type="radio"
                        name="datePreset"
                        value={p.value}
                        checked={dm.preset === p.value}
                        onChange={() => setDm({ ...dm, preset: p.value })}
                        className="accent-[#1a73e8]"
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {DATE_PRESETS.filter((p) => ['7', '28', '90'].includes(p.value)).map((p) => (
                    <label key={p.value} className="flex items-center gap-3 p-2 rounded hover:bg-[#f1f3f4] cursor-pointer">
                      <input
                        type="radio"
                        name="dateComparePreset"
                        value={p.value}
                        checked={dm.cmpPreset === p.value}
                        onChange={() => setDm({ ...dm, cmpPreset: p.value })}
                        className="accent-[#1a73e8]"
                      />
                      <span>Compare {p.label.toLowerCase()} to previous period</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-[#f8f9fa] border-t border-[#dadce0] flex justify-end gap-2">
              <button onClick={() => setDm(null)} className="px-4 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-blue-50 rounded transition">Cancel</button>
              <button onClick={applyDateModal} className="px-5 py-1.5 text-sm font-medium bg-[#1a73e8] text-white hover:bg-[#1557b0] rounded shadow-sm transition">Apply</button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Search Type Modal */}
      {stm !== null && (
        <div className="fixed inset-0 modal-backdrop z-50 flex items-center justify-center p-4" onClick={() => setStm(null)}>
          <div className="bg-white rounded-lg shadow-xl border border-[#dadce0] w-full max-w-sm overflow-hidden animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 pt-5 pb-3 border-b border-[#dadce0]">
              <h3 className="text-lg font-normal text-[#202124]">Search type</h3>
            </div>
            <div className="p-4 space-y-1 text-sm">
              {['Web', 'Image', 'Video', 'News'].map((t) => (
                <label key={t} className="flex items-center gap-3 p-2.5 rounded hover:bg-[#f1f3f4] cursor-pointer">
                  <input
                    type="radio"
                    name="searchTypeRadio"
                    value={t}
                    checked={stm === t}
                    onChange={() => setStm(t)}
                    className="accent-[#1a73e8]"
                  />
                  <span>{t}</span>
                </label>
              ))}
            </div>
            <div className="px-6 py-3.5 bg-[#f8f9fa] border-t border-[#dadce0] flex justify-end gap-2">
              <button onClick={() => setStm(null)} className="px-4 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-blue-50 rounded transition">Cancel</button>
              <button onClick={applySearchTypeModal} className="px-5 py-1.5 text-sm font-medium bg-[#1a73e8] text-white hover:bg-[#1557b0] rounded shadow-sm transition">Apply</button>
            </div>
          </div>
        </div>
      )}

      {/* Snackbar Toast */}
      {toast && (
        <div className="fixed bottom-5 left-5 bg-[#323232] text-white text-xs sm:text-sm px-4 py-3 rounded shadow-lg z-50 flex items-center gap-2.5 animate-fade-up">
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
