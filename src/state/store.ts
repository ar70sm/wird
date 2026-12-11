import { useSyncExternalStore } from 'react';
import * as repo from '../storage/repo';
import type { Op } from '../storage/db';
import { applyAction, descendants, entryId, isActive, isTask, taskDate, retarget, setActive, type Action } from '../habits/engine';
import { setDayRule, todayKey } from '../habits/dates';
import type { Category, Habit } from '../habits/types';
import { completeCurrent, lateDays, movePosition, type Move } from '../progress/engine';
import { TOTAL_AYAHS, type Khatmah } from '../khatmah/types';
import { merge } from '../backup/backup';
import type { Dataset, Layout } from '../quran/types';
import { loadBundled } from '../quran/bundled';
import { fetchBundledAthkar } from '../athkar/bundled';
import type { AthkarMark, Collection, Pack } from '../athkar/data';
import { maghribDayKey } from '../time/sun';
import { buildTpl, instantiate, mapText, baseCategory, type Draft, type Tpl } from '../habits/library';
import { evalDate, fillText } from '../habits/formula';

export interface State extends repo.UserData {
  ready: boolean; error: string; dataset?: Dataset; layout?: Layout; fontName?: string; athkar?: repo.AthkarFile;
}
let state: State = { ready: false, error: '', habits: [], entries: [], khatmahs: [], logs: [], settings: repo.DEFAULT_SETTINGS, categories: [], packs: [], marks: [] };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  if (patch.settings) applyDayRule(state.settings);
  listeners.forEach(f => f());
};
export const getState = () => state;
export const useStore = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f); }, getState);
export const uid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function applyDayRule(s: repo.Settings) {
  const loc = s.location;
  setDayRule(s.calendar === 'hijri' && s.dayStart === 'maghrib' && loc ? () => maghribDayKey(loc) : null);
}
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('wird');
async function applyFont(font?: { name: string; data: ArrayBuffer }) {
  for (const f of [...document.fonts]) if (f.family === 'WirdQuran') document.fonts.delete(f);
  if (!font) return;
  const face = new FontFace('WirdQuran', font.data);
  await face.load();
  document.fonts.add(face);
}
/** ترقية بيانات الإصدار السابق: التصنيف كان نصًا داخل العادة */
function legacyOps(d: repo.UserData): Op[] {
  const legacy = d.habits.filter(h => typeof (h as any).category === 'string');
  if (!legacy.length) return [];
  const cats = new Map(d.categories.map(c => [c.name, c]));
  const ops: Op[] = [];
  for (const h of legacy) {
    const { category, ...rest } = h as any;
    const name = String(category).trim();
    if (name && !cats.has(name)) {
      const now = new Date().toISOString(), c: Category = { id: uid(), name, createdAt: now, updatedAt: now };
      cats.set(name, c); ops.push({ store: 'categories', put: c });
    }
    ops.push({ store: 'habits', put: { ...rest, categoryId: name ? cats.get(name)!.id : undefined } });
  }
  return ops;
}
export async function init() {
  try {
    let user = await repo.loadUser();
    const ops = legacyOps(user);
    if (ops.length) { await repo.commit(ops); user = await repo.loadUser(); }
    const q = await repo.loadQuran();
    await applyFont(q.font).catch(() => {});
    // نسخ المصحف الأقدم بلا بيانات السجدات: تُحدَّث من الملفين المضمّنين بعد التحقق
    let dataset = q.dataset && q.dataset.version === 2 ? q.dataset : undefined;
    if (!dataset) {
      dataset = (await loadBundled()) ?? undefined;
      if (dataset) await repo.saveQuranFile({ id: 'dataset', value: dataset }).catch(() => {});
    }
    let athkar = q.athkar;
    if (!athkar || athkar.format !== 2) {
      try {
        const b = await fetchBundledAthkar();
        athkar = { collection: b.collection, bytes: b.bytes, importedAt: new Date().toISOString(), format: 2 };
        await repo.saveQuranFile({ id: 'athkar', value: athkar }).catch(() => {});
      } catch { /* تظهر رسالة في صفحة الأذكار */ }
    }
    set({ ...user, dataset, layout: dataset === q.dataset ? q.layout : undefined, fontName: q.font?.name, athkar, ready: true, error: '' });
  } catch (e) {
    set({ ready: true, error: `تعذر فتح التخزين المحلي: ${(e as Error)?.message ?? e}` });
  }
}
if (channel) channel.onmessage = () => void init();

// تُنفَّذ التعديلات بالتتابع حتى لا تتسابق النقرات السريعة
let queue: Promise<unknown> = Promise.resolve();
function mutate(build: () => Op[]): Promise<void> {
  const run = queue.then(async () => {
    try {
      await repo.commit(build());
      set({ ...(await repo.loadUser()), error: '' });
      channel?.postMessage(1);
    } catch (e) {
      set({ error: `لم يُحفظ التغيير: ${(e as Error)?.message ?? e}` });
      throw e;
    }
  });
  queue = run.catch(() => {});
  return run;
}
export const clearError = () => set({ error: '' });

// ---- العادات والتصنيفات
/** أي تعديل في مهمة فرعية يُلغي «تم» اليدوي على أمها وجدّتها… في ذلك اليوم */
function clearForced(h: Habit, date: string): Op[] {
  const ops: Op[] = [], byId = new Map(state.habits.map(x => [x.id, x]));
  for (let p = h.parentId ? byId.get(h.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) {
    const e = state.entries.find(x => x.id === entryId(p!.id, isTask(p!) ? taskDate(p!) : date));
    if (e?.forced) ops.push({ store: 'entries', del: e.id });
  }
  return ops;
}
export const logHabit = (h: Habit, date: string, a: Action) =>
  mutate(() => [{ store: 'entries', put: applyAction(h, state.entries.find(e => e.id === entryId(h.id, date)), date, a) }, ...clearForced(h, date)]);
export const saveHabit = (h: Habit) => mutate(() => {
  const e = state.entries.find(x => x.id === entryId(h.id, todayKey()));
  return [{ store: 'habits', put: h }, ...(e && h.type !== 'group' ? [{ store: 'entries', put: retarget(h, e) }] : []), ...clearForced(h, todayKey())];
});
/** حفظ عدة مهام معًا (مثل إعادة ترتيب المهام الداخلية) */
export const saveHabits = (hs: Habit[]) => mutate(() => [...hs.map(put => ({ store: 'habits', put })), ...(hs[0] ? clearForced(hs[0], todayKey()) : [])]);
/** نقل سجلات مهمة من تاريخ إلى آخر عند تغيير موعدها */
export const moveEntries = (habitId: string, from: string, to: string) => mutate(() => state.entries.filter(e => e.habitId === habitId && e.date === from).flatMap(e => [
  { store: 'entries', del: e.id }, { store: 'entries', put: { ...e, id: entryId(habitId, to), date: to } }]));
export const toggleActive = (h: Habit) => mutate(() => [{ store: 'habits', put: setActive(h, !isActive(h), todayKey()) }]);
export const deleteHabit = (h: Habit) => mutate(() => {
  const all = [h, ...descendants(h.id, state.habits)], ids = new Set(all.map(x => x.id));
  return [
    ...all.map(x => ({ store: 'habits', del: x.id })), ...state.entries.filter(e => ids.has(e.habitId)).map(e => ({ store: 'entries', del: e.id })),
    ...clearForced(h, todayKey()),
  ];
});
export const saveCategory = (c: Category) => mutate(() => [{ store: 'categories', put: c }]);
export const deleteCategory = (c: Category) => mutate(() => [
  { store: 'categories', del: c.id },
  ...state.habits.filter(h => h.categoryId === c.id).map(h => ({ store: 'habits', put: { ...h, categoryId: undefined, updatedAt: new Date().toISOString() } })),
]);
const ensureCategory = (c: { name: string; color?: string; icon?: string }): { id: string; ops: Op[] } => {
  const found = state.categories.find(x => x.name === c.name);
  if (found) return { id: found.id, ops: [] };
  const now = new Date().toISOString(), cat: Category = { id: uid(), name: c.name, color: c.color, icon: c.icon, createdAt: now, updatedAt: now };
  return { id: cat.id, ops: [{ store: 'categories', put: cat }] };
};
/** إضافة قالب (أساسي أو للمستخدم) بالخيارات المحددة؛ للمهام: بتاريخ واحد لكل العقد. يعيد معرّفات العادات التي أُنشئت */
export function addFromTpl(t: Tpl, selected: string[], over: { name?: string; date?: string } = {}) {
  return mutate(() => {
    const c = state.settings, today = todayKey();
    let draft = buildTpl(t, selected, { maghribFirst: c.calendar === 'hijri' && c.dayStart === 'maghrib' });
    draft = mapText(draft, x => fillText(x, today));
    if (over.name?.trim()) draft = { ...draft, name: over.name.trim() };
    const base = baseCategory(t.category), user = t.category ? state.categories.find(x => x.name === t.category) : undefined;
    const cat = t.category ? ensureCategory({ name: t.category, color: user?.color ?? base?.color, icon: user?.icon ?? base?.icon }) : undefined;
    const date = t.kind === 'task' ? (over.date || evalDate(t.date ?? '', today) || today) : undefined;
    const habits = instantiate(draft, { today, categoryId: cat?.id, uid, templateKey: t.id, once: date });
    return [...(cat?.ops ?? []), ...habits.map(put => ({ store: 'habits', put }))];
  });
}
export function addFromDraft(draft: Draft, cat: { name: string; color?: string; icon?: string } | undefined, templateKey?: string) {
  return mutate(() => {
    const c = cat ? ensureCategory(cat) : undefined;
    const habits = instantiate(draft, { today: todayKey(), categoryId: c?.id, uid, templateKey });
    return [...(c?.ops ?? []), ...habits.map(put => ({ store: 'habits', put }))];
  });
}
// ---- الختمات
export function quranHabit(k: Khatmah, categoryId?: string): Habit {
  const now = new Date().toISOString();
  return {
    id: uid(), name: `الورد القرآني – ${k.name}`, description: '', categoryId, type: 'quran', target: 1, unit: '', items: [],
    schedules: [{ from: k.startDate, schedule: { kind: 'daily' } }], pauses: [], startDate: k.startDate, khatmahId: k.id, createdAt: now, updatedAt: now,
  };
}
const quranCat = () => ensureCategory({ name: 'القرآن', color: '#3f5b35', icon: '📖' });
export const createKhatmah = (k: Khatmah) => mutate(() => { const c = quranCat(); return [...c.ops, { store: 'khatmahs', put: k }, { store: 'habits', put: quranHabit(k, c.id) }]; });
export const linkKhatmah = (k: Khatmah) => mutate(() => { if (state.habits.some(h => h.khatmahId === k.id)) return []; const c = quranCat(); return [...c.ops, { store: 'habits', put: quranHabit(k, c.id) }]; });
/** تعديل بيانات الختمة؛ موضع القراءة يبقى على مستوى الآية فلا يضيع التقدم عند إعادة التقسيم */
export const updateKhatmah = (k: Khatmah, patch: { name: string; startDate: string; wirds?: Khatmah['wirds'] }) => mutate(() => {
  const now = new Date().toISOString();
  const next: Khatmah = { ...k, name: patch.name, startDate: patch.startDate, wirds: patch.wirds ?? k.wirds, updatedAt: now };
  const h = state.habits.find(x => x.khatmahId === k.id);
  return [{ store: 'khatmahs', put: next }, ...(h ? [{ store: 'habits', put: {
    ...h, name: h.name === `الورد القرآني – ${k.name}` ? `الورد القرآني – ${patch.name}` : h.name, startDate: patch.startDate,
    schedules: [{ from: patch.startDate, schedule: { kind: 'daily' } }], updatedAt: now } }] : [])];
});
export const deleteKhatmah = (k: Khatmah) => mutate(() => [
  { store: 'khatmahs', del: k.id },
  ...state.habits.filter(h => h.khatmahId === k.id).map(h => ({ store: 'habits', del: h.id })),
  ...state.logs.filter(l => l.khatmahId === k.id).map(l => ({ store: 'logs', del: l.id })),
]);
function move(khatmahId: string, f: (k: Khatmah) => Move) {
  return mutate(() => {
    const k = state.khatmahs.find(x => x.id === khatmahId);
    if (!k) return [];
    const m = f(k);
    return m.log ? [{ store: 'khatmahs', put: m.khatmah }, { store: 'logs', put: m.log }] : [];
  });
}
export const completeWird = (id: string) => move(id, k => completeCurrent(k, new Date(), todayKey(), TOTAL_AYAHS, uid()));
/** البدء من جديد: تُسجَّل أيام التأخر كأيام متجاوزة ويصير الورد المتأخر ورد اليوم */
export const restartKhatmah = (id: string, today: string) => mutate(() => {
  const k = state.khatmahs.find(x => x.id === id);
  const n = k ? lateDays(k, today) : 0;
  return k && n > 0 ? [{ store: 'khatmahs', put: { ...k, skips: [...(k.skips ?? []), { date: today, days: n }], updatedAt: new Date().toISOString() } }] : [];
});
export const setPosition = (id: string, ayah: number) => move(id, k => movePosition(k, ayah, 'stop', new Date(), todayKey(), TOTAL_AYAHS, uid()));

// ---- الأذكار والحزم
export const toggleMark = (key: string, mark: AthkarMark) => mutate(() => {
  const rec = state.marks.find(m => m.id === key), has = rec?.marks.includes(mark);
  const marks = has ? rec!.marks.filter(m => m !== mark) : [...(rec?.marks ?? []), mark];
  return marks.length ? [{ store: 'marks', put: { id: key, marks } }] : [{ store: 'marks', del: key }];
});
export const addPack = (p: Pack) => mutate(() => [{ store: 'packs', put: p }]);
export const deletePack = (p: Pack) => mutate(() => [{ store: 'packs', del: p.id }]);
export async function refreshAthkar() {
  const b = await fetchBundledAthkar();
  const athkar = { collection: b.collection, bytes: b.bytes, importedAt: new Date().toISOString(), format: 2 };
  await repo.saveQuranFile({ id: 'athkar', value: athkar });
  set({ athkar }); channel?.postMessage(1);
}
export async function saveAthkarCollection(collection: Collection, bytes: number) {
  const athkar = { collection, bytes, importedAt: new Date().toISOString(), format: 2 };
  await repo.saveQuranFile({ id: 'athkar', value: athkar });
  set({ athkar }); channel?.postMessage(1);
}

// ---- الإعدادات والبيانات
export const saveSettings = (patch: Partial<repo.Settings>) => mutate(() => [{ store: 'settings', put: { ...state.settings, ...patch } }]);
export const importData = (d: repo.UserData, mode: 'replace' | 'merge') => mutate(() => repo.replaceOps(mode === 'merge' ? merge(state, d) : d));
export const deleteAll = () => mutate(() => repo.clearOps());

export async function saveDataset(d: Dataset) {
  await repo.saveQuranFile({ id: 'dataset', value: d });
  await repo.removeQuranFile('layout'); // التخطيط مرتبط بنص بعينه
  set({ dataset: d, layout: undefined }); channel?.postMessage(1);
}
export async function refreshDataset() {
  const d = await loadBundled();
  if (!d) throw new Error('تعذر تحميل ملفي المصحف من الموقع أو فشل التحقق منهما.');
  await saveDataset(d);
}
export async function saveLayout(l: Layout) { await repo.saveQuranFile({ id: 'layout', value: l }); set({ layout: l }); channel?.postMessage(1); }
export async function removeLayout() { await repo.removeQuranFile('layout'); set({ layout: undefined }); channel?.postMessage(1); }
export async function saveFont(file: File) {
  const font = { name: file.name, data: await file.arrayBuffer() };
  await applyFont(font);
  await repo.saveQuranFile({ id: 'font', value: font });
  set({ fontName: font.name }); channel?.postMessage(1);
}
export async function removeFont() { await repo.removeQuranFile('font'); await applyFont(); set({ fontName: undefined }); channel?.postMessage(1); }
