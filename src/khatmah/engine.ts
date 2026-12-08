import type { Dataset } from '../quran/types';
import { divisionOf } from '../quran/query';
import type { Range } from './types';

/** شروط التتابع: يبدأ بأول آية، بلا فجوات أو تداخل، وينتهي بآخر آية */
export function validateWirds(wirds: Range[], total: number): string[] {
  const errors: string[] = [];
  if (!wirds.length) return ['أضف وردًا واحدًا على الأقل.'];
  let expected = 1;
  wirds.forEach((w, i) => {
    const n = `الورد ${i + 1}`;
    if (!Number.isInteger(w.start) || !Number.isInteger(w.end)) errors.push(`${n}: حدود غير صالحة.`);
    else {
      if (w.end < w.start) errors.push(`${n}: نهايته قبل بدايته.`);
      if (w.end > total) errors.push(`${n}: يتجاوز نهاية المصحف.`);
      if (i === 0 && w.start !== 1) errors.push('يجب أن يبدأ الورد الأول بالفاتحة، الآية 1.');
      else if (w.start > expected) errors.push(`${n}: توجد فجوة قبله (${w.start - expected} آية).`);
      else if (w.start < expected) errors.push(`${n}: يتداخل مع ما قبله (${expected - w.start} آية مكررة).`);
      expected = w.end + 1;
    }
  });
  const last = wirds[wirds.length - 1]!;
  if (last.end < total) errors.push(`الختمة غير مكتملة: بقيت ${total - last.end} آية حتى آخر سورة الناس.`);
  return errors;
}
const fromStarts = (starts: number[], total: number): Range[] =>
  starts.map((s, i) => ({ start: s, end: i + 1 < starts.length ? starts[i + 1]! - 1 : total }));

export type Unit = 'page' | 'quarter';
export const UNIT_NAME: Record<Unit, [string, string]> = { page: ['صفحة', 'صفحات'], quarter: ['ربع', 'أرباع'] };
export function splitByDays(ds: Dataset, unit: Unit, days: number): Range[] {
  const u = ds.divisions[unit];
  if (!Number.isInteger(days) || days < 1 || days > u.length) throw new Error(`عدد الأيام يجب أن يكون بين 1 و${u.length}.`);
  return fromStarts(Array.from({ length: days }, (_, i) => u[Math.floor((i * u.length) / days)]!), ds.ayahs.length);
}
export interface AmountPlan { wirds: Range[]; counts: number[]; lastUnits: number; amount: number; shortLast: boolean }
/**
 * مقدار يومي ثابت؛ الورد الأخير يأخذ الباقي. مع distribute يُوزَّع الباقي وحدةً وحدةً
 * على آخر الأوراد (صفحة أو ربع لكل ورد) بدل ورد أخير قصير.
 */
export function planByAmount(ds: Dataset, unit: Unit, amount: number, distribute = false): AmountPlan {
  const u = ds.divisions[unit], total = u.length;
  if (!Number.isInteger(amount) || amount < 1 || amount > total) throw new Error(`المقدار يجب أن يكون بين 1 و${total}.`);
  const rest = total % amount, full = Math.floor(total / amount);
  let counts = Array.from({ length: full }, () => amount);
  if (rest) {
    if (!distribute) counts.push(rest);
    else {
      const base = Math.floor(rest / full), extra = rest % full;
      counts = counts.map((c, i) => c + base + (i >= full - extra ? 1 : 0));
    }
  }
  const starts: number[] = []; let at = 0;
  for (const c of counts) { starts.push(u[at]!); at += c; }
  return { wirds: fromStarts(starts, ds.ayahs.length), counts, lastUnits: rest || amount, amount, shortLast: rest > 0 };
}
export const splitByAmount = (ds: Dataset, unit: Unit, amount: number) => planByAmount(ds, unit, amount, false).wirds;
export function wirdStats(ds: Dataset, w: Range) {
  const a = ds.ayahs[w.start - 1]!, b = ds.ayahs[w.end - 1]!;
  return {
    ayahs: w.end - w.start + 1, words: b.lastWord - a.firstWord + 1, pages: b.page - a.page + 1,
    firstPage: a.page, lastPage: b.page, juz: divisionOf(ds.divisions.juz, w.start),
  };
}
