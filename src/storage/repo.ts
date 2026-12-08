import { getAll, openDb, write, type Op } from './db';
import type { Category, Entry, Habit, TaskTemplate } from '../habits/types';
import type { Method } from '../time/prayer';
import type { Khatmah, ReadingLog } from '../khatmah/types';
import type { Dataset, Layout } from '../quran/types';
import type { AthkarMark, Collection, Pack } from '../athkar/data';
import type { Location } from '../time/sun';

export interface Settings {
  id: 'main'; theme: 'system' | 'light' | 'dark'; accent: string; fontSize: number; lastPage: number; lastExport?: string;
  calendar: 'gregorian' | 'hijri'; dayStart: 'midnight' | 'maghrib'; location?: Location;
  readerView: 'page' | 'surah' | 'juz'; pageLayout: boolean; surahInfo: boolean; sideBox: boolean; groupByCategory: boolean;
  athkar: { view: 'list' | 'single'; autoAdvance: boolean; tap: 'button' | 'page'; multi: 'nested' | 'text' | 'split'; showMeta: boolean };
  /** مفضلات الأذكار: عناوين المجموعات (source|title) */
  athkarFavs: string[];
  /** مواقيت الصلاة على الرئيسية، ورسم علاقة اليوم الهجري بالميلادي */
  prayer: { show: boolean; method: Method; hanafi: boolean; relation: boolean };
  /** تخصيص ألوان الثيم لكل وضع */
  colors: { light: Partial<Colors>; dark: Partial<Colors> };
  taskTemplates: TaskTemplate[];
}
export type ColorKey = 'bg' | 'card' | 'ink' | 'brand';
export type Colors = Record<ColorKey, string>
export const DEFAULT_SETTINGS: Settings = {
  id: 'main', theme: 'system', accent: 'green', fontSize: 28, lastPage: 1, calendar: 'gregorian', dayStart: 'midnight',
  readerView: 'page', pageLayout: false, surahInfo: true, sideBox: true, groupByCategory: true,
  athkar: { view: 'single', autoAdvance: true, tap: 'page', multi: 'nested', showMeta: true },
  athkarFavs: [], prayer: { show: false, method: 'egypt', hanafi: false, relation: true }, colors: { light: {}, dark: {} }, taskTemplates: [],
};
const HEX = /^#[0-9a-fA-F]{6}$/;
const cleanColors = (c: any): Partial<Colors> => Object.fromEntries((['bg', 'card', 'ink', 'brand'] as ColorKey[]).filter(k => HEX.test(c?.[k])).map(k => [k, c[k]]));
const isTaskTemplate = (t: any): t is TaskTemplate => !!t && typeof t.id === 'string' && typeof t.label === 'string' && typeof t.name === 'string' && typeof t.description === 'string'
  && ['check', 'count', 'quantity', 'checklist', 'athkar'].includes(t.type) && Number.isFinite(t.target) && typeof t.unit === 'string' && typeof t.date === 'string'
  && Array.isArray(t.items) && t.items.every((x: unknown) => typeof x === 'string') && Array.isArray(t.links)
  && t.links.every((l: any) => l && ['link', 'file', 'app'].includes(l.kind) && typeof l.label === 'string' && typeof l.value === 'string');
const one = <T,>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
/** يقبل أي كائن ويعيد إعدادات صالحة بالكامل (القيم غير الصالحة تعود للافتراضي) */
export function sanitizeSettings(r: any): Settings {
  const d = DEFAULT_SETTINGS, a = r?.athkar ?? {};
  const loc = r?.location, okLoc = loc && Math.abs(loc.lat) <= 90 && Math.abs(loc.lon) <= 180 && Number.isFinite(loc.lat) && Number.isFinite(loc.lon);
  return {
    id: 'main', theme: one(r?.theme, ['system', 'light', 'dark'], d.theme),
    accent: typeof r?.accent === 'string' && /^(green|teal|blue|purple|brown|rose|slate|sand|amoled|#[0-9a-fA-F]{6})$/.test(r.accent) ? r.accent : d.accent,
    fontSize: Number.isFinite(r?.fontSize) ? Math.min(60, Math.max(14, r.fontSize)) : d.fontSize,
    lastPage: Number.isInteger(r?.lastPage) && r.lastPage >= 1 && r.lastPage <= 604 ? r.lastPage : 1,
    lastExport: typeof r?.lastExport === 'string' ? r.lastExport : undefined,
    calendar: one(r?.calendar, ['gregorian', 'hijri'], d.calendar), dayStart: one(r?.dayStart, ['midnight', 'maghrib'], d.dayStart),
    location: okLoc ? { lat: loc.lat, lon: loc.lon, label: typeof loc.label === 'string' ? loc.label : undefined } : undefined,
    readerView: one(r?.readerView, ['page', 'surah', 'juz'], d.readerView),
    pageLayout: bool(r?.pageLayout, d.pageLayout), surahInfo: bool(r?.surahInfo, d.surahInfo), sideBox: bool(r?.sideBox, d.sideBox),
    groupByCategory: bool(r?.groupByCategory, d.groupByCategory),
    athkar: { view: one(a.view, ['list', 'single'], d.athkar.view), autoAdvance: bool(a.autoAdvance, d.athkar.autoAdvance), tap: one(a.tap, ['button', 'page'], d.athkar.tap),
      multi: one(a.multi, ['nested', 'text', 'split'], d.athkar.multi), showMeta: bool(a.showMeta, d.athkar.showMeta) },
    prayer: { show: bool(r?.prayer?.show, false), method: one(r?.prayer?.method, ['egypt', 'mwl', 'umm', 'isna', 'karachi'] as Method[], 'egypt'), hanafi: bool(r?.prayer?.hanafi, false), relation: bool(r?.prayer?.relation, true) },
    colors: { light: cleanColors(r?.colors?.light), dark: cleanColors(r?.colors?.dark) },
    taskTemplates: Array.isArray(r?.taskTemplates) ? r.taskTemplates.filter(isTaskTemplate).slice(0, 200) : [],
    athkarFavs: Array.isArray(r?.athkarFavs) ? [...new Set<string>(r.athkarFavs.filter((x: unknown) => typeof x === 'string' && x.length < 500))].slice(0, 500) : [],
  };
}
export interface MarkRec { id: string; marks: AthkarMark[] }
export interface UserData {
  habits: Habit[]; entries: Entry[]; khatmahs: Khatmah[]; logs: ReadingLog[]; settings: Settings;
  categories: Category[]; packs: Pack[]; marks: MarkRec[];
}
export const USER_STORES = { habits: 'id', entries: 'id', khatmahs: 'id', logs: 'id', settings: 'id', categories: 'id', packs: 'id', marks: 'id' };
// بيانات المستخدم وبيانات المصحف في قاعدتين منفصلتين، فحذف الأولى لا يمس الثانية
const user = openDb('wird-user', 2, USER_STORES);
const quran = openDb('wird-quran', 1, { files: 'id' });

export async function loadUser(): Promise<UserData> {
  const [habits, entries, khatmahs, logs, settings, categories, packs, marks] = await Promise.all([
    getAll<Habit>(user, 'habits'), getAll<Entry>(user, 'entries'), getAll<Khatmah>(user, 'khatmahs'), getAll<ReadingLog>(user, 'logs'),
    getAll<Settings>(user, 'settings'), getAll<Category>(user, 'categories'), getAll<Pack>(user, 'packs'), getAll<MarkRec>(user, 'marks'),
  ]);
  return { habits, entries, khatmahs, logs, settings: sanitizeSettings(settings[0]), categories, packs, marks };
}
export const commit = (ops: Op[]) => write(user, ops);
export const clearOps = (): Op[] => Object.keys(USER_STORES).map(store => ({ store, clear: true }));
export function replaceOps(d: UserData): Op[] {
  return [
    ...clearOps(),
    ...(['habits', 'entries', 'khatmahs', 'logs', 'categories', 'packs', 'marks'] as const).flatMap(store => d[store].map(put => ({ store, put }))),
    { store: 'settings', put: d.settings },
  ];
}
/** format 2 = ملف حصن المسلم (الأقدم يُستبدل بالمضمّن عند الفتح) */
export interface AthkarFile { collection: Collection; importedAt: string; bytes: number; format?: number }
type FileRec = { id: 'dataset'; value: Dataset } | { id: 'layout'; value: Layout } | { id: 'font'; value: { name: string; data: ArrayBuffer } } | { id: 'athkar'; value: AthkarFile };
export async function loadQuran() {
  const all = await getAll<FileRec>(quran, 'files');
  const pick = <K extends FileRec['id']>(id: K) => all.find(f => f.id === id)?.value as Extract<FileRec, { id: K }>['value'] | undefined;
  return { dataset: pick('dataset'), layout: pick('layout'), font: pick('font'), athkar: pick('athkar') };
}
export const saveQuranFile = (rec: FileRec) => write(quran, [{ store: 'files', put: rec }]);
export const removeQuranFile = (id: FileRec['id']) => write(quran, [{ store: 'files', del: id }]);
