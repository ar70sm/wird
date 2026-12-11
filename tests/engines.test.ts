import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, resolveTemplate } from '../src/khatmah/templates';
import { splitByAmount, splitByDays, validateWirds, planByAmount } from '../src/khatmah/engine';
import { completeCurrent, dayProgress, khatmahRatio, movePosition, wirdStatus } from '../src/progress/engine';
import { isDue, applyAction, withSchedule, makeCtx, statusOf, isShown, streaks, isTask, taskState } from '../src/habits/engine';
import { parseBackup, serialize, merge } from '../src/backup/backup';
import { DEFAULT_SETTINGS } from '../src/storage/repo';
import { hijriParts, relativeLabel } from '../src/habits/dates';
import { sunsetMs, maghribDayKey } from '../src/time/sun';
import { parseCollection, parsePack, countPhrase, totalOf } from '../src/athkar/data';
import { BASE as LIB, buildTpl, instantiate, mergeDrafts, isTpl, fromLegacyTask } from '../src/habits/library';
import { readFileSync } from 'node:fs';
import { parseDataset } from '../src/quran/parse';
import { rangeInfo, sajdaNote } from '../src/quran/sajda';
import type { Dataset } from '../src/quran/types';
import type { Habit } from '../src/habits/types';
import { ATHKAR } from '../src/habits/library';
import { prayerTimes, currentPrayer } from '../src/time/prayer';
import { evalDate, fillText } from '../src/habits/formula';
import type { Khatmah } from '../src/khatmah/types';

// بنية اصطناعية للاختبار فقط: أعداد الآيات + كلمات وصفحات مولّدة. لا نص قرآني.
const COUNTS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
function fake(): Dataset {
  let first = 1, w = 0;
  const surahs = COUNTS.map((n, i) => { const s = { id: i + 1, name: `س${i + 1}`, ayahCount: n, revelation: 'مكية' as const, first }; first += n; return s; });
  const ayahs = surahs.flatMap(s => Array.from({ length: s.ayahCount }, (_, i) => {
    const c = 3 + ((s.first + i) % 7); const a = { surah: s.id, number: i + 1, global: s.first + i, text: '', basmala: 0, firstWord: w + 1, lastWord: w + c, page: 0 }; w += c; return a;
  }));
  const step = (n: number) => Array.from({ length: n }, (_, i) => 1 + Math.floor((i * ayahs.length) / n));
  const page = step(604); ayahs.forEach(a => { a.page = page.filter(p => p <= a.global).length; });
  return { version: 2, sajdas: [], surahs, ayahs, divisions: { juz: step(30), quarter: step(240), manzil: step(7), page }, totalWords: w, notice: '', sha256: { text: '', metadata: '' }, importedAt: '' };
}
const ds = fake();
const mk = (wirds: Khatmah['wirds']): Khatmah => ({ id: 'k', name: 'k', type: 'custom', startDate: '2026-01-01', wirds, position: 0, farthest: 0, createdAt: '', updatedAt: '' });

test('مجموع الآيات 6236', () => assert.equal(ds.ayahs.length, 6236));
test('القوالب الأربعة صالحة وبالأعداد المطلوبة', () => {
  const want: Record<string, number> = { sahaba: 7, juz: 30, maani29: 29, manazil24: 24 };
  for (const t of TEMPLATES) { const r = resolveTemplate(ds, t); assert.deepEqual(r.errors, [], t.id); assert.equal(r.wirds.length, want[t.id], t.id); }
});
test('حدود محددة: مقاطع المعاني', () => {
  const r = resolveTemplate(ds, TEMPLATES.find(t => t.id === 'maani29')!).wirds;
  assert.equal(r[0]!.end, ds.surahs[1]!.first + 140);
  assert.equal(r[1]!.end, ds.surahs[1]!.first + 251);
});
test('اكتشاف الفجوة والتداخل', () => {
  assert.ok(validateWirds([{ start: 2, end: 6236 }], 6236)[0]!.includes('الفاتحة'));
  assert.ok(validateWirds([{ start: 1, end: 10 }, { start: 12, end: 6236 }], 6236).some(e => e.includes('فجوة')));
  assert.ok(validateWirds([{ start: 1, end: 10 }, { start: 10, end: 6236 }], 6236).some(e => e.includes('يتداخل')));
  assert.ok(validateWirds([{ start: 1, end: 10 }], 6236).some(e => e.includes('غير مكتملة')));
});
test('التقسيم بالأيام والمقدار يغطي المصحف', () => {
  for (const u of ['page', 'quarter'] as const) {
    assert.deepEqual(validateWirds(splitByDays(ds, u, 20), 6236), []);
    assert.deepEqual(validateWirds(splitByAmount(ds, u, 4), 6236), []);
  }
  assert.equal(splitByDays(ds, 'page', 20).length, 20);
  assert.equal(splitByAmount(ds, 'page', 10).length, 61);
  const sizes = splitByDays(ds, 'page', 20).map(w => ds.ayahs[w.end - 1]!.page - ds.ayahs[w.start - 1]!.page + 1);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 2);
});
test('التقدم: إتمام، تجاوز، رجوع، سجل', () => {
  let k = mk(splitByDays(ds, 'quarter', 10));
  const total = 6236, d = (s: string) => `2026-01-${s}`;
  let m = completeCurrent(k, new Date(), d('01'), total, 'l1'); k = m.khatmah;
  assert.equal(k.position, k.wirds[0]!.end); assert.equal(wirdStatus(k, 0), 'completed'); assert.equal(wirdStatus(k, 1), 'reading');
  m = movePosition(k, k.wirds[3]!.end, 'stop', new Date(), d('02'), total, 'l2'); k = m.khatmah;
  assert.deepEqual([1, 2, 3].map(i => wirdStatus(k, i)), ['completed', 'completed', 'completed']);
  const far = k.farthest;
  m = movePosition(k, k.wirds[1]!.end, 'stop', new Date(), d('03'), total, 'l3'); k = m.khatmah;
  assert.equal(m.log!.kind, 'rewind'); assert.equal(k.farthest, far); assert.equal(wirdStatus(k, 2), 'reading');
  assert.ok(khatmahRatio(ds, k.position) > 0 && khatmahRatio(ds, k.position) < 1);
  m = movePosition(k, total, 'stop', new Date(), d('04'), total, 'l4'); assert.ok(m.khatmah.completedAt); assert.equal(khatmahRatio(ds, total), 1);
});
test('إنجاز اليوم مشتق من السجل فقط', () => {
  let k = mk(splitByDays(ds, 'page', 20)); const logs = [];
  const m = completeCurrent(k, new Date('2026-02-01T10:00:00Z'), '2026-02-01', 6236, 'a'); logs.push(m.log!); k = m.khatmah;
  assert.equal(dayProgress(ds, k, logs, '2026-02-01')!.done, true);
  const p2 = dayProgress(ds, k, logs, '2026-02-02')!; assert.equal(p2.index, 1); assert.equal(p2.done, false);
});
const habit = (o: Partial<Habit> = {}): Habit => ({ id: 'h', categoryId: undefined, name: 'x', description: '', category: '', type: 'count', target: 3, unit: '', items: [], schedules: [{ from: '2026-01-01', schedule: { kind: 'daily' } }], pauses: [], startDate: '2026-01-01', createdAt: '', updatedAt: '', ...o });
test('الجداول وتغيّرها لا يغيّر الماضي', () => {
  let h = habit({ schedules: [{ from: '2026-01-01', schedule: { kind: 'weekdays', days: [1] } }] });
  assert.equal(isDue(h, '2026-01-05'), true); assert.equal(isDue(h, '2026-01-06'), false); // 5 يناير 2026 اثنين
  h = habit({ schedules: [{ from: '2026-01-01', schedule: { kind: 'interval', every: 3 } }] });
  assert.deepEqual(['01', '02', '04'].map(x => isDue(h, `2026-01-${x}`)), [true, false, true]);
  const h2 = habit(); h2.schedules = withSchedule(h2, { kind: 'none' }, '2026-03-01');
  assert.equal(isDue(h2, '2026-02-28'), true); assert.equal(isDue(h2, '2026-03-02'), false);
  assert.equal(isDue(habit({ schedules: [{ from: '2026-01-01', schedule: { kind: 'monthdays', days: [31] } }] }), '2026-02-28'), false);
});
test('العدّ والإنجاز', () => {
  const h = habit(); let e = applyAction(h, undefined, '2026-01-01', { kind: 'set', value: 2 }); assert.equal(e.done, false);
  e = applyAction(h, e, '2026-01-01', { kind: 'set', value: 3 }); assert.equal(e.done, true);
  e = applyAction(h, e, '2026-01-01', { kind: 'set', value: -4 }); assert.equal(e.value, 0);
});
test('التصدير والاستيراد والتحقق والدمج', () => {
  const k = mk(splitByDays(ds, 'page', 5)); const now = new Date().toISOString();
  const q = habit({ id: 'q', type: 'quran', khatmahId: 'k', target: 1 });
  const data = { habits: [habit(), q], entries: [], khatmahs: [k], logs: [], settings: DEFAULT_SETTINGS, categories: [], packs: [], marks: [] };
  const json = serialize(data); const p = parseBackup(json); assert.equal(p.data.khatmahs.length, 1);
  assert.equal(JSON.parse(json).schemaVersion, 2);
  assert.throws(() => parseBackup('{'), /JSON/);
  assert.throws(() => parseBackup(JSON.stringify({ app: 'wird', schemaVersion: 9, data: {} })), /إصدار/);
  const bad = JSON.parse(json); bad.data.khatmahs[0].wirds[1].start += 1; assert.throws(() => parseBackup(JSON.stringify(bad)), /غير متصلة/);
  const bad2 = JSON.parse(json); bad2.data.habits[1].khatmahId = 'zz'; assert.throws(() => parseBackup(JSON.stringify(bad2)), /ارتباط/);
  assert.equal(merge(data, p.data).habits.length, 2); void now;
});

test('التاريخ الهجري المرجعي', () => { assert.deepEqual(hijriParts('2026-12-01'), { y: 1448, m: 6, d: 21 }); });
test('جداول هجرية وسنوية ومرة واحدة وتاريخ نهاية', () => {
  const dates = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10));
  const yearly = (month: number, day: number) => habit({ type: 'check', startDate: '2026-01-01', schedules: [{ from: '2026-01-01', schedule: { kind: 'yearly', month, day, calendar: 'hijri' } }] });
  for (const [m, d] of [[1, 10], [1, 9], [12, 9]] as const) assert.equal(dates.filter(x => isDue(yearly(m, d), x)).length, 1, `${m}/${d}`);
  const ashura = dates.find(x => isDue(yearly(1, 10), x))!; assert.ok(ashura >= '2026-06-20' && ashura <= '2026-06-30', ashura);
  const white = habit({ startDate: '2026-01-01', schedules: [{ from: '2026-01-01', schedule: { kind: 'monthdays', days: [13, 14, 15], calendar: 'hijri' } }] });
  const n = dates.filter(x => isDue(white, x)).length; assert.ok(n >= 35 && n <= 39, String(n));
  const greg = habit({ startDate: '2026-01-01', schedules: [{ from: '2026-01-01', schedule: { kind: 'yearly', month: 3, day: 15, calendar: 'gregorian' } }] });
  assert.deepEqual(dates.filter(x => isDue(greg, x)), ['2026-03-15']);
  const once = habit({ startDate: '2026-01-01', schedules: [{ from: '2026-01-01', schedule: { kind: 'once', date: '2026-05-05' } }] });
  assert.deepEqual(dates.filter(x => isDue(once, x)), ['2026-05-05']);
  const ending = habit({ endDate: '2026-01-10' }); assert.equal(isDue(ending, '2026-01-10'), true); assert.equal(isDue(ending, '2026-01-11'), false);
});
test('الحد الأدنى والهدف وحالات الإنجاز', () => {
  const h = habit({ target: 8, min: 6 }); const ctxOf = (v: number) => makeCtx([h], v < 0 ? [] : [applyAction(h, undefined, '2026-01-01', { kind: 'set', value: v })], () => null);
  const lv = (v: number) => statusOf(h, '2026-01-01', ctxOf(v));
  assert.deepEqual([lv(-1).level, lv(3).level, lv(6).level, lv(8).level], ['none', 'partial', 'min', 'full']);
  assert.equal(lv(6).done, true); assert.equal(lv(3).done, false); assert.ok(lv(6).ratio < 1);
  const noMin = habit({ target: 8 }); const e = applyAction(noMin, undefined, '2026-01-01', { kind: 'set', value: 6 });
  assert.equal(statusOf(noMin, '2026-01-01', makeCtx([noMin], [e], () => null)).level, 'partial');
});
test('المهام الداخلية: المجموعة تُنجز بإنجاز أبنائها المستحقين فقط', () => {
  const [g, ...kids] = buildTpl(LIB.find(t => t.id === 'prayer')!, ['ontime', 'athkar']).children!.slice(0, 1).flatMap(c => instantiate(c, { today: '2026-01-01', uid: (() => { let i = 0; return () => `id${i++}`; })() }));
  assert.equal(g!.type, 'group'); assert.equal(kids.length, 2);
  let ctx = makeCtx([g!, ...kids], [], () => null); assert.equal(isShown(g!, '2026-01-01', ctx), true); assert.equal(statusOf(g!, '2026-01-01', ctx).done, false);
  const es = kids.map(k => applyAction(k, undefined, '2026-01-01', { kind: 'toggle' }));
  ctx = makeCtx([g!, ...kids], es.slice(0, 1), () => null); assert.equal(statusOf(g!, '2026-01-01', ctx).level, 'partial');
  ctx = makeCtx([g!, ...kids], es, () => null); assert.equal(statusOf(g!, '2026-01-01', ctx).done, true);
});
test('قالب الصلاة: خمس صلوات بالمهام المختارة فقط', () => {
  const all = instantiate(buildTpl(LIB.find(t => t.id === 'prayer')!, ['ontime', 'takbir']), { today: '2026-01-01', uid: (() => { let i = 0; return () => `i${i++}`; })() });
  assert.equal(all.length, 1 + 5 + 10); assert.equal(all.filter(h => h.type === 'group').length, 6);
});
test('توزيع الورد الأخير القصير على الأوراد السابقة', () => {
  const plain = planByAmount(ds, 'page', 10); assert.equal(plain.wirds.length, 61); assert.equal(plain.lastUnits, 4); assert.equal(plain.shortLast, true);
  const spread = planByAmount(ds, 'page', 10, true); assert.equal(spread.wirds.length, 60);
  assert.deepEqual(spread.counts.slice(-5), [10, 11, 11, 11, 11]); assert.deepEqual(validateWirds(spread.wirds, 6236), []);
  const q = planByAmount(ds, 'quarter', 7, true); assert.equal(q.counts.reduce((a, b) => a + b, 0), 240); assert.deepEqual(validateWirds(q.wirds, 6236), []);
  assert.equal(planByAmount(ds, 'page', 4).shortLast, false);
});
test('حساب الغروب والمغرب', () => {
  const cairo = { lat: 30.0444, lon: 31.2357 }, mecca = { lat: 21.4225, lon: 39.8262 };
  const hm = (ms: number, off: number) => { const d = new Date(ms + off * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const c = hm(sunsetMs('2026-12-01', cairo)!, 2), m = hm(sunsetMs('2026-12-01', mecca)!, 3);
  assert.ok(Math.abs(c - (16 * 60 + 56)) <= 6, `cairo ${c}`); assert.ok(Math.abs(m - (17 * 60 + 36)) <= 6, `mecca ${m}`);
  const s = sunsetMs('2026-12-01', cairo)!;
  assert.equal(maghribDayKey(cairo, new Date(s - 600e3)), maghribDayKey(cairo, new Date(s - 600e3)));
  assert.equal(sunsetMs('2026-06-21', { lat: 89, lon: 0 }), null);
});
test('الإصدار 1 يُرقّى: التصنيف النصي يصبح تصنيفًا', () => {
  const v1 = { app: 'wird', schemaVersion: 1, exportedAt: '', data: { habits: [{ ...habit(), category: 'أذكار' }], entries: [], khatmahs: [], logs: [], settings: { id: 'main', theme: 'dark', fontSize: 30, lastPage: 3 } } };
  const p = parseBackup(JSON.stringify(v1)); assert.equal(p.data.categories[0]!.name, 'أذكار'); assert.equal(p.data.habits[0]!.categoryId, p.data.categories[0]!.id);
  assert.equal(p.data.settings.theme, 'dark'); assert.equal(p.data.settings.calendar, 'gregorian');
});
test('الحزم: ملف الأذكار المرفق ومجموعة مخصصة وأخطاء الصيغة', () => {
  const raw = JSON.parse(readFileSync('public/data/athkar.json', 'utf8')), c = parseCollection(raw);
  assert.equal(Object.keys(c).length, 133); assert.equal(Object.values(c).flat().length, 302);
  // النصوص حرفية كما في الملف
  for (const [t, v] of Object.entries<any>(raw)) v.Adhkar.forEach((a: any, i: number) => { assert.equal(c[t]![i]!.text, a.Text); assert.equal(c[t]![i]!.reference ?? '', a.Reference); });
  for (const n of [ATHKAR.morning, ATHKAR.evening, ATHKAR.sleep, ATHKAR.afterPrayer]) assert.ok(c[n], n);
  // ذكر ما بعد الصلاة: أربعة عدّادات 33 و33 و33 و1 = 100
  const tasbih = c[ATHKAR.afterPrayer]!.find(d => d.parts && d.parts.length === 4)!;
  assert.deepEqual(tasbih.parts!.map(p => p.count), [33, 33, 33, 1]); assert.equal(totalOf(tasbih), 100); assert.equal(tasbih.parts![1]!.label!.replace(/[\u064b-\u065f\u0670]/g, ''), 'الحمد لله'); assert.ok(tasbih.parts![1]!.text.startsWith('و'));
  assert.equal(Object.values(c).flat().filter(d => d.parts).length, 1);
  assert.equal(countPhrase('مَرَّةً وَاحِدَةً'), 1); assert.equal(countPhrase('بَعْدَ صَلَاةِ المَغْرِبِ وَالصُّبْحِ'), undefined);
  const pack = parsePack(JSON.stringify({ format: 'wird-pack-v1', name: 'ت', collections: { 'ورد': [{ id: 'a', text: 'x', counter: 3 }] }, templates: [{ name: 'ورد', collection: 'ورد', schedule: { kind: 'weekdays', days: [5] } }] }), 'x', 'file', 'p1');
  assert.equal(pack.templates.length, 1);
  assert.throws(() => parsePack(JSON.stringify({ format: 'wird-pack-v1', name: 'ت', collections: { a: [{ id: 'a', text: 'x', counter: 0 }] } }), 'x', 'f', 'p'), /counter/);
  assert.throws(() => parsePack(JSON.stringify({ format: 'wird-pack-v1', name: 'ت', collections: { a: [{ id: 'a', text: 'x' }] }, templates: [{ name: 'n', collection: 'zz' }] }), 'x', 'f', 'p'), /غير موجودة/);
  assert.throws(() => parsePack('{', 'x', 'f', 'p'), /JSON/);
});
test('بيانات Tanzil الحقيقية المضمّنة: التحقق والقوالب والسجدات', () => {
  const d = parseDataset(readFileSync('public/data/quran-uthmani.txt', 'utf8'), readFileSync('public/data/quran-data.xml', 'utf8'));
  assert.equal(d.ayahs.length, 6236); assert.equal(d.sajdas.length, 15); assert.equal(d.divisions.quarter.length, 240);
  for (const t of TEMPLATES) { const r = resolveTemplate(d as Dataset, t); assert.deepEqual(r.errors, [], t.id); }
  const sahaba = resolveTemplate(d as Dataset, TEMPLATES[0]!).wirds; assert.equal(sahaba[0]!.end, d.surahs[3]!.first + d.surahs[3]!.ayahCount - 1);
  assert.ok(TEMPLATES[0]!.hadith!.text.includes('كيف تحزبون القرآن'));
  assert.equal(sajdaNote(38, 24).disputed, true); assert.equal(sajdaNote(7, 206).text, 'سجدة تلاوة');
  const info = rangeInfo(d as Dataset, 1, 6236); assert.equal(info.sajdas.length, 15); assert.equal(info.quarters.length, 240);
  assert.equal(d.surahs[8]!.ayahCount, 129);
});
test('المعامل: مهمة بمعامل 3 وأخرى بمعامل 1 وتمت الأولى فقط = 75%', () => {
  const g = habit({ id: 'g', type: 'group' }), a = habit({ id: 'a', parentId: 'g', weight: 3 }), b = habit({ id: 'b', parentId: 'g' });
  const ea = applyAction(a, undefined, '2026-01-01', { kind: 'toggle' });
  const st = statusOf(g, '2026-01-01', makeCtx([g, a, b], [ea], () => null));
  assert.equal(st.ratio, 0.75); assert.equal(st.level, 'partial'); assert.equal(st.done, false);
});
test('الفرعية الجزئية تُضاف أولًا بأول (حتى دون الحد الأدنى): 100% و50% = 75%', () => {
  const g = habit({ id: 'g', type: 'group' }), a = habit({ id: 'a', parentId: 'g' }), b = habit({ id: 'b', parentId: 'g', type: 'count', target: 10, min: 8 });
  const ea = applyAction(a, undefined, '2026-01-01', { kind: 'toggle' }), eb = applyAction(b, undefined, '2026-01-01', { kind: 'set', value: 5 });
  assert.equal(statusOf(g, '2026-01-01', makeCtx([g, a, b], [ea, eb], () => null)).ratio, 0.75);
  // مجموعة داخل مجموعة
  const top = habit({ id: 't', type: 'group' }), sub = habit({ id: 's', type: 'group', parentId: 't' }), c = habit({ id: 'c', parentId: 's' }), d = habit({ id: 'd', parentId: 's' }), x = habit({ id: 'x', parentId: 't' });
  const ex = applyAction(x, undefined, '2026-01-01', { kind: 'toggle' }), ec = applyAction(c, undefined, '2026-01-01', { kind: 'toggle' });
  assert.equal(statusOf(top, '2026-01-01', makeCtx([top, sub, c, d, x], [ex, ec], () => null)).ratio, 0.75);
});
test('الحد الأدنى للمجموعة: بالعدد أو بالنسبة المرجّحة', () => {
  const mkG = (min: number, mode: 'count' | 'percent') => habit({ id: 'g', type: 'group', min, minMode: mode });
  const ks = [habit({ id: 'a', parentId: 'g', weight: 3 }), habit({ id: 'b', parentId: 'g' }), habit({ id: 'c', parentId: 'g' })];
  const doneIds = (ids: string[]) => ks.filter(k => ids.includes(k.id)).map(k => applyAction(k, undefined, '2026-01-01', { kind: 'toggle' }));
  const run = (g: Habit, ids: string[]) => statusOf(g, '2026-01-01', makeCtx([g, ...ks], doneIds(ids), () => null));
  // عدد: مهمتان من ثلاث
  assert.equal(run(mkG(2, 'count'), ['b', 'c']).done, true); assert.equal(run(mkG(2, 'count'), ['b', 'c']).level, 'min'); assert.equal(run(mkG(2, 'count'), ['b']).done, false);
  // نسبة 60%: المعامل 3 من مجموع 5 = 60%
  assert.equal(run(mkG(60, 'percent'), ['a']).done, true); assert.equal(run(mkG(60, 'percent'), ['b', 'c']).done, false);
  assert.equal(run(mkG(2, 'count'), ['a', 'b', 'c']).level, 'full');
});
test('الحد الأدنى للقائمة', () => {
  const items = ['1', '2', '3', '4'].map(id => ({ id, text: id }));
  const h = habit({ type: 'checklist', items, min: 2, minMode: 'count' });
  let e = applyAction(h, undefined, '2026-01-01', { kind: 'item', itemId: '1' });
  assert.equal(statusOf(h, '2026-01-01', makeCtx([h], [e], () => null)).level, 'partial');
  e = applyAction(h, e, '2026-01-01', { kind: 'item', itemId: '2' });
  const st = statusOf(h, '2026-01-01', makeCtx([h], [e], () => null)); assert.equal(st.level, 'min'); assert.equal(st.done, true);
  const hp = habit({ type: 'checklist', items, min: 50, minMode: 'percent' });
  e = applyAction(hp, applyAction(hp, undefined, '2026-01-01', { kind: 'item', itemId: '1' }), '2026-01-01', { kind: 'item', itemId: '2' });
  assert.equal(statusOf(hp, '2026-01-01', makeCtx([hp], [e], () => null)).level, 'min');
});
test('مواقيت الصلاة: الترتيب والمعقولية في القاهرة', () => {
  const t = prayerTimes('2026-12-07', { lat: 30.0444, lon: 31.2357 }, 'egypt', false);
  const local = (ms: number) => { const d = new Date(ms + 2 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const v = [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map(x => local(x!));
  assert.deepEqual([...v].sort((a, b) => a - b), v);
  assert.ok(v[2]! >= 11 * 60 + 45 && v[2]! <= 12 * 60 + 10, 'الظهر'); assert.ok(v[4]! >= 16 * 60 + 45 && v[4]! <= 17 * 60 + 15, 'المغرب');
  const u = prayerTimes('2026-12-07', { lat: 30.0444, lon: 31.2357 }, 'umm', false); assert.equal(u.isha! - u.maghrib!, 90 * 60e3);
  assert.ok(prayerTimes('2026-12-07', { lat: 30.0444, lon: 31.2357 }, 'egypt', true).asr! > t.asr!);
  const c = currentPrayer(t, t.dhuhr! + 3600e3); assert.equal(c.current, 'dhuhr'); assert.equal(c.next, 'asr');
});
test('معادلات التاريخ ووصف البعد', () => {
  assert.equal(evalDate('Date()+3', '2026-12-07'), '2026-12-10'); assert.equal(evalDate('Date() - 7', '2026-12-07'), '2026-11-30');
  assert.equal(evalDate('Date(2026-01-01)+10', '2026-12-07'), '2026-01-11'); assert.equal(evalDate('rm -rf', '2026-12-07'), null);
  assert.match(fillText('موعد {Date()+1}', '2026-12-07'), /٨/); assert.equal(fillText('{Date(x)}', '2026-12-07'), '{Date(x)}');
  assert.deepEqual(['2026-12-06', '2026-12-05', '2026-12-02', '2026-10-05', '2026-12-08'].map(d => relativeLabel(d, '2026-12-07')), ['قبل يوم', 'قبل يومين', 'قبل ٥ أيام', 'قبل ٦٣ يومًا', 'بعد يوم']);
});
test('«تم» على الأم تجعلها 100% دون تغيير التفاصيل وتُلغى بتعديل الأبناء؛ والسلسلة وأفضل سلسلة', () => {
  const g = habit({ id: 'g', type: 'group' }), a = habit({ id: 'a', parentId: 'g' }), b = habit({ id: 'b', parentId: 'g' });
  const eg = applyAction(g, undefined, '2026-01-01', { kind: 'toggle' });
  const st = statusOf(g, '2026-01-01', makeCtx([g, a, b], [eg], () => null)); assert.equal(st.ratio, 1); assert.equal(st.level, 'full');
  assert.equal(statusOf(a, '2026-01-01', makeCtx([g, a, b], [eg], () => null)).done, false);
  assert.equal(applyAction(g, eg, '2026-01-01', { kind: 'toggle' }).forced, false);
  const days = ['01', '02', '03', '05', '06', '07'].map(d => `2026-01-${d}`), ok = new Set(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-06', '2026-01-07']);
  const r = streaks('2026-01-01', d => days.includes(d), d => ok.has(d), '2026-01-07'); assert.equal(r.best, 3); assert.equal(r.current, 2);
});
test('المهام لمرة واحدة: الحالات الأربع', () => {
  const mk = (id: string, date: string) => habit({ id, startDate: date, schedules: [{ from: date, schedule: { kind: 'once', date } }] });
  const ts = [mk('o', '2026-12-01'), mk('d', '2026-12-07'), mk('u', '2026-12-09'), mk('x', '2026-12-02')];
  const done = applyAction(ts[3]!, undefined, '2026-12-02', { kind: 'toggle' });
  const ctx = makeCtx(ts, [done], () => null);
  assert.deepEqual(ts.map(t => isTask(t) && taskState(t, '2026-12-07', ctx)), ['overdue', 'due', 'upcoming', 'done']);
});

test('دمج خيارات القالب بالاسم: كل صلاة مرة واحدة وتُجمع مهامها', () => {
  const names = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
  const opt = (id: string, part: string) => ({ id, label: part, items: names.map(n => ({ name: n, type: 'group' as const, children: [{ name: part, type: 'check' as const }] })) });
  const tpl = { id: 't', label: 'ت', kind: 'habit' as const, root: { name: 'الصلاة', type: 'group' as const }, options: [opt('a', 'على وقتها'), opt('b', 'في المسجد')] };
  assert.equal(isTpl(tpl), true);
  const d = buildTpl(tpl, ['a', 'b']);
  assert.equal(d.children!.length, 5); assert.deepEqual(d.children![0]!.children!.map(c => c.name), ['على وقتها', 'في المسجد']);
  assert.equal(buildTpl({ ...tpl, mergeSame: false }, ['a', 'b']).children!.length, 10);
  // مهمة بسيطة مكررة تُضاف مرة واحدة، والبسيطة مع المركبة تصير مركبة
  const m = mergeDrafts([{ name: 'جواز', type: 'check' }, { name: 'جواز', type: 'check' }, { name: 'س', type: 'check' }, { name: 'س', type: 'group', children: [{ name: 'x', type: 'check' }] }]);
  assert.equal(m.length, 2); assert.equal(m[1]!.type, 'group');
  assert.equal(isTpl({ ...tpl, root: { name: 1 } }), false);
  const old = fromLegacyTask({ id: 'o', label: 'قديم', name: 'ن', description: '', type: 'check', target: 1, unit: '', items: [], date: 'Date()+3', links: [], options: [{ id: 'x', label: 'خيار', children: ['أ', 'ب'] }] });
  assert.equal(old!.kind, 'task'); assert.equal(old!.options![0]!.items.length, 2);
  const once = instantiate({ name: 'أم', type: 'group', children: [{ name: 'ابن', type: 'check' }] }, { today: '2026-01-01', uid: (() => { let i = 0; return () => `z${i++}`; })(), once: '2026-02-01' });
  assert.deepEqual(once.map(h => h.schedules[0]!.schedule), [{ kind: 'once', date: '2026-02-01' }, { kind: 'once', date: '2026-02-01' }]);
});
