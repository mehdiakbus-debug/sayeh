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
  | 'task';      // ثبت خودکار تسک (تأیید نتیجه)

export type Annotation = {
  id: string;
  scope: 'site' | 'page';
  pageUrl?: string;
  date: string; // ISO
  category: AnnotationCategory;
  note: string;
  source: 'user' | 'wp' | 'task';
  taskRef?: string;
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

export type MetricSnapshot = { clicks: number; impressions: number; ctr: number; position: number | null };

export type VerifyReport = {
  checkedAt: string;
  verdict: 'success' | 'partial' | 'fail';
  before: MetricSnapshot;
  after: MetricSnapshot;
  controlDelta: number; // site delta % in the same window
  note?: string;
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
  source: 'alert' | 'page' | 'manual' | 'smart';
  alertRef?: string;
  verifyReport?: VerifyReport;
};

export type WpTaxonomy = {
  type: 'category' | 'tag' | 'author' | 'posttype';
  name: string;
  count: number;
  syncedGroup?: string;
};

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
