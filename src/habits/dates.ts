const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** قاعدة بداية اليوم (مثلًا من المغرب)؛ تُضبط من الإعدادات */
let rule: (() => string) | null = null;
export const setDayRule = (r: (() => string) | null) => { rule = r; };
export const todayKey = () => (rule ? rule() : toKey(new Date()));
const utc = (k: string) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y!, m! - 1, d!); };
export const isDateKey = (k: unknown): k is string =>
  typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && new Date(utc(k)).toISOString().startsWith(k);
export const addDays = (k: string, n: number) => new Date(utc(k) + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5);
export const weekday = (k: string) => new Date(utc(k)).getUTCDay();
export const monthDay = (k: string) => new Date(utc(k)).getUTCDate();
export const gregorianParts = (k: string) => { const d = new Date(utc(k)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
export const formatGregorian = (k: string) =>
  new Intl.DateTimeFormat('ar-EG-u-ca-gregory', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(k));

export interface Hijri { y: number; m: number; d: number }
export const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
export const GREGORIAN_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const fmt = (() => {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return f.resolvedOptions().calendar === 'islamic-umalqura' ? f : null;
  } catch { return null; }
})();
/** هل يتوفر تقويم أم القرى في هذا المتصفح (وإلا يُستخدم الحساب الجدولي التقريبي) */
export const hijriIsUmmAlQura = !!fmt;
/** الحساب الجدولي (التقويم المدني) احتياطًا */
function tabular(k: string): Hijri {
  const jdn = Math.floor(utc(k) / 864e5) + 2440588;
  let l = jdn - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l) / 709);
  return { y: 30 * n + j - 30, m, d: l - Math.floor((709 * m) / 24) };
}
const cache = new Map<string, Hijri>();
export function hijriParts(k: string): Hijri {
  let h = cache.get(k);
  if (h) return h;
  if (fmt) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(utc(k))).map(x => [x.type, Number(x.value)]));
    h = { y: p.year!, m: p.month!, d: p.day! };
  } else h = tabular(k);
  if (cache.size > 5000) cache.clear();
  cache.set(k, h);
  return h;
}
const ar = (n: number) => n.toLocaleString('ar-EG', { useGrouping: false });
export const formatHijri = (k: string) => { const h = hijriParts(k); return `${ar(h.d)} ${HIJRI_MONTHS[h.m - 1]} ${ar(h.y)} هـ`; };
/** وصف بُعد التاريخ المعروض عن اليوم: «قبل يوم» «قبل يومين» «قبل 5 أيام» «قبل 63 يومًا» وللمستقبل «بعد…» */
export function relativeLabel(date: string, today: string): string {
  const n = diffDays(today, date);
  if (n === 0) return 'اليوم';
  const a = Math.abs(n), w = n < 0 ? 'قبل' : 'بعد';
  const num = a.toLocaleString('ar-EG', { useGrouping: false });
  if (a === 1) return `${w} يوم`;
  if (a === 2) return `${w} يومين`;
  return a <= 10 ? `${w} ${num} أيام` : `${w} ${num} يومًا`;
}
