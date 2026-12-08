import type { Location } from './sun';
import { sunsetMs } from './sun';
const rad = Math.PI / 180;
export type Method = 'egypt' | 'mwl' | 'umm' | 'isna' | 'karachi';
export const METHODS: Record<Method, { name: string; fajr: number; isha: number | { after: number } }> = {
  egypt: { name: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  mwl: { name: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
  umm: { name: 'أم القرى (العشاء بعد المغرب بـ 90 دقيقة)', fajr: 18.5, isha: { after: 90 } },
  isna: { name: 'أمريكا الشمالية (ISNA)', fajr: 15, isha: 15 },
  karachi: { name: 'جامعة العلوم الإسلامية بكراتشي', fajr: 18, isha: 18 },
};
export type PrayerName = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const PRAYER_LABEL: Record<PrayerName, string> = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
export type Times = Record<PrayerName, number | null>;

/** ميل الشمس ووقت الزوال (ms UTC) ليوم ومكان */
function solar(dateKey: string, lon: number) {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number];
  const D = (Date.UTC(y, m - 1, d, 12) - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const g = ((357.529 + 0.98560028 * D) % 360) * rad, q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * D) * rad;
  let ra = (Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad) / 15; ra = ((ra % 24) + 24) % 24;
  let eqt = q / 15 - ra; eqt = ((eqt + 12) % 24 + 24) % 24 - 12;
  return { decl: Math.asin(Math.sin(e) * Math.sin(L)), noon: Date.UTC(y, m - 1, d) + (12 - lon / 15 - eqt) * 3600e3 };
}
/** الزاوية الساعية (بالساعات) عند ارتفاع معيّن للشمس، أو null إن لم تبلغه */
function hourAngle(alt: number, lat: number, decl: number): number | null {
  const c = (Math.sin(alt * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  return c < -1 || c > 1 ? null : Math.acos(c) / rad / 15;
}
/** مواقيت الصلاة بحساب فلكي محلي (دقتها نحو دقيقتين، وقد تختلف دقائق عن التقويم المعتمد في بلدك) */
export function prayerTimes(dateKey: string, loc: Location, method: Method, hanafiAsr: boolean): Times {
  const { decl, noon } = solar(dateKey, loc.lon), M = METHODS[method];
  const at = (alt: number, sign: 1 | -1) => { const h = hourAngle(alt, loc.lat, decl); return h === null ? null : noon + sign * h * 3600e3; };
  const asrAlt = Math.atan(1 / ((hanafiAsr ? 2 : 1) + Math.tan(Math.abs(loc.lat * rad - decl)))) / rad;
  const maghrib = sunsetMs(dateKey, loc);
  return {
    fajr: at(-M.fajr, -1), sunrise: at(-0.833, -1), dhuhr: noon + 60e3, asr: at(asrAlt, 1), maghrib,
    isha: typeof M.isha === 'object' ? (maghrib === null ? null : maghrib + M.isha.after * 60e3) : at(-M.isha, 1),
  };
}
/** الصلاة الحالية والتالية ووقت انتهاء الحالية (بدء التالية) */
export function currentPrayer(t: Times, now: number): { current?: PrayerName; next?: PrayerName; endsAt?: number } {
  const order: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const list = order.filter(n => t[n] !== null).map(n => ({ n, at: t[n]! }));
  let cur: (typeof list)[number] | undefined;
  for (const x of list) if (x.at <= now) cur = x;
  const nx = list.find(x => x.at > now);
  // بين الشروق والظهر لا صلاة قائمة
  const current = cur && cur.n !== 'sunrise' ? cur.n : undefined;
  return { current, next: nx?.n, endsAt: nx?.at };
}
export function formatRemaining(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60e3)), h = Math.floor(m / 60), r = m % 60;
  const n = (x: number) => x.toLocaleString('ar-EG');
  return h ? `${n(h)} س ${n(r)} د` : `${n(r)} د`;
}
/** إضاءة القمر ليوم هجري (1..30) عند مغرب ذلك اليوم تقريبًا، وهل هو متزايد */
export function moonPhase(hijriDay: number): { illum: number; waxing: boolean } {
  const age = Math.min(29.53, Math.max(0, hijriDay - 0.5)), frac = age / 29.53;
  return { illum: (1 - Math.cos(2 * Math.PI * frac)) / 2, waxing: frac < 0.5 };
}
