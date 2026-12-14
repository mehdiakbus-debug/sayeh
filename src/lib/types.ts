// ---------- Domain types for SEOYar (سئویار) ----------

export type Daily = {
  d: string; // ISO date yyyy-mm-dd
  c: number; // clicks
  i: number; // impressions
  p: number | null; // avg position (null = no impressions)
};

export type QueryStat = {
  q: string;
  clicks: number;
  impressions: number;
  position: number;
  money?: boolean;
};

export type PageKind = 'blog' | 'product' | 'landing' | 'category' | 'news' | 'guide' | 'service';

export type WpMeta = {
  postId: number;
  status: 'publish' | 'draft' | 'deleted';
  taxonomies: string[]; // e.g. ["تکنولوژی", "لپ‌تاپ"]
  lastModified: string;
  yoast?: {
    title: string;
    description: string;
    canonical: string;
    noindex: boolean;
    schema: boolean;
  };
};

export type Page = {
  url: string;
  title: string;
  kind: PageKind;
  daily: Daily[];
  queries: QueryStat[];
  wp?: WpMeta;
};

export type GroupKind = 'manual' | 'rule' | 'smart';

export type SmartType =
  | 'growing'     // صفحات در حال رشد
  | 'decaying'    // صفحات در حال افت (Content Decay)
  | 'potential'   // پتانسیل بالا: ایمپرشن بالا، CTR پایین، رتبه ۵-۱۵
  | 'striking'    // Striking Distance: نزدیک به صفحه اول
  | 'cannibal'    // کانیبالیزیشن
  | 'zombie'      // صفحات زامبی
  | 'new';        // صفحات جدید

export type Group = {
  id: string;
  name: string;
  kind: GroupKind;
  rule?: string; // contains pattern for rule-based
  smartType?: SmartType;
  pageIds: string[];
  createdAt: string;
  wpSynced?: boolean;
  color?: string;
  note?: string;
};

export type AnnotationCategory =
  | 'content'    // آپدیت محتوا
  | 'title'      // تغییر Title/Meta
  | 'technical'  // رفع مشکل تکنیکال
  | 'link'       // لینک‌سازی
  | 'google'     // آپدیت گوگل
  | 'uiux'       // تغییر UI/UX
  | 'wpauto'     // ثبت خودکار توسط وردپرس
  | 'task'       // ثبت خودکار تسک (تأیید نتیجه)
  | 'other';     // سایر — فعالیت دلخواه کاربر (توضیح آزاد)

export type Annotation = {
  id: string;
  scope: 'site' | 'page' | 'group';
  pageUrl?: string;
  groupId?: string; // وقتی scope=group — حاشیه‌نویسی روی کل یک گروه
  date: string; // ISO
  category: AnnotationCategory;
  note: string;
  source: 'user' | 'wp' | 'task';
  taskRef?: string;
  isMinor?: boolean;       // تغییرات کوچک — بدون Review و گزارش اثر
  includeInImpact?: boolean; // اگر false، در گزارش اثر لحاظ نمی‌شود
};

export type AlertType = 'drop_sudden' | 'decay' | 'deindex' | 'tech' | 'ctr' | 'money';
export type AlertSeverity = 'critical' | 'warning' | 'info';

export type Alert = {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  date: string;
  pageUrl?: string;
  groupRef?: string;
  dismissed?: boolean;
};

export type TaskStatus = 'todo' | 'doing' | 'done' | 'verified';
export type Priority = 'urgent' | 'high' | 'medium' | 'low';

export type TaskGoalMetric = 'clicks' | 'ctr' | 'position' | 'impressions';
export type TaskGoal = {
  metric: TaskGoalMetric;
  direction: 'up' | 'down';
  target: number; // واحد: کلیک/ایمپرشن عدد خام؛ CTR عدد بین ۰ و ۱؛ پوزیشن رتبه
  label?: string;
};

export type MetricSnapshot = { clicks: number; impressions: number; ctr: number; position: number | null };

export type VerifyVerdict = 'success' | 'partial' | 'fail' | 'unclear';

export type VerifyReport = {
  checkedAt: string;
  verdict: VerifyVerdict;
  before: MetricSnapshot;
  after: MetricSnapshot;
  controlDelta: number; // site delta % in the same window
  note?: string;
  // پرچم‌های موتور جدید (اختیاری — داده‌های seed قدیمی بدون این‌ها هم کار می‌کنند)
  adjustedLift?: number | null;
  incrementalClicks?: number | null;
  confidence?: 'high' | 'medium' | 'low' | 'none';
  progress?: number | null; // ۰ تا ۱+ — درصد طی‌شدن مسیر baseline → target
  goal?: TaskGoal;
  n?: number;
  skip?: number;
};

export type Task = {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
  createdAt: string;
  due?: string;
  doneAt?: string;
  pageUrl?: string;
  groupId?: string;
  queries?: string[];
  metrics?: MetricSnapshot; // snapshot at creation
  goal?: TaskGoal; // هدف قابل اندازه‌گیری — پیش‌فرض بر اساس منبع تسک
  source: 'alert' | 'page' | 'manual' | 'smart';
  alertRef?: string;
  verifyReport?: VerifyReport;
  doneNote?: string; // یادداشت اختیاری هنگام علامت‌زدن انجام‌شده
};

export type WpTaxonomy = {
  type: 'category' | 'tag' | 'author' | 'posttype';
  name: string;
  count: number;
  syncedGroup?: string;
};

// ---------- آستانه‌های قابل تنظیم (⚙️) — طبق مستند عملکردی، هیچ عددی hard-code نمی‌شود ----------
export type Thresholds = {
  // گروه‌های هوشمند
  growingMinClicks: number;       // ۲۰ — حداقل کلیک L28 برای «در حال رشد»
  growingMinPct: number;          // ۰٫۳ — حداقل Δ٪
  growingMinDeltaClicks: number;  // ۱۰ — حداقل Δclicks مطلق
  decayBaseClicks: number;        // ۳۰ — حداقل کلیک P28 در افت سریع
  decayPct: number;               // ۰٫۲۵ — حداقل افت درصدی
  decayMaturityDays: number;      // ۶۰ — صفحات جوان‌تر از این، مستثنا از افت
  decaySlope: number;             // ۰٫۲۵ رتبه/هفته
  decayR2: number;                // ۰٫۵
  decayRankDrop: number;          // ۳ رتبه — اختلاف ۳ هفته اول/آخر
  potentialMinImpr: number;       // ۳۰۰ — حداقل ایمپرشن L28
  potentialCtrFactor: number;     // ۰٫۷ — CTR < 0.7 × ExpectedCTR
  strikingMinImpr: number;        // ۵۰ — حداقل ایمپرشن کوئری هدف
  strikingPosMin: number;         // ۱۱
  strikingPosMax: number;         // ۲۰
  zombieMaxClicks: number;        // ۵ در ۶۰ روز
  zombieMinAgeDays: number;       // ۹۰ روز
  // آلارم‌ها
  suddenDropPct: number;          // ۰٫۲۰
  suddenBase: number;             // ۱۰۰ — حداقل کلیک دوره قبل
  suddenDeepPct: number;          // ۰٫۴۰ — مرز بحرانی
  ctrMinImpr: number;             // ۱۰۰۰
  ctrMaxCtr: number;              // ۰٫۰۱
  ctrMaxPos: number;              // ۱۰ — بدون این شرط صفحه‌های ۲ نویز می‌سازند
  // گزارش اثر و تأیید تسک
  impactDefaultN: number;         // ۱۴ روز
  impactDefaultSkip: number;      // ۰ روز
  verifyN: number;                // ۲۸ روز (چرخه تأیید تسک)
  verifySkip: number;             // ۲ روز
  noiseMinWindows: number;        // ۳ پنجره تاریخی برای محاسبه σ
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  growingMinClicks: 20,
  growingMinPct: 0.30,
  growingMinDeltaClicks: 10,
  decayBaseClicks: 30,
  decayPct: 0.25,
  decayMaturityDays: 60,
  decaySlope: 0.25,
  decayR2: 0.5,
  decayRankDrop: 3,
  potentialMinImpr: 300,
  potentialCtrFactor: 0.7,
  strikingMinImpr: 50,
  strikingPosMin: 11,
  strikingPosMax: 20,
  zombieMaxClicks: 5,
  zombieMinAgeDays: 90,
  suddenDropPct: 0.20,
  suddenBase: 100,
  suddenDeepPct: 0.40,
  ctrMinImpr: 1000,
  ctrMaxCtr: 0.01,
  ctrMaxPos: 10,
  impactDefaultN: 14,
  impactDefaultSkip: 0,
  verifyN: 28,
  verifySkip: 2,
  noiseMinWindows: 3,
};

export function getThresholds(project: { thresholds?: Partial<Thresholds> } | null | undefined): Thresholds {
  return { ...DEFAULT_THRESHOLDS, ...(project?.thresholds ?? {}) };
}

export type Project = {
  id: string;
  name: string;
  domain: string;
  kindLabel: string;
  pages: Page[];
  groups: Group[]; // manual + rule; smart are derived
  annotations: Annotation[];
  alerts: Alert[];
  tasks: Task[];
  thresholds?: Partial<Thresholds>; // ⚙️ قابل تغییر از تنظیمات — طبق مستند هیچ آستانه‌ای hard-code نیست
  gsc: { property: string; connected: true; lastSync: string };
  wp: {
    connected: boolean;
    site: string;
    lastSync: string;
    taxonomies: WpTaxonomy[];
    autoLog: { date: string; pageUrl: string; action: string; category: AnnotationCategory }[];
  };
};

export type AppState = {
  version: number;
  activeProjectId: string;
  period: 7 | 28 | 90;
  seededAt: string; // تاریخ ساخت داده دمو؛ اگر با امروز فرق کند، داده‌ها تازه‌سازی می‌شوند
  projects: Project[];
};

export const CATEGORY_LABEL: Record<AnnotationCategory, string> = {
  content: 'آپدیت محتوا',
  title: 'تغییر Title/Meta',
  technical: 'رفع تکنیکال',
  link: 'لینک‌سازی',
  google: 'آپدیت گوگل',
  uiux: 'تغییر UI/UX',
  wpauto: 'خودکار (وردپرس)',
  task: 'خودکار (تسک)',
  other: 'سایر',
};

export const CATEGORY_COLOR: Record<AnnotationCategory, string> = {
  content: '#2563eb',
  title: '#9333ea',
  technical: '#475569',
  link: '#0891b2',
  google: '#dc2626',
  uiux: '#db2777',
  wpauto: '#0d9488',
  task: '#d97706',
  other: '#5d4037',
};

export const SMART_META: Record<SmartType, { name: string; desc: string; color: string }> = {
  growing: { name: 'صفحات در حال رشد', desc: 'رشد کلیک در ۲۸ روز اخیر نسبت به دوره قبل', color: '#059669' },
  decaying: { name: 'صفحات در حال افت', desc: 'افت تدریجی رتبه و کلیک طی ۳ ماه (Content Decay)', color: '#dc2626' },
  potential: { name: 'پتانسیل بالا', desc: 'ایمپرشن بالا + CTR پایین + رتبه ۵ تا ۱۵؛ فرصت بهبود Title', color: '#7c3aed' },
  striking: { name: 'Striking Distance', desc: 'رتبه ۵ تا ۱۵؛ نزدیک به صفحه اول گوگل', color: '#0891b2' },
  cannibal: { name: 'کانیبالیزیشن', desc: 'کوئری‌هایی که بیش از یک لندینگ برای‌شان رتبه دارد', color: '#d97706' },
  zombie: { name: 'صفحات زامبی', desc: 'کمتر از ۵ کلیک در ۶۰ روز گذشته؛ کاندیدای حذف یا بازنویسی', color: '#64748b' },
  new: { name: 'صفحات جدید', desc: 'اولین داده در ۳۰ روز اخیر', color: '#0d9488' },
};

export const TASK_STATUS_META: Record<TaskStatus, { name: string }> = {
  todo: { name: 'در انتظار انجام' },
  doing: { name: 'در حال انجام' },
  done: { name: 'انجام‌شده (در انتظار گزارش)' },
  verified: { name: 'گزارش گرفته‌شده' },
};

export const PRIORITY_META: Record<Priority, { name: string; color: string }> = {
  urgent: { name: 'فوری', color: '#dc2626' },
  high: { name: 'بالا', color: '#ea580c' },
  medium: { name: 'متوسط', color: '#0891b2' },
  low: { name: 'کم', color: '#64748b' },
};
