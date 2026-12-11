import { isDateKey } from '../habits/dates';
import { isSchedule } from '../habits/validate';
import type { Category, Entry, Habit } from '../habits/types';
import { validateWirds } from '../khatmah/engine';
import { TOTAL_AYAHS, type Khatmah, type ReadingLog } from '../khatmah/types';
import { sanitizeSettings, type MarkRec, type UserData } from '../storage/repo';
import { parseCollection, type Pack } from '../athkar/data';

export const SCHEMA_VERSION = 2;
export const serialize = (data: UserData, now = new Date()) =>
  JSON.stringify({ app: 'wird', schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data }, null, 1);

type Check = (v: any) => boolean;
const str: Check = v => typeof v === 'string';
const id: Check = v => typeof v === 'string' && v.length > 0 && v.length < 200;
const num: Check = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const pos: Check = v => Number.isInteger(v) && v >= 0 && v <= TOTAL_AYAHS;
const list = (c: Check): Check => v => Array.isArray(v) && v.every(c);
const obj = (shape: Record<string, Check>): Check => v => !!v && typeof v === 'object' && Object.entries(shape).every(([k, c]) => c(v[k]));
const opt = (c: Check): Check => v => v === undefined || c(v);
const one = (...x: unknown[]): Check => v => x.includes(v);

const habit = obj({
  id, name: str, description: str, categoryId: opt(id), type: one('check', 'count', 'quantity', 'checklist', 'quran', 'athkar', 'group'), target: num, min: opt(num), weight: opt(num), order: opt(num), links: opt(list(obj({ id, kind: one('link', 'file', 'app', 'athkar'), label: str, value: str }))), minMode: opt(one('count', 'percent')), unit: str,
  items: list(obj({ id, text: str })), athkar: opt(obj({ source: id, collection: str })), parentId: opt(id), templateKey: opt(str),
  schedules: v => Array.isArray(v) && v.length > 0 && v.every(obj({ from: isDateKey, schedule: isSchedule })),
  pauses: list(obj({ from: isDateKey, to: opt(isDateKey) })), startDate: isDateKey, endDate: opt(isDateKey), khatmahId: opt(id), kLink: opt(obj({ id, ask: v => typeof v === 'boolean' })), createdAt: str, updatedAt: str,
});
const entry = obj({ id, habitId: id, date: isDateKey, value: num, target: num, min: opt(num), checked: list(str), done: v => typeof v === 'boolean', updatedAt: str, forced: opt(v => typeof v === 'boolean') });
const khatmah = obj({
  id, name: str, type: one('template', 'days', 'amount', 'custom'), templateId: opt(str), startDate: isDateKey,
  wirds: list(obj({ start: pos, end: pos })), position: pos, farthest: pos, createdAt: str, updatedAt: str, completedAt: opt(str), skips: opt(list(obj({ date: isDateKey, days: num }))),
});
const log = obj({ id, khatmahId: id, at: str, date: isDateKey, prev: pos, next: pos, kind: one('complete', 'stop', 'rewind'), wirds: list(num) });
const category = obj({ id, name: str, color: opt(str), icon: opt(v => typeof v === 'string' && v.length < 200_000), createdAt: str, updatedAt: str });
const markRec = obj({ id, marks: list(one('star', 'heart', 'like')) });

export interface Parsed { data: UserData; exportedAt: string }
/** نسخة الإصدار 1: التصنيف نص داخل العادة، وللختمة علامات أوراد لم تعد مستخدمة */
function upgradeV1(d: any) {
  const cats = new Map<string, Category>();
  const habits = (Array.isArray(d.habits) ? d.habits : []).map((h: any) => {
    const { category, ...rest } = h ?? {};
    if (typeof category === 'string' && category.trim()) {
      const name = category.trim();
      if (!cats.has(name)) cats.set(name, { id: `cat-${cats.size + 1}`, name, createdAt: h.createdAt ?? '', updatedAt: h.updatedAt ?? '' });
      rest.categoryId = cats.get(name)!.id;
    }
    return rest;
  });
  return { ...d, habits, categories: [...cats.values()], packs: [], marks: [] };
}
export function parseBackup(json: string): Parsed {
  let raw: any;
  try { raw = JSON.parse(json); } catch { throw new Error('الملف ليس JSON صالحًا.'); }
  if (raw?.app !== 'wird') throw new Error('هذا ليس ملف تصدير من تطبيق وِرد.');
  if (raw.schemaVersion !== 1 && raw.schemaVersion !== 2) throw new Error(`إصدار البيانات ${raw.schemaVersion} غير مدعوم (المدعوم 1 و2).`);
  let d = raw.data ?? {};
  if (raw.schemaVersion === 1) d = upgradeV1(d);
  const check = <T extends { id: string }>(name: string, arr: any, c: Check): T[] => {
    if (!Array.isArray(arr)) throw new Error(`قسم «${name}» مفقود.`);
    const bad = arr.findIndex(v => !c(v));
    if (bad >= 0) throw new Error(`سجل غير صالح في «${name}» رقم ${bad + 1}.`);
    if (new Set(arr.map((v: T) => v.id)).size !== arr.length) throw new Error(`معرّفات مكررة في «${name}».`);
    return arr;
  };
  const khatmahs = check<Khatmah>('الختمات', d.khatmahs, khatmah).map(({ ...k }: any) => { delete k.marks; return k as Khatmah; });
  const packs = (Array.isArray(d.packs) ? d.packs : []).map((p: any, i: number) => {
    if (!id(p?.id) || !str(p?.name) || !Array.isArray(p?.templates)) throw new Error(`حزمة غير صالحة رقم ${i + 1}.`);
    return { ...p, collections: parseCollection(p.collections) } as Pack;
  });
  const data: UserData = {
    habits: check<Habit>('العادات', d.habits, habit), entries: check<Entry>('سجل الإنجاز', d.entries, entry),
    khatmahs, logs: check<ReadingLog>('سجل القراءة', d.logs, log), settings: sanitizeSettings(d.settings),
    categories: check<Category>('التصنيفات', d.categories ?? [], category), packs, marks: check<MarkRec>('تمييز الأذكار', d.marks ?? [], markRec),
  };
  checkRelations(data);
  return { data, exportedAt: String(raw.exportedAt ?? '') };
}
export function checkRelations(d: UserData) {
  const habits = new Map(d.habits.map(h => [h.id, h]));
  const khatmahs = new Map(d.khatmahs.map(k => [k.id, k]));
  const cats = new Set(d.categories.map(c => c.id));
  for (const k of d.khatmahs) {
    const e = validateWirds(k.wirds, TOTAL_AYAHS);
    if (e.length) throw new Error(`أوراد الختمة «${k.name}» غير متصلة: ${e[0]}`);
  }
  for (const h of d.habits) {
    if (h.type === 'quran' ? !khatmahs.has(h.khatmahId ?? '') : h.khatmahId !== undefined) throw new Error(`العادة «${h.name}»: ارتباط الختمة غير سليم.`);
    if (h.categoryId && !cats.has(h.categoryId)) throw new Error(`العادة «${h.name}»: التصنيف غير موجود.`);
    if (h.type === 'athkar' && !h.athkar) throw new Error(`العادة «${h.name}»: مجموعة الأذكار غير محددة.`);
    if (h.parentId) {
      const seen = new Set([h.id]);
      for (let p = habits.get(h.parentId); ; p = habits.get(p.parentId ?? '')) {
        if (!p) throw new Error(`العادة «${h.name}»: المهمة الأم غير موجودة.`);
        if (p.type !== 'group') throw new Error(`العادة «${h.name}»: أمّها ليست مجموعة.`);
        if (seen.has(p.id)) throw new Error(`العادة «${h.name}»: دورة في المهام الداخلية.`);
        seen.add(p.id);
        if (!p.parentId) break;
      }
    }
  }
  const linked = d.habits.filter(h => h.khatmahId).map(h => h.khatmahId);
  if (new Set(linked).size !== linked.length) throw new Error('أكثر من عادة مرتبطة بالختمة نفسها.');
  for (const e of d.entries) {
    const h = habits.get(e.habitId);
    if (!h || h.type === 'quran' || h.type === 'group' || e.id !== `${e.habitId}|${e.date}`) throw new Error(`سجل إنجاز لا يرتبط بعادة صحيحة: ${e.id}`);
  }
  for (const l of d.logs) if (!khatmahs.has(l.khatmahId)) throw new Error('سجل قراءة لا يرتبط بأي ختمة.');
}
/** دمج: الأحدث تعديلًا يغلب، والسجلات تُجمع دون تكرار */
export function merge(current: UserData, incoming: UserData): UserData {
  const by = <T extends { id: string; updatedAt?: string }>(a: T[], b: T[]) => {
    const m = new Map(a.map(x => [x.id, x]));
    for (const x of b) { const o = m.get(x.id); if (!o || (x.updatedAt ?? '') > (o.updatedAt ?? '')) m.set(x.id, x); }
    return [...m.values()];
  };
  const khatmahs = by(current.khatmahs, incoming.khatmahs).map(k => {
    const far = [...current.khatmahs, ...incoming.khatmahs].filter(x => x.id === k.id).map(x => x.farthest);
    return { ...k, farthest: Math.max(...far) };
  });
  // عند وجود عادتين لختمة واحدة تبقى الأحدث
  const seen = new Set<string>();
  const habits = by(current.habits, incoming.habits).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter(h => !h.khatmahId || (!seen.has(h.khatmahId) && !!seen.add(h.khatmahId)));
  const marks = new Map(current.marks.map(m => [m.id, new Set(m.marks)]));
  for (const m of incoming.marks) marks.set(m.id, new Set([...(marks.get(m.id) ?? []), ...m.marks]));
  const keptKhatmah = new Set(khatmahs.map(k => k.id)), keptHabits = new Set(habits.map(h => h.id));
  const out: UserData = {
    habits: habits.filter(h => !h.parentId || keptHabits.has(h.parentId)),
    entries: by(current.entries, incoming.entries).filter(e => keptHabits.has(e.habitId)),
    khatmahs, logs: by(current.logs, incoming.logs).filter(l => keptKhatmah.has(l.khatmahId)), settings: current.settings,
    categories: by(current.categories, incoming.categories), packs: [...new Map([...current.packs, ...incoming.packs].map(p => [p.id, p])).values()],
    marks: [...marks].map(([id, s]) => ({ id, marks: [...s] as MarkRec['marks'] })),
  };
  checkRelations(out);
  return out;
}
