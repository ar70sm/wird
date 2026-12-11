import type { Dataset } from '../quran/types';
import type { Khatmah, Range, ReadingLog } from '../khatmah/types';

/** لا يُفرَّق بين ورد أُتمّ وورد تجاوزه موضع القراءة: كلاهما «مكتمل» */
export type WirdStatus = 'new' | 'reading' | 'completed';
export const STATUS_LABEL: Record<WirdStatus, string> = { new: 'لم يبدأ', reading: 'قيد القراءة', completed: 'مكتمل' };

/** عدد الكلمات المقروءة حتى نهاية آية معيّنة */
export const wordsThrough = (ds: Dataset, g: number) => (g <= 0 ? 0 : ds.ayahs[g - 1]!.lastWord);
export function wirdRatio(ds: Dataset, w: Range, position: number) {
  const before = wordsThrough(ds, w.start - 1), total = wordsThrough(ds, w.end) - before;
  return Math.min(1, Math.max(0, (wordsThrough(ds, position) - before) / total));
}
export const khatmahRatio = (ds: Dataset, position: number) => wordsThrough(ds, position) / ds.totalWords;
/** أول ورد لم ينتهِ؛ -1 إذا اكتملت الختمة */
export const currentIndex = (wirds: Range[], position: number) => wirds.findIndex(w => w.end > position);
export function wirdStatus(k: Khatmah, i: number): WirdStatus {
  if (k.wirds[i]!.end <= k.position) return 'completed';
  return i === currentIndex(k.wirds, k.position) ? 'reading' : 'new';
}

export const skippedTotal = (k: Khatmah) => (k.skips ?? []).reduce((n, s) => n + s.days, 0);
/** عدد أيام التأخر: الأوراد التي كان ينبغي إنهاؤها قبل اليوم ولم تُنهَ. اليوم الأول للختمة هو ورد رقم 1 */
export function lateDays(k: Khatmah, today: string): number {
  const days = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(k.startDate + 'T00:00:00Z')) / 864e5);
  if (days <= 0) return 0;
  const cur = currentIndex(k.wirds, k.position);
  const done = cur < 0 ? k.wirds.length : cur;
  return Math.max(0, Math.min(days - skippedTotal(k) - done, k.wirds.length - done));
}

export interface Move { khatmah: Khatmah; log: ReadingLog | null }
/** ينقل موضع القراءة ويسجل العملية؛ الرجوع لا يمحو السجل ولا أبعد موضع */
export function movePosition(k: Khatmah, next: number, how: 'complete' | 'stop', now: Date, date: string, total: number, id: string): Move {
  if (!Number.isInteger(next) || next < 0 || next > total) throw new Error('موضع غير صالح');
  const prev = k.position;
  if (next === prev) return { khatmah: k, log: null };
  const affected: number[] = [];
  k.wirds.forEach((w, i) => {
    if (next > prev ? w.end > prev && w.start <= next : w.start <= prev && w.end > next) affected.push(i);
  });
  const at = now.toISOString();
  const khatmah: Khatmah = { ...k, position: next, farthest: Math.max(k.farthest, next), updatedAt: at, completedAt: next === total ? at : undefined };
  return { khatmah, log: { id, khatmahId: k.id, at, date, prev, next, kind: next < prev ? 'rewind' : how, wirds: affected } };
}
export function completeCurrent(k: Khatmah, now: Date, date: string, total: number, id: string): Move {
  const i = currentIndex(k.wirds, k.position);
  return i < 0 ? { khatmah: k, log: null } : movePosition(k, k.wirds[i]!.end, 'complete', now, date, total, id);
}

/**
 * إنجاز الورد في يوم ما، مشتقّ من سجل القراءة وحده (لا يوجد سجل إنجاز ثانٍ).
 * ورد اليوم هو الورد الذي كان قيد القراءة عند بداية اليوم.
 */
export function dayProgress(ds: Dataset, k: Khatmah, logs: ReadingLog[], date: string) {
  const mine = logs.filter(l => l.khatmahId === k.id).sort((a, b) => a.at.localeCompare(b.at));
  const onDay = mine.filter(l => l.date === date);
  const before = mine.filter(l => l.date < date);
  const startPos = before.length ? before[before.length - 1]!.next : onDay.length ? onDay[0]!.prev : mine.length ? mine[0]!.prev : k.position;
  const endPos = onDay.length ? onDay[onDay.length - 1]!.next : startPos;
  const index = currentIndex(k.wirds, startPos);
  if (index < 0) return null; // الختمة كانت مكتملة قبل هذا اليوم
  const w = k.wirds[index]!;
  return { index, ratio: wirdRatio(ds, w, endPos), done: endPos >= w.end };
}
