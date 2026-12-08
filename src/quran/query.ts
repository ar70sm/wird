import type { Dataset } from './types';
export const globalOf = (ds: Dataset, surah: number, ayah: number) => ds.surahs[surah - 1]!.first + ayah - 1;
export const ayahAt = (ds: Dataset, g: number) => ds.ayahs[g - 1]!;
export const label = (ds: Dataset, g: number) => { const a = ayahAt(ds, g); return `${ds.surahs[a.surah - 1]!.name} ${a.number}`; };
/** رقم القسم (1..) الذي يقع فيه الرقم العالمي للآية */
export function divisionOf(starts: number[], g: number) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m]! <= g) lo = m; else hi = m - 1; }
  return lo + 1;
}
export function pageRange(ds: Dataset, page: number): [number, number] {
  const s = ds.divisions.page;
  return [s[page - 1]!, page < s.length ? s[page]! - 1 : ds.ayahs.length];
}
