import type { Dataset } from './types';
import { ayahAt, divisionOf } from './query';

const THREE_FINAL = 'سجدة تلاوة عند الحنفية والشافعية والحنابلة، ولا يثبتها المالكية على المشهور';
/** سجدات التلاوة: المتفق عليها «سجدة تلاوة»، وغيرها يُبيَّن فيها من يعتمدها (على المشهور من كل مذهب) */
const NOTES: Record<string, string> = {
  '22:77': 'سجدة تلاوة عند الشافعية والحنابلة، ولا يثبتها الحنفية والمالكية',
  '38:24': 'سجدة تلاوة عند الحنفية والمالكية والحنابلة، ويعدّها الشافعية سجدة شكر لا تلاوة',
  '53:62': THREE_FINAL, '84:21': THREE_FINAL, '96:19': THREE_FINAL,
};
export const SAJDA_FOOTNOTE = 'على المشهور من كل مذهب، وفي المسألة أقوال وروايات أخرى.';
export function sajdaNote(sura: number, ayah: number): { text: string; disputed: boolean } {
  const n = NOTES[`${sura}:${ayah}`];
  return n ? { text: n, disputed: true } : { text: 'سجدة تلاوة', disputed: false };
}
export interface PageInfo {
  juz: number; hizb: number;
  quarters: { global: number; juz: number; hizb: number; part: number }[];
  sajdas: { global: number; text: string; disputed: boolean; surah: number; ayah: number }[];
}
/** بيانات نطاق من الآيات: الجزء/الحزب عند بدايته، والأرباع التي تبدأ فيه، والسجدات */
export function rangeInfo(ds: Dataset, first: number, last: number): PageInfo {
  const q = ds.divisions.quarter, qi = divisionOf(q, first);
  const quarters = q.map((g, i) => ({ g, i })).filter(x => x.g >= first && x.g <= last).map(({ g, i }) => ({
    global: g, juz: Math.floor(i / 8) + 1, hizb: Math.floor(i / 4) + 1, part: (i % 4) + 1,
  }));
  const sajdas = ds.sajdas.filter(g => g >= first && g <= last).map(g => {
    const a = ayahAt(ds, g);
    return { global: g, surah: a.surah, ayah: a.number, ...sajdaNote(a.surah, a.number) };
  });
  return { juz: divisionOf(ds.divisions.juz, first), hizb: Math.ceil(qi / 4), quarters, sajdas };
}
export const PART_NAMES = ['', 'بداية الحزب', 'ربع الحزب', 'نصف الحزب', 'ثلاثة أرباع الحزب'];
