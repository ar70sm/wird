import { addDays, toKey } from '../habits/dates';
export interface Location { lat: number; lon: number; label?: string }
const rad = Math.PI / 180;
/** وقت الغروب (ms UTC) لتاريخ ومكان، بخوارزمية فلكية مبسطة (دقتها نحو دقيقة أو دقيقتين)؛ null إن لم تغرب الشمس */
export function sunsetMs(dateKey: string, { lat, lon }: Location): number | null {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number];
  const D = (Date.UTC(y, m - 1, d, 12) - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const g = ((357.529 + 0.98560028 * D) % 360) * rad;
  const q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * D) * rad;
  let ra = (Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad) / 15;
  ra = ((ra % 24) + 24) % 24;
  let eqt = q / 15 - ra; eqt = ((eqt + 12) % 24 + 24) % 24 - 12;
  const decl = Math.asin(Math.sin(e) * Math.sin(L));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH < -1 || cosH > 1) return null;
  const H = Math.acos(cosH) / rad / 15;
  const noon = 12 - lon / 15 - eqt;
  return Date.UTC(y, m - 1, d) + (noon + H) * 3600e3;
}
/** مفتاح اليوم الهجري الحالي إذا بدأ اليوم من المغرب: بعد الغروب يُعد اليوم هو التالي */
export function maghribDayKey(loc: Location, now = new Date()): string {
  const key = toKey(now), s = sunsetMs(key, loc);
  return s !== null && now.getTime() >= s ? addDays(key, 1) : key;
}
