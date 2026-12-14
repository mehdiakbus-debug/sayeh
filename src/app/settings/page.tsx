'use client';

import React, { useState } from 'react';
import { Check, Database, FileText, Gauge, Globe, Link2, Plug, RefreshCw, RotateCcw, Save, Table2, Undo2, User } from 'lucide-react';
import { useApp, useProject } from '@/lib/store';
import { faDate, faNum } from '@/lib/calc';
import { CATEGORY_COLOR, CATEGORY_LABEL, DEFAULT_THRESHOLDS, getThresholds } from '@/lib/types';
import type { Thresholds } from '@/lib/types';
import { Badge, Btn, Card, CardTitle, Loader, PageHeader, TableShell, Td, Th, Tr, cx, inputCls } from '@/components/ui';

export default function SettingsPage() {
  const { state, dispatch } = useApp();
  const project = useProject();
  const [resetting, setResetting] = useState(false);

  if (!state || !project) return <Loader />;

  const taxGroups = {
    category: 'دسته‌بندی‌ها',
    tag: 'برچسب‌ها',
    author: 'نویسندگان',
    posttype: 'انواع محتوا',
  } as const;

  return (
    <div>
      <PageHeader
        title="تنظیمات و اتصال‌ها"
        sub="منبع داده‌ها، سینک وردپرس و نگاشت فیلدها — خودکارسازی ورود داده و حذف کارهای دستی"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* GSC */}
        <Card>
          <CardTitle sub="منبع اصلی داده‌های کلیک، ایمپرشن و رتبه">
            <span className="flex items-center gap-2"><Database className="h-4 w-4 text-blue-600" /> Google Search Console</span>
          </CardTitle>
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-800"><Check className="h-4 w-4" /> متصل است</p>
              <p className="mt-1 font-mono text-[11px] text-emerald-700" dir="ltr">{project.gsc.property}</p>
            </div>
            <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600"><RefreshCw className="h-3 w-3" /> آخرین سینک: امروز ۰۶:۳۰</span>
          </div>
          <div className="mt-3 space-y-2 text-[11px] text-slate-500">
            <p className="flex items-center gap-1.5"><Link2 className="h-3.5 w-3.5" /> دسترسی‌ها: searchanalytics (readonly) · سرویس ۲۸ روزه محافظت‌شده</p>
            <p className="flex items-center gap-1.5"><Table2 className="h-3.5 w-3.5" /> بازه داده ذخیره‌شده: ۱۸۰ روز اخیر · روزانه به‌روز می‌شود</p>
          </div>
        </Card>

        {/* WordPress */}
        <Card>
          <CardTitle
            sub="سینک خودکار دسته‌بندی‌ها و ثبت خودکار Annotation ها"
            action={
              project.wp.connected
                ? <Badge tone="green"><Check className="h-3 w-3" /> متصل</Badge>
                : <Badge tone="red">غیرفعال</Badge>
            }
          >
            <span className="flex items-center gap-2"><Globe className="h-4 w-4 text-teal-600" /> اتصال وردپرس (پلاگین سئویار)</span>
          </CardTitle>

          {project.wp.connected ? (
            <>
              <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/40 p-3.5">
                <div>
                  <p className="text-sm font-bold text-teal-800">{project.wp.site}</p>
                  <p className="mt-0.5 text-[11px] text-teal-700">REST API + Application Password · آخرین سینک: امروز ۰۶:۴۵</p>
                </div>
                <span className="text-[10px] font-bold text-teal-600">هر ۶ ساعت</span>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-xs font-bold text-slate-700">تکسونومی‌های سینک‌شده</p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(taxGroups) as (keyof typeof taxGroups)[]).map((k) => (
                    <div key={k} className="rounded-xl border border-slate-200 p-3">
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                        {k === 'category' ? <Table2 className="h-3.5 w-3.5" /> : k === 'author' ? <User className="h-3.5 w-3.5" /> : k === 'posttype' ? <FileText className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                        {taxGroups[k]}
                      </p>
                      {project.wp.taxonomies.filter((t) => t.type === k).map((t) => (
                        <p key={t.name} className="flex items-center justify-between rounded-lg bg-slate-50 px-2 py-1 text-[10px] text-slate-600">
                          <span>{t.name} <span className="text-slate-400">({faNum(t.count)})</span></span>
                          {t.syncedGroup && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">گروه سینک‌شده</span>}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {/* auto annotation log */}
              <div className="mt-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Plug className="h-3.5 w-3.5 text-teal-600" />
                  لاگ ثبت خودکار Annotation (بدون نیاز به ثبت دستی سئوکار)
                </p>
                <div className="space-y-1.5">
                  {project.wp.autoLog.map((l, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                      <span className="inline-block h-2 w-2 shrink-0 rotate-45 rounded-[1px]" style={{ background: CATEGORY_COLOR[l.category] }} />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">
                        <b className="text-slate-800">{l.action}</b> — <span className="font-mono text-[10px] text-slate-400" dir="ltr">{l.pageUrl}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400">{faDate(l.date)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <p className="text-sm font-bold text-slate-600">اتصال وردپرس فعال نیست</p>
              <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-400">
                پلاگین سئویار را نصب کنید و Application Password بسازید؛ بعد از آن دسته‌بندی‌ها به‌صورت گروه سینک می‌شوند و هر تغییری که مدیر سایت بدهد (Title، آپدیت محتوا، noindex) خودکار در تاریخچه ثبت می‌شود.
              </p>
              <Btn size="sm" className="mt-3" variant="outline"><Plug className="h-3.5 w-3.5" /> اتصال با REST API</Btn>
            </div>
          )}
        </Card>
      </div>

      {/* ⚙️ آستانه‌ها — طبق مستند عملکردی: هر عدد پیش‌فرض (Threshold) در تنظیمات پروژه قابل تغییر است و در کد hard-code نمی‌شود */}
      <ThresholdsCard />

      {/* field mapping */}
      <Card className="mt-4">
        <CardTitle sub="فیلدهایی که از وردپرس و Yoast/Rank Math خوانده می‌شوند و به هر صفحه چسبیده‌اند">
          نگاشت فیلدها (URL ← Post)
        </CardTitle>
        <TableShell>
          <thead className="bg-slate-50/60">
            <tr>
              <Th>فیلد وردپرس / Yoast</Th>
              <Th>نمونه مقدار</Th>
              <Th>کاربرد در سئویار</Th>
            </tr>
          </thead>
          <tbody>
            {[
              ['URL → Post ID', '/blog/laptop-buying-guide → #1021', 'پیوند داده سرچ کنسول به پست'],
              ['دسته‌بندی / تگ / نویسنده', 'تکنولوژی، لپ‌تاپ — مهدی کریمی', 'ساخت خودکار گروه‌های سینک‌شده'],
              ['تاریخ انتشار / آخرین ویرایش', 'آخرین ویرایش: ' + (project.pages[0]?.wp ? faDate(project.pages[0].wp.lastModified) : '—'), 'تشخیص صفحات کهنه و گروه صفحات جدید'],
              ['Yoast Title / Description', 'راهنمای خرید لپ‌تاپ [کامل ۱۴۰۵] | ته‌بازار', 'پایش تغییر Title و هشدار آن'],
              ['Canonical / Noindex', 'canonical=self · noindex=false', 'هشدار «تغییر ناخواسته تکنیکال»'],
              ['Schema', 'Article + Product schema', 'هشدار پاک‌شدن اسکیما'],
              ['وضعیت پست', 'منتشرشده / پیش‌نویس / حذف‌شده', 'پایش صفحات حذف‌شده و ریدایرکت'],
            ].map((row) => (
              <Tr key={row[0]}>
                <Td className="font-bold">{row[0]}</Td>
                <Td className="font-mono text-[11px] text-slate-500">{row[1]}</Td>
                <Td className="text-[11px] text-slate-500">{row[2]}</Td>
              </Tr>
            ))}
          </tbody>
        </TableShell>
      </Card>

      {/* danger zone */}
      <Card className="mt-4 border-rose-200/60">
        <CardTitle sub="همه تغییرات شما (گروه‌ها، حاشیه‌نویسی‌ها، تسک‌ها) در مرورگر ذخیره می‌شود">
          داده‌های دمو
        </CardTitle>
        {resetting ? (
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
            <p className="flex-1 text-xs text-rose-700">همه تغییرات پاک شود و داده دمو از اول ساخته شود؟</p>
            <Btn size="sm" variant="danger" onClick={() => { dispatch({ type: 'RESET' }); setResetting(false); }}>بله، بازنشانی</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setResetting(false)}>انصراف</Btn>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5">
            <p className="text-xs text-slate-500">داده‌ها شبیه‌سازی‌شده‌اند (۱۸۰ روز سری زمانی، ۳ پروژه) و روی مرورگر شما ذخیره می‌شوند.</p>
            <Btn size="sm" variant="outline" onClick={() => setResetting(true)}><Undo2 className="h-3.5 w-3.5" /> بازنشانی داده دمو</Btn>
          </div>
        )}
      </Card>

      <p className="mt-4 text-center text-[10px] text-slate-400">
        نسخه دمو — داده‌های سرچ کنسول و وردپرس شبیه‌سازی شده‌اند تا جریان کار محصول قابل ارزیابی باشد.
      </p>
    </div>
  );
}

// ==========================================================================
// ⚙️ آستانه‌های قابل تنظیم (§ مستند عملکردی):
// «هر عدد پیش‌فرض (Threshold) در تنظیمات پروژه قابل تغییر است. با علامت ⚙️ مشخص شده‌اند
// و باید در کد hard-code نشوند.»
// ==========================================================================
type ThField = {
  key: keyof Thresholds;
  label: string;
  unit: 'int' | 'pct' | 'frac' | 'rank';
  help: string;
};

const TH_FIELDS: { group: string; fields: ThField[] }[] = [
  {
    group: 'گروه‌های هوشمند (§۱.۶)',
    fields: [
      { key: 'growingMinClicks', label: 'در حال رشد — حداقل کلیک L28', unit: 'int', help: 'شرط: clicks(L28) ≥ این عدد' },
      { key: 'growingMinPct', label: 'در حال رشد — حداقل Δ٪', unit: 'pct', help: 'Δ% ≥ + این عدد نسبت به P28' },
      { key: 'growingMinDeltaClicks', label: 'در حال رشد — حداقل Δclicks', unit: 'int', help: 'اختلاف مطلق کلیک ≥ این عدد' },
      { key: 'decayBaseClicks', label: 'افت سریع — حداقل کلیک P28', unit: 'int', help: 'clicks(P28) ≥ این عدد و Δ% ≤ −آستانه افت' },
      { key: 'decayPct', label: 'افت — حداقل افت درصدی', unit: 'pct', help: 'برای شرط الف و افت کل سه‌پنجره‌ای' },
      { key: 'decaySlope', label: 'افت تدریجی — شیب (رتبه/هفته)', unit: 'frac', help: 'شیب رگرسیون خطی ≥ این عدد' },
      { key: 'decayR2', label: 'افت تدریجی — R²', unit: 'frac', help: 'روند واقعی است نه نوسان' },
      { key: 'decayRankDrop', label: 'افت تدریجی — اختلاف رتبه', unit: 'rank', help: 'میانگین ۳ هفته اول − ۳ هفته آخر ≥ این عدد' },
      { key: 'potentialMinImpr', label: 'پتانسیل بالا — حداقل ایمپرشن', unit: 'int', help: 'impressions(L28) ≥ این عدد' },
      { key: 'potentialCtrFactor', label: 'پتانسیل بالا — ضریب CTR', unit: 'frac', help: 'CTR < ضریب × ExpectedCTR(position)' },
      { key: 'strikingMinImpr', label: 'Striking — حداقل ایمپرشن کوئری', unit: 'int', help: 'کوئری ۱۱–۲۰ با impr ≥ این عدد' },
      { key: 'zombieMaxClicks', label: 'زامبی — سقف کلیک ۶۰روزه', unit: 'int', help: 'clicks(60d) < این عدد' },
      { key: 'zombieMinAgeDays', label: 'زامبی — حداقل سن صفحه', unit: 'int', help: 'صفحات جوان‌تر از این، مستثنا' },
    ],
  },
  {
    group: 'آلارم‌ها (§۵)',
    fields: [
      { key: 'suddenDropPct', label: 'افت ناگهانی — آستانه افت', unit: 'pct', help: 'Δclicks(7d) ≤ − این عدد (با prev ≥ حد پایه)' },
      { key: 'suddenBase', label: 'افت ناگهانی — حد پایه کلیک', unit: 'int', help: 'clicks_prev ≥ این عدد' },
      { key: 'suddenDeepPct', label: 'افت ناگهانی — مرز بحرانی', unit: 'pct', help: 'افت بیشتر از این عدد ← قرمز (بحرانی)' },
      { key: 'ctrMinImpr', label: 'هشدار CTR — حداقل ایمپرشن', unit: 'int', help: 'impressions(28d) ≥ این عدد' },
      { key: 'ctrMaxCtr', label: 'هشدار CTR — سقف CTR', unit: 'pct', help: 'CTR < این عدد (با پوزیشن ≤ حد)' },
      { key: 'ctrMaxPos', label: 'هشدار CTR — سقف پوزیشن', unit: 'rank', help: 'بدون این شرط، صفحات صفحه ۲ نویز می‌سازند' },
    ],
  },
  {
    group: 'گزارش اثر و تأیید تسک (§۳.۳ و §۶.۳)',
    fields: [
      { key: 'impactDefaultN', label: 'گزارش اثر — پنجره پیش‌فرض N', unit: 'int', help: 'N ∈ {۷، ۱۴، ۲۸}؛ پیش‌فرض ۱۴' },
      { key: 'verifyN', label: 'تأیید تسک — پنجره ارزیابی', unit: 'int', help: '۲۸ روز اثر (§۶.۳)' },
      { key: 'verifySkip', label: 'تأیید تسک — skip', unit: 'int', help: '۲ روز تأخیر (§۶.۳)' },
    ],
  },
];

function ThresholdsCard() {
  const { dispatch } = useApp();
  const project = useProject();
  const [values, setValues] = useState<Thresholds | null>(null);
  const [saved, setSaved] = useState(false);

  if (!project) return null;
  const th = values ?? getThresholds(project);
  const dirty = values != null && JSON.stringify(values) !== JSON.stringify(getThresholds(project));

  const set = (key: keyof Thresholds, raw: number, unit: ThField['unit']) => {
    const v = unit === 'pct' ? raw / 100 : raw;
    setValues((prev) => ({ ...(prev ?? getThresholds(project)), [key]: v }));
    setSaved(false);
  };

  const fmtVal = (v: number, unit: ThField['unit']) => (unit === 'pct' ? Math.round(v * 1000) / 10 : v);

  return (
    <Card className="mt-4">
      <CardTitle
        sub="هیچ آستانه‌ای در کد hard-code نیست — گروه‌های هوشمند، آلارم‌ها و گزارش اثر همه از این اعداد می‌خوانند"
        action={
          <div className="flex items-center gap-2">
            {saved && <Badge tone="green"><Check className="h-3 w-3" /> ذخیره شد</Badge>}
            {dirty && (
              <Btn size="sm" variant="outline" onClick={() => { setValues({ ...DEFAULT_THRESHOLDS }); }}>
                <RotateCcw className="h-3.5 w-3.5" /> پیش‌فرض مستند
              </Btn>
            )}
            <Btn size="sm" disabled={!dirty} onClick={() => { if (!values) return; dispatch({ type: 'UPDATE_PROJECT', patch: { thresholds: values } }); setSaved(true); }}>
              <Save className="h-3.5 w-3.5" /> ذخیره آستانه‌ها
            </Btn>
          </div>
        }
      >
        <span className="flex items-center gap-2"><Gauge className="h-4 w-4 text-purple-600" /> آستانه‌های پروژه (⚙️)</span>
      </CardTitle>

      {TH_FIELDS.map((sec) => (
        <div key={sec.group} className="mb-4">
          <p className="mb-2 text-xs font-extrabold text-slate-700">{sec.group}</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sec.fields.map((f) => (
              <label key={f.key} className="rounded-xl border border-slate-200 p-2.5" title={f.help}>
                <span className="block text-[10px] font-bold text-slate-500">{f.label} <span className="text-purple-500">⚙️</span></span>
                <span className="mt-1 flex items-center gap-1.5">
                  <input
                    type="number"
                    value={fmtVal(th[f.key], f.unit)}
                    step={f.unit === 'pct' ? 0.5 : f.unit === 'frac' ? 0.05 : f.unit === 'rank' ? 0.5 : 1}
                    onChange={(e) => set(f.key, Number(e.target.value), f.unit)}
                    className={cx(inputCls, '!w-24 !px-2 !py-1 text-xs tabular-nums')}
                  />
                  <span className="text-[10px] text-slate-400">{f.unit === 'pct' ? '٪' : f.unit === 'rank' ? 'رتبه' : ''}</span>
                </span>
                <span className="mt-1 block text-[9px] leading-relaxed text-slate-400">{f.help}</span>
              </label>
            ))}
          </div>
        </div>
      ))}

      <p className="rounded-xl bg-purple-50/60 p-3 text-[11px] leading-relaxed text-purple-800">
        تغییر آستانه‌ها بلافاصله روی گروه‌های هوشمند، آلارم‌های زنده و گزارش اثر اعمال می‌شود — مثلاً اگر «مرز بحرانی افت» را از ۴۰٪ به ۳۰٪ تغییر دهید، افت‌های ۳۰٪+ قرمز می‌شوند.
      </p>
    </Card>
  );
}
