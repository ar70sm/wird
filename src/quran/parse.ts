import { skeleton, splitWords } from './words';
import type { Ayah, Dataset, DivisionKind, Layout, Surah } from './types';

export class DataError extends Error {}
const fail = (m: string): never => { throw new DataError(m); };
export const COUNTS = { surahs: 114, ayahs: 6236, juz: 30, quarter: 240, manzil: 7, page: 604 } as const;

function elements(xml: string, tag: string): Record<string, string>[] {
  return [...xml.matchAll(new RegExp(`<${tag}\\s([^>]*?)/?>`, 'g'))].map(m =>
    Object.fromEntries([...m[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map(a => [a[1]!, a[2]!])));
}

export function parseDataset(textFile: string, xml: string): Omit<Dataset, 'sha256' | 'importedAt'> {
  const rawSuras = elements(xml, 'sura');
  if (rawSuras.length !== COUNTS.surahs) fail(`ملف البيانات الوصفية: المتوقع ${COUNTS.surahs} سورة، والموجود ${rawSuras.length}.`);
  let first = 1;
  const surahs: Surah[] = rawSuras.map((s, i) => {
    const ayahCount = Number(s.ayas);
    if (Number(s.index) !== i + 1 || !(ayahCount > 0) || !s.name || Number(s.start) !== first - 1)
      fail(`ملف البيانات الوصفية: بيانات السورة ${i + 1} غير سليمة.`);
    const out: Surah = { id: i + 1, name: s.name!, ayahCount, revelation: s.type === 'Medinan' ? 'مدنية' : 'مكية', first };
    first += ayahCount;
    return out;
  });
  if (first - 1 !== COUNTS.ayahs) fail(`مجموع الآيات ${first - 1} وليس ${COUNTS.ayahs}.`);

  const lines = textFile.replace(/^﻿/, '').split(/\r?\n/);
  const notice = lines.filter(l => l.startsWith('#')).join('\n');
  const rows = lines.filter(l => l.trim() && !l.startsWith('#'));
  if (rows.length !== COUNTS.ayahs)
    fail(`ملف النص: المتوقع ${COUNTS.ayahs} آية، والموجود ${rows.length}. اختر صيغة «Text (with aya numbers)».`);

  const ayahs: Ayah[] = [];
  let word = 0, basmalaRef = '';
  for (const s of surahs) for (let n = 1; n <= s.ayahCount; n++) {
    const g = s.first + n - 1;
    const m = /^(\d+)\|(\d+)\|(.+)$/.exec(rows[g - 1]!);
    if (!m || Number(m[1]) !== s.id || Number(m[2]) !== n) fail(`ملف النص: السطر ${g} لا يطابق الآية ${s.id}:${n}.`);
    const text = m![3]!;
    const words = splitWords(text);
    let basmala = 0;
    if (g === 1) basmalaRef = skeleton(words.join(''));
    else if (n === 1 && s.id !== 9 && words.length > 4 && skeleton(words.slice(0, 4).join('')) === basmalaRef) basmala = 4;
    const count = words.length - basmala;
    if (count < 1) fail(`الآية ${s.id}:${n} لا تحتوي كلمات.`);
    ayahs.push({ surah: s.id, number: n, global: g, text, basmala, firstWord: word + 1, lastWord: word + count, page: 0 });
    word += count;
  }
  // الرسم العثماني يتميز بكثرة همزة الوصل والألف الخنجرية؛ الإملائي لا يحويهما
  const wasla = ayahs.filter(a => a.text.includes('ٱ')).length;
  const dagger = ayahs.filter(a => a.text.includes('ٰ')).length;
  if (wasla < 3000 || dagger < 2000) fail('النص ليس بالرسم العثماني. اختر «Uthmani» من صفحة تنزيل Tanzil.');
  const noBasmala = surahs.filter(s => s.id !== 1 && s.id !== 9 && !ayahs[s.first - 1]!.basmala);
  if (noBasmala.length) fail(`تعذر تمييز البسملة في أول ${noBasmala.length} سورة. تأكد من استخدام ملف Tanzil الأصلي.`);

  const division = (tag: string, kind: DivisionKind) => {
    const list = elements(xml, tag).map((e, i) => {
      const s = surahs[Number(e.sura) - 1], a = Number(e.aya);
      if (Number(e.index) !== i + 1 || !s || !(a >= 1 && a <= s.ayahCount)) fail(`ملف البيانات الوصفية: قسم ${tag} رقم ${i + 1} غير صالح.`);
      return s!.first + a - 1;
    });
    if (list.length !== COUNTS[kind] || list[0] !== 1 || list.some((v, i) => i > 0 && v <= list[i - 1]!))
      fail(`ملف البيانات الوصفية: تقسيم ${tag} غير مكتمل أو غير مرتب.`);
    return list;
  };
  const divisions = { juz: division('juz', 'juz'), quarter: division('quarter', 'quarter'), manzil: division('manzil', 'manzil'), page: division('page', 'page') };
  const sajdas = elements(xml, 'sajda').map((e, i) => {
    const su = surahs[Number(e.sura) - 1], a = Number(e.aya);
    if (!su || !(a >= 1 && a <= su.ayahCount)) fail(`ملف البيانات الوصفية: سجدة رقم ${i + 1} غير صالحة.`);
    return su!.first + a - 1;
  });
  if (sajdas.length !== 15 || sajdas.some((v, i) => i > 0 && v <= sajdas[i - 1]!)) fail('ملف البيانات الوصفية: السجدات يجب أن تكون خمس عشرة مرتبة.');
  let p = 0;
  for (const a of ayahs) { while (p < divisions.page.length && divisions.page[p]! <= a.global) p++; a.page = p; }
  return { version: 2, surahs, ayahs, divisions, sajdas, totalWords: word, notice };
}

/** استيراد تخطيط الأسطر من ملف أنتجه scripts/fetch-layout.mjs. تُقبل الصفحة فقط إن طابقت كل كلماتها */
export function parseLayout(json: string, ds: Pick<Dataset, 'surahs' | 'ayahs'>): Layout {
  let raw: any;
  try { raw = JSON.parse(json); } catch { fail('ملف التخطيط ليس JSON صالحًا.'); }
  if (raw?.format !== 'wird-layout-v1' || !Array.isArray(raw.words) || typeof raw.source !== 'string') fail('صيغة ملف التخطيط غير معروفة.');
  const buckets: ([number, number, number][])[] = ds.ayahs.map(() => []);
  for (const w of raw.words) {
    const [s, a, pos, page, line] = w as number[];
    const su = ds.surahs[s! - 1];
    if (!su || !(a! >= 1 && a! <= su.ayahCount) || !(page! >= 1 && page! <= 604) || !(line! >= 1 && line! <= 15)) fail('ملف التخطيط يحوي قيمة خارج النطاق.');
    buckets[su!.first + a! - 2]!.push([pos!, page!, line!]);
  }
  const bad = new Set<number>();
  const ayahs = ds.ayahs.map((a, i) => {
    const b = buckets[i]!.sort((x, y) => x[0] - y[0]);
    const ok = b.length === a.lastWord - a.firstWord + 1 && b.every((x, k) => x[0] === k + 1 && x[1] === a.page);
    if (!ok) { bad.add(a.page); b.forEach(x => bad.add(x[1])); return null; }
    return b.map(x => [x[1], x[2]] as [number, number]);
  });
  const goodPages = Array.from({ length: 604 }, (_, i) => i + 1).filter(p => !bad.has(p));
  if (!goodPages.length) fail('لا تطابق أي صفحة في ملف التخطيط بيانات النص؛ تأكد من رقم المصحف المستخدم.');
  return { source: raw.source, ayahs, goodPages, importedAt: new Date().toISOString() };
}
