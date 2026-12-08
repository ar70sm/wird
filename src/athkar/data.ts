import { isSchedule } from '../habits/validate';
import type { Schedule } from '../habits/types';

/** جزء من الذكر له عدّاد خاص (مثل: سبحان الله 33) */
export interface Part { text: string; count: number; label?: string }
export interface Dhikr { id: string; text: string; counter: number; reference?: string; parts?: Part[] }
export type Collection = Record<string, Dhikr[]>;
export interface PackTemplate { name: string; description: string; collection: string; schedule: Schedule; category?: string }
export interface Pack { id: string; name: string; description: string; collections: Collection; templates: PackTemplate[]; origin: string; addedAt: string }
export type AthkarMark = 'star' | 'heart' | 'like';
export const MARKS: { id: AthkarMark; label: string; icon: string }[] = [
  { id: 'star', label: 'نجمة', icon: '⭐' }, { id: 'heart', label: 'قلب', icon: '❤️' }, { id: 'like', label: 'إعجاب', icon: '👍' },
];
export class PackError extends Error {}
const fail = (m: string): never => { throw new PackError(m); };

const norm = (t: string) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();
const COUNTS: Record<string, number> = {
  'مرة واحدة': 1, 'مرتين': 2, 'ثلاث مرات': 3, 'اربع مرات': 4, 'خمس مرات': 5, 'ست مرات': 6, 'سبع مرات': 7, 'عشر مرات': 10,
  'ثلاثا وثلاثين مرة': 33, 'اربعا وثلاثين مرة': 34, 'مائة مرة': 100,
};
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** يقرأ عبارة العدد بين القوسين (مثل «ثَلَاثًا وَثَلَاثِينَ مَرَّةً»)؛ يعيد undefined إن لم تكن عبارة عدد معروفة */
export function countPhrase(raw: string): number | undefined {
  const t = norm(raw);
  if (COUNTS[t]) return COUNTS[t];
  const m = t.replace(/[٠-٩]/g, c => String(AR_DIGITS.indexOf(c))).match(/^(\d{1,4}) (?:مرة|مرات)$/);
  return m ? Number(m[1]) : undefined;
}
/**
 * يقسّم الذكر إلى أجزاء بعدّاد لكل جزء إذا كان كل سطر فيه ينتهي بعبارة عدد بين قوسين.
 * وإذا كان السطر ذكرًا متعددًا مفصولًا بالفاصلة العربية وتبدأ أجزاؤه التالية بواو العطف وعدده أكثر من واحد
 * (سبحان الله، والحمد لله، والله أكبر (33 مرة)) صار لكل جزء عدّاده. النص الأصلي لا يُعدَّل أبدًا.
 */
export function splitParts(text: string): Part[] | undefined {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const parts: Part[] = [];
  for (const line of lines) {
    const m = line.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    const count = m ? countPhrase(m[2]!) : undefined;
    if (!m || !count || !m[1]!.trim()) return undefined;
    const body = m[1]!.trim(), segs = body.split('،').map(x => x.trim()).filter(Boolean);
    if (count > 1 && segs.length > 1 && segs.slice(1).every(x => x.startsWith('و'))) {
      segs.forEach((x, i) => parts.push({ text: x, count, label: i ? x.replace(/^و[\u064b-\u065f]*/, '') : x }));
    } else parts.push({ text: body, count });
  }
  return parts.length > 1 ? parts : undefined;
}
export const totalOf = (d: Dhikr) => (d.parts ? d.parts.reduce((n, p) => n + p.count, 0) : d.counter);

/** ملف «حصن المسلم»: { العنوان: { Audio, Adhkar: [ { Text, Count, Reference } ] } } */
function parseHisn(raw: Record<string, any>): Collection {
  const out: Collection = {};
  Object.entries(raw).forEach(([title, v], ti) => {
    if (!title.trim() || !Array.isArray(v?.Adhkar) || !v.Adhkar.length) fail(`«${title}»: يلزم وجود قائمة Adhkar غير فارغة.`);
    out[title] = (v.Adhkar as any[]).map((it, i) => {
      if (typeof it?.Text !== 'string' || !it.Text.trim()) fail(`«${title}» العنصر ${i + 1}: النص مفقود.`);
      const counter = it.Count === undefined ? 1 : it.Count;
      if (!Number.isInteger(counter) || counter < 1 || counter > 100000) fail(`«${title}» العنصر ${i + 1}: العدد غير صالح.`);
      const parts = splitParts(it.Text);
      return { id: `${ti + 1}.${i + 1}`, text: it.Text, counter, reference: typeof it.Reference === 'string' && it.Reference.trim() ? it.Reference : undefined, ...(parts ? { parts } : {}) } as Dhikr;
    });
  });
  return out;
}
/** صيغة المجموعة: { "اسم المجموعة": [ { id, text, counter, reference?, parts? } ] } أو صيغة حصن المسلم */
export function parseCollection(raw: any): Collection {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('المحتوى يجب أن يكون كائنًا مفاتيحه أسماء المجموعات.');
  const vals = Object.values(raw as Record<string, any>);
  if (vals.length && vals.every(v => v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.Adhkar))) return parseHisn(raw);
  const out: Collection = {}, ids = new Set<string>();
  for (const [name, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!name.trim() || !Array.isArray(list) || !list.length) fail(`المجموعة «${name}» يجب أن تكون قائمة غير فارغة.`);
    out[name] = (list as any[]).map((it, i) => {
      if (!it || typeof it.id !== 'string' || !it.id || typeof it.text !== 'string' || !it.text.trim()) fail(`«${name}» العنصر ${i + 1}: يلزم id و text.`);
      const counter = it.counter === undefined ? 1 : it.counter;
      if (!Number.isInteger(counter) || counter < 1 || counter > 100000) fail(`«${name}» العنصر ${i + 1}: counter يجب أن يكون عددًا صحيحًا موجبًا.`);
      if (ids.has(it.id)) fail(`معرّف مكرر: ${it.id}`);
      ids.add(it.id);
      let parts: Part[] | undefined;
      if (it.parts !== undefined) {
        if (!Array.isArray(it.parts) || it.parts.length < 2 || !it.parts.every((p: any) => typeof p?.text === 'string' && p.text.trim() && Number.isInteger(p.count) && p.count >= 1 && p.count <= 100000)) fail(`«${name}» العنصر ${i + 1}: parts غير صالحة.`);
        parts = it.parts.map((p: any) => ({ text: p.text, count: p.count, ...(typeof p.label === 'string' ? { label: p.label } : {}) }));
      }
      return { id: it.id, text: it.text, counter, ...(typeof it.reference === 'string' && it.reference ? { reference: it.reference } : {}), ...(parts ? { parts } : {}) };
    });
  }
  if (!Object.keys(out).length) fail('لا توجد مجموعات.');
  return out;
}
/** حزمة بصيغة wird-pack-v1، أو مجموعة مجردة (مثل ملف الأذكار) تُسمّى باسم الملف */
export function parsePack(json: string, fallbackName: string, origin: string, id: string): Pack {
  let raw: any;
  try { raw = JSON.parse(json); } catch { return fail('الملف ليس JSON صالحًا.'); }
  const now = new Date().toISOString();
  if (raw?.format === undefined) return { id, name: fallbackName, description: '', collections: parseCollection(raw), templates: [], origin, addedAt: now };
  if (raw.format !== 'wird-pack-v1') fail('صيغة الحزمة غير معروفة (المتوقع wird-pack-v1).');
  if (typeof raw.name !== 'string' || !raw.name.trim()) fail('اسم الحزمة مفقود.');
  const collections = parseCollection(raw.collections);
  const templates: PackTemplate[] = (Array.isArray(raw.templates) ? raw.templates : []).map((t: any, i: number) => {
    if (typeof t?.name !== 'string' || !t.name.trim()) fail(`القالب ${i + 1}: الاسم مفقود.`);
    if (!collections[t.collection]) fail(`القالب «${t.name}»: المجموعة «${t.collection}» غير موجودة في الحزمة.`);
    const schedule = t.schedule ?? { kind: 'daily' };
    if (!isSchedule(schedule)) fail(`القالب «${t.name}»: الجدول غير صالح.`);
    return { name: t.name.trim(), description: typeof t.description === 'string' ? t.description : '', collection: t.collection, schedule, category: typeof t.category === 'string' ? t.category : undefined };
  });
  return { id, name: raw.name.trim(), description: typeof raw.description === 'string' ? raw.description : '', collections, templates, origin, addedAt: now };
}
export const countDhikr = (c: Collection) => Object.values(c).reduce((n, l) => n + l.length, 0);
