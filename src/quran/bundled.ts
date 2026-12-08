import { parseDataset } from './parse';
import { TEMPLATES, resolveTemplate } from '../khatmah/templates';
import type { Dataset } from './types';

export const sha256 = async (t: string) => !crypto.subtle ? 'غير متاح' :
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

/** يبني المجموعة من ملفي Tanzil ويتحقق منها، سواء كانا مرفوعين أو مضمّنين */
export async function buildDataset(text: string, xml: string): Promise<Dataset> {
  const parsed = parseDataset(text, xml);
  const ds: Dataset = { ...parsed, sha256: { text: await sha256(text), metadata: await sha256(xml) }, importedAt: new Date().toISOString() };
  if (TEMPLATES.every(t => resolveTemplate(ds, t).errors.length)) throw new Error('فشل التحقق من جميع القوالب مع هذه البيانات.');
  return ds;
}
/** الملفان المضمّنان في التطبيق (data/): نسخ حرفية من Tanzil دون تعديل */
export async function loadBundled(): Promise<Dataset | null> {
  try {
    const [t, x] = await Promise.all(['./data/quran-uthmani.txt', './data/quran-data.xml'].map(async u => {
      const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.text();
    }));
    return await buildDataset(t!, x!);
  } catch { return null; }
}
