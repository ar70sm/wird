import { parseCollection, type Collection } from './data';
/** مجموعة الأذكار المضمّنة (data/athkar.json): نسخة حرفية من الملف المرفق */
export async function fetchBundledAthkar(): Promise<{ collection: Collection; bytes: number }> {
  const r = await fetch('./data/athkar.json', { cache: 'reload' });
  if (!r.ok) throw new Error(`تعذر تحميل ملف الأذكار (${r.status}).`);
  const text = await r.text();
  return { collection: parseCollection(JSON.parse(text)), bytes: new TextEncoder().encode(text).length };
}
