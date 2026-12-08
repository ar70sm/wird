import { addDays, diffDays, gregorianParts, hijriParts, monthDay, weekday } from './dates';
import type { Entry, Habit, Schedule } from './types';

export type ById = Map<string, Habit>;
export function scheduleOn(h: Habit, date: string) {
  let found = h.schedules[0]!;
  for (const s of h.schedules) if (s.from <= date) found = s;
  return found;
}
export const isPaused = (h: Habit, date: string) => h.pauses.some(p => p.from <= date && (!p.to || date < p.to));
export const isActive = (h: Habit) => !h.pauses.some(p => !p.to);
const inWindow = (h: Habit, date: string) => date >= h.startDate && !(h.endDate && date > h.endDate) && !isPaused(h, date);

function matches(h: Habit, date: string): boolean {
  const { schedule: s, from } = scheduleOn(h, date);
  switch (s.kind) {
    case 'daily': return true;
    case 'weekdays': return s.days.includes(weekday(date));
    case 'monthdays': return s.days.includes(s.calendar === 'hijri' ? hijriParts(date).d : monthDay(date));
    case 'yearly': { const p = s.calendar === 'hijri' ? hijriParts(date) : gregorianParts(date); return p.m === s.month && p.d === s.day; }
    case 'once': return date === s.date;
    case 'interval': {
      const anchor = from > h.startDate ? from : h.startDate, n = diffDays(anchor, date);
      return n >= 0 && n % s.every === 0;
    }
    case 'none': return false;
  }
}
const isNone = (h: Habit, date: string) => scheduleOn(h, date).schedule.kind === 'none';
function ancestorsOk(h: Habit, date: string, byId: ById): boolean {
  for (let p = h.parentId ? byId.get(h.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined)
    if (!inWindow(p, date) || (!isNone(p, date) && !matches(p, date))) return false;
  return true;
}
/** هل النشاط مستحق في هذا اليوم؟ (غير المجدول لا يُعد مستحقًا، والمهمة الداخلية تتبع أمها) */
export function isDue(h: Habit, date: string, byId?: ById): boolean {
  if (!inWindow(h, date) || !matches(h, date)) return false;
  return !h.parentId || !byId || ancestorsOk(h, date, byId);
}

export const entryId = (habitId: string, date: string) => `${habitId}|${date}`;
const numeric = (h: Habit) => h.type === 'count' || h.type === 'quantity';
export const weightOf = (h: Habit) => (Number.isFinite(h.weight) && h.weight! > 0 ? h.weight! : 1);
const targetOf = (h: Habit) => (h.type === 'checklist' ? h.items.length : numeric(h) ? h.target : 1);
/** الحد الأدنى كعدد عناصر في القائمة (إن كان نسبة حُوّل إلى عدد، وبلا حد أدنى أو الحد ≥ الكل يعني الكل) */
export function minOf(h: Habit): number | undefined {
  if (h.type === 'checklist') {
    if (!h.min || h.min <= 0) return undefined;
    const n = h.items.length, c = h.minMode === 'percent' ? Math.ceil(n * h.min / 100 - 1e-9) : Math.ceil(h.min);
    return c > 0 && c < n ? c : undefined;
  }
  return numeric(h) ? h.min : undefined;
}
export const emptyEntry = (h: Habit, date: string): Entry => ({
  id: entryId(h.id, date), habitId: h.id, date, value: 0, target: targetOf(h), min: minOf(h),
  checked: [], done: false, updatedAt: new Date().toISOString(),
});
const threshold = (e: { target: number; min?: number }) => (e.min !== undefined && e.min > 0 && e.min < e.target ? e.min : e.target);

export type Action = { kind: 'toggle' } | { kind: 'set'; value: number } | { kind: 'item'; itemId: string };
export function applyAction(h: Habit, prev: Entry | undefined, date: string, a: Action): Entry {
  const e: Entry = { ...(prev ?? emptyEntry(h, date)), updatedAt: new Date().toISOString() };
  if (h.type === 'group') {
    // «تم» على الأم: 100% دون المساس بتفاصيل أبنائها
    e.forced = !prev?.forced; e.done = e.forced; e.value = 0; e.target = 1;
  } else if (a.kind === 'toggle') {
    e.done = !e.done;
    e.value = e.done ? e.target : 0;
    if (h.type === 'checklist') e.checked = e.done ? h.items.map(i => i.id) : [];
  } else if (a.kind === 'set') {
    e.value = Math.max(0, Number.isFinite(a.value) ? Math.round(a.value * 100) / 100 : 0);
    e.done = e.value >= threshold(e);
  } else {
    e.checked = e.checked.includes(a.itemId) ? e.checked.filter(i => i !== a.itemId) : [...e.checked, a.itemId];
    e.checked = e.checked.filter(i => h.items.some(x => x.id === i));
    e.target = h.items.length;
    e.value = e.checked.length;
    e.min = minOf(h);
    e.done = e.target > 0 && e.value >= threshold(e);
  }
  return e;
}
/** عند تعديل الإعدادات يُحدَّث سجل اليوم فقط، وتبقى السجلات السابقة كما هي */
export function retarget(h: Habit, e: Entry): Entry {
  const target = targetOf(h), min = minOf(h);
  const checked = e.checked.filter(i => h.items.some(x => x.id === i));
  const value = h.type === 'checklist' ? checked.length : e.value;
  const done = h.type === 'check' || h.type === 'athkar' ? e.done : target > 0 && value >= threshold({ target, min });
  return { ...e, target, min, checked, value, done, updatedAt: new Date().toISOString() };
}

export type Level = 'none' | 'partial' | 'min' | 'full';
export interface Status { done: boolean; ratio: number; level: Level; value: number; target: number; min?: number; doneCount?: number; total?: number }
export interface Ctx {
  byId: ById; children: Map<string, Habit[]>;
  entry: (habitId: string, date: string) => Entry | undefined;
  /** null = لا ينطبق (مثلًا ختمة اكتملت قبل هذا اليوم) */
  quran: (h: Habit, date: string) => { done: boolean; ratio: number } | null;
}
/** ترتيب الإخوة: بالترتيب المحدد ثم بوقت الإنشاء */
export const byOrder = (a: Habit, b: Habit) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
export function makeCtx(habits: Habit[], entries: Entry[], quran: Ctx['quran']): Ctx {
  const byId: ById = new Map(habits.map(h => [h.id, h]));
  const children = new Map<string, Habit[]>();
  for (const h of [...habits].sort(byOrder))
    if (h.parentId) children.set(h.parentId, [...(children.get(h.parentId) ?? []), h]);
  const map = new Map(entries.map(e => [e.id, e]));
  return { byId, children, entry: (id, d) => map.get(entryId(id, d)), quran };
}
export const dueChildren = (h: Habit, date: string, ctx: Ctx) => (ctx.children.get(h.id) ?? []).filter(c => isDue(c, date, ctx.byId));

export function statusOf(h: Habit, date: string, ctx: Ctx): Status {
  const mk = (done: boolean, ratio: number, level: Level, extra: Partial<Status> = {}): Status => ({ done, ratio, level, value: 0, target: 1, ...extra });
  if (h.type === 'group') {
    if (ctx.entry(h.id, date)?.forced) { const n = dueChildren(h, date, ctx).length; return mk(true, 1, 'full', { doneCount: n, total: n, value: n, target: n }); }
    const kids = dueChildren(h, date, ctx).map(c => ({ s: statusOf(c, date, ctx), w: weightOf(c) }));
    const total = kids.length, doneCount = kids.filter(k => k.s.done).length, sumW = kids.reduce((n, k) => n + k.w, 0);
    // نسبة المجموعة: متوسط مرجّح بالمعامل لنسب الأبناء (والفرعية الجزئية تُحسب أولًا بأول)
    const ratio = sumW ? kids.reduce((n, k) => n + k.w * k.s.ratio, 0) / sumW : 0;
    const full = total > 0 && kids.every(k => k.s.level === 'full');
    const min = h.min && h.min > 0 ? h.min : undefined;
    const okMin = min === undefined ? false : h.minMode === 'percent' ? ratio * 100 >= min - 1e-9 : doneCount >= min;
    const done = total > 0 && (full || (min !== undefined ? okMin : doneCount === total));
    return mk(done, ratio, full ? 'full' : done ? 'min' : ratio > 0 ? 'partial' : 'none', { doneCount, total, value: doneCount, target: total, min: min !== undefined ? min : undefined });
  }
  if (h.type === 'quran') { const q = ctx.quran(h, date); return mk(!!q?.done, q?.ratio ?? 0, q?.done ? 'full' : (q?.ratio ?? 0) > 0 ? 'partial' : 'none'); }
  const e = ctx.entry(h.id, date);
  if (h.type === 'check' || h.type === 'athkar') return mk(!!e?.done, e?.done ? 1 : 0, e?.done ? 'full' : 'none');
  const target = e?.target ?? targetOf(h), value = e?.value ?? 0, done = !!e?.done;
  const min = e ? e.min : minOf(h);
  const ratio = done && target === 0 ? 1 : target > 0 ? Math.min(1, value / target) : 0;
  const full = value >= target && target > 0;
  return mk(done, ratio, full ? 'full' : done ? 'min' : value > 0 ? 'partial' : 'none', { value, target, min });
}
/** هل تُعرض المهمة في هذا اليوم؟ (المجموعة بلا مهام مستحقة اليوم لا تُعرض) */
export function isShown(h: Habit, date: string, ctx: Ctx): boolean {
  if (h.parentId) return false;
  if (!isDue(h, date, ctx.byId)) return false;
  if (h.type === 'group') return dueChildren(h, date, ctx).length > 0;
  return h.type !== 'quran' || ctx.quran(h, date) !== null;
}
export const isShownFlexible = (h: Habit, date: string) => !h.parentId && inWindow(h, date) && isNone(h, date);

export function withSchedule(h: Habit, schedule: Schedule, today: string): Habit['schedules'] {
  const current = scheduleOn(h, today).schedule;
  if (JSON.stringify(current) === JSON.stringify(schedule)) return h.schedules;
  const from = h.startDate > today ? h.startDate : today;
  return [...h.schedules.filter(s => s.from < from), { from, schedule }];
}
export function setActive(h: Habit, active: boolean, today: string): Habit {
  if (active === isActive(h)) return h;
  const pauses = active
    ? h.pauses.map(p => (p.to ? p : { ...p, to: today })).filter(p => p.from !== p.to)
    : [...h.pauses, { from: today }];
  return { ...h, pauses, updatedAt: new Date().toISOString() };
}
/** السلسلة الحالية وأفضل سلسلة للأيام المستحقة المنجزة؛ يوم اليوم غير المنجز لا يقطع الحالية */
export function streaks(startDate: string, due: (d: string) => boolean, done: (d: string) => boolean, today: string): { current: number; best: number } {
  const from = diffDays(startDate, today) > 3660 ? addDays(today, -3660) : startDate;
  let run = 0, best = 0, current = 0;
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (!due(d)) continue;
    if (done(d)) { run++; best = Math.max(best, run); } else if (d !== today) run = 0;
  }
  current = run;
  return { current, best };
}
export const streak = (startDate: string, due: (d: string) => boolean, done: (d: string) => boolean, today: string) => streaks(startDate, due, done, today).current;
/** المهمة لمرة واحدة (غير العادة): جدولها «مرة واحدة» وليست داخل مهمة أخرى */
export const isTask = (h: Habit) => !h.parentId && h.schedules[h.schedules.length - 1]!.schedule.kind === 'once';
export const taskDate = (h: Habit): string => { const s = h.schedules[h.schedules.length - 1]!.schedule; return s.kind === 'once' ? s.date : h.startDate; };
export type TaskState = 'done' | 'overdue' | 'due' | 'upcoming';
/** حالة المهمة: يُسجَّل إنجازها دائمًا في تاريخ استحقاقها، ولو أُنجزت متأخرة */
export function taskState(h: Habit, today: string, ctx: Ctx): TaskState {
  const d = taskDate(h);
  if (statusOf(h, d, ctx).done) return 'done';
  return d < today ? 'overdue' : d === today ? 'due' : 'upcoming';
}
/** كل الأحفاد (للحذف) */
export function descendants(id: string, habits: Habit[]): Habit[] {
  const out: Habit[] = [], stack = [id];
  while (stack.length) { const p = stack.pop()!; for (const h of habits) if (h.parentId === p) { out.push(h); stack.push(h.id); } }
  return out;
}
