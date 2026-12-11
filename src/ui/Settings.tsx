import { useEffect, useState } from 'react';
import { addPack, deleteAll, deletePack, importData, refreshAthkar, refreshDataset, saveSettings, uid, useStore, getState } from '../state/store';
import { parseBackup, serialize, type Parsed } from '../backup/backup';
import { parsePack, countDhikr, PackError } from '../athkar/data';
import { toKey, todayKey } from '../habits/dates';
import { sunsetMs } from '../time/sun';
import { Button, Card, ConfirmButton, ErrorList, Field, Icon, Seg, Tip } from './kit';
import { graphicAvailable } from './Times';
import { Title } from './kit';
import { DataImport, QuranExtras } from './DataSetup';
import { AthkarOptions } from './AthkarViewer';
import { PALETTES, resolvePalette } from './theme';
import { METHODS } from '../time/prayer';
import { DEFAULT_SETTINGS, type ColorKey } from '../storage/repo';
import { useInstall } from './install';

function download() {
  const { habits, entries, khatmahs, logs, settings, categories, packs, marks } = getState();
  const now = new Date();
  const json = serialize({ habits, entries, khatmahs, logs, categories, packs, marks, settings: { ...settings, lastExport: now.toISOString() } }, now);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `wird-backup-${todayKey()}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  void saveSettings({ lastExport: now.toISOString() });
}
const kb = (n: number) => `${Math.round(n / 1024).toLocaleString('ar-EG')} ك.ب`;
const Section = ({ title, children }: { title: string; children: any }) => <Card className="space-y-3"><h2 className="text-lg font-bold">{title}</h2>{children}</Card>;
const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: any }) =>
  <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={checked} onChange={(e: any) => onChange(e.target.checked)} /><span>{children}</span></label>;

function Appearance() {
  const { settings: c } = useStore();
  const dark = c.theme === 'dark' || (c.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const mode = dark ? 'dark' : 'light', pal = resolvePalette(c, dark), ov = c.colors[mode] as Partial<Record<ColorKey, string>>;
  const setColor = (k: ColorKey, v: string | null) => { const n = { ...ov }; if (v) n[k] = v; else delete n[k]; return saveSettings({ colors: { ...c.colors, [mode]: n } }); };
  const KEYS: [ColorKey, string][] = [['bg', 'الخلفية'], ['card', 'البطاقات'], ['ink', 'النص'], ['brand', 'اللون الرئيسي']];
  return <Section title="المظهر والألوان">
    <Field label="الوضع"><Seg label="الوضع" value={c.theme} onChange={v => saveSettings({ theme: v })} options={[['system', 'حسب الجهاز'], ['light', 'فاتح'], ['dark', 'داكن']]} /></Field>
    <fieldset className="space-y-2"><legend className="text-sm text-muted">الثيم (يغيّر ألوان التطبيق كلها: الخلفية والبطاقات والنص والحدود واللون الرئيسي)</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Object.entries(PALETTES).map(([id, t]) => { const q = dark ? t.dark : t.light; return <button key={id} type="button" aria-pressed={c.accent === id} onClick={() => saveSettings({ accent: id })}
          className="rounded-xl border-2 p-2 text-start" style={{ background: q.bg, color: q.ink, borderColor: c.accent === id ? q.brand : q.line }}>
          <span className="mb-1 block rounded-lg px-2 py-1 text-sm" style={{ background: q.card, border: `1px solid ${q.line}` }}>{t.name}</span>
          <span className="flex gap-1">{[q.brand, q.ink, q.muted, q.line].map((x, i) => <span key={i} className="size-4 rounded-full" style={{ background: x }} />)}</span></button>; })}
      </div></fieldset>
    <fieldset className="space-y-2"><legend className="text-sm text-muted">تخصيص ألوان الوضع {dark ? 'الداكن' : 'الفاتح'}</legend>
      <div className="flex flex-wrap items-center gap-3">
        {KEYS.map(([k, name]) => <label key={k} className="flex items-center gap-2 text-sm">{name}
          <input type="color" className="!h-9 !w-11 !p-0" aria-label={name} value={pal[k]} onChange={(e: any) => setColor(k, e.target.value)} />
          {ov[k] && <button type="button" className="text-xs underline" onClick={() => setColor(k, null)}>استعادة</button>}</label>)}
        {Object.keys(ov).length > 0 && <Button variant="soft" onClick={() => saveSettings({ colors: { ...c.colors, [mode]: {} } })}>إعادة ألوان هذا الوضع للثيم</Button>}
      </div></fieldset>
  </Section>;
}
const Row = ({ label, hint, children }: { label: string; hint?: any; children: any }) =>
  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="flex items-center gap-1.5">{label}{hint && <Tip>{hint}</Tip>}</span><span className="min-w-0">{children}</span></div>;
const CheckT = ({ checked, onChange, hint, children }: { checked: boolean; onChange: (v: boolean) => void; hint?: any; children: any }) =>
  <div className="flex items-center justify-between gap-2"><Check checked={checked} onChange={onChange}>{children}</Check>{hint && <Tip end>{hint}</Tip>}</div>;

function PrayerSettings() {
  const { settings: c } = useStore();
  const p = c.prayer, set = (v: Partial<typeof p>) => saveSettings({ prayer: { ...p, ...v } });
  const gOk = graphicAvailable(c);
  return <Section title="مواقيت الصلاة والرسم اليومي">
    <CheckT checked={p.show} onChange={v => set({ show: v })} hint="تظهر الصلوات في مربعات مع الوقت المتبقي على الصلاة الحالية. الحساب فلكي يعمل دون إنترنت والدقة نحو دقيقة إلى دقيقتين؛ تحقق من التقويم المحلي المعتمد في بلدك.">عرض الصلوات في الرئيسية</CheckT>
    {p.show && <Row label="موضع المربعات"><Seg label="موضع المربعات" value={p.pos} onChange={v => set({ pos: v })} options={[['above', 'فوق الرسم'], ['below', 'تحته']]} /></Row>}
    {gOk
      ? <CheckT checked={p.graphic} onChange={v => set({ graphic: v })} hint={<>رسم يبيّن علاقة اليوم الهجري بالميلادي. الأساس فيه هو التاريخ الذي اخترته للتطبيق. اليوم الهجري يبدأ عند المغرب وينتهي عند المغرب التالي فيمتد بين يومين ميلاديين، أما الميلادي فيبدأ عند منتصف الليل. توزَّع الصلوات على الرسم حسب وقتها، وتضغط على رمز الصلاة لمعرفة اسمها. تُكتب السنة الهجرية والميلادية مرة واحدة إن تكررت.</>}>إظهار رسم علاقة اليوم الهجري بالميلادي</CheckT>
      : <p className="flex items-center gap-2 text-muted">الرسم اليومي غير متاح مع التقويم الهجري بنظام الـ24 ساعة <Tip>اجعل بداية اليوم عند المغرب، أو اختر التاريخ الميلادي أساسًا، ليتاح الرسم.</Tip></p>}
    {(p.show || (p.graphic && gOk)) && <>
      <Row label="طريقة الحساب"><select value={p.method} onChange={(e: any) => set({ method: e.target.value })}>{Object.entries(METHODS).map(([id, m]) => <option key={id} value={id}>{m.name}</option>)}</select></Row>
      <CheckT checked={p.hanafi} onChange={v => set({ hanafi: v })} hint="يُحسب العصر حين يصير ظل الشيء مثليه.">العصر على المذهب الحنفي</CheckT>
      {!c.location && <p className="text-sm text-[var(--partial)]">يلزم تحديد الموقع أعلاه لحساب المواقيت.</p>}
    </>}
  </Section>;
}
function LocationSection() {
  const { settings: c } = useStore();
  const [edit, setEdit] = useState(false);
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [msg, setMsg] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [found, setFound] = useState<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const sunset = c.location ? sunsetMs(toKey(new Date()), c.location) : null;
  const open = () => { setLat(c.location ? String(c.location.lat) : ''); setLon(c.location ? String(c.location.lon) : ''); setMsg(''); setFound(null); setEdit(true); };
  async function searchCity() {
    setSearching(true); setMsg(''); setFound(null);
    try {
      const u = new URL('https://geocoding-api.open-meteo.com/v1/search');
      u.searchParams.set('name', city.trim()); u.searchParams.set('count', '10'); u.searchParams.set('language', 'ar'); u.searchParams.set('format', 'json');
      const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const q = country.trim().toLowerCase();
      const list = ((j.results ?? []) as any[]).filter(x => !q || `${x.country ?? ''} ${x.country_code ?? ''}`.toLowerCase().includes(q));
      setFound(list); if (!list.length) setMsg('لا نتائج؛ جرّب الاسم بالإنجليزية أو أدخل الإحداثيات.');
    } catch (e) { setMsg(`تعذر البحث (يلزم اتصال): ${(e as Error).message}. أدخل الإحداثيات يدويًا.`); }
    setSearching(false);
  }
  const saveLoc = (la: number, lo: number, label?: string) => {
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return setMsg('إحداثيات غير صالحة.');
    void saveSettings({ location: { lat: la, lon: lo, label } }); setEdit(false);
  };
  const loc = c.location;
  return <Section title="الموقع">
    <Row label="الموقع المحفوظ" hint="يُستخدم لحساب المغرب ومواقيت الصلاة محليًا على جهازك، ولا يُرسل لأي جهة. البحث بالاسم يرسل اسم المدينة فقط مرة واحدة إلى خدمة Open-Meteo ثم تُحفظ الإحداثيات هنا.">
      <span className="flex items-center gap-2"><b>{loc ? (loc.label || `${loc.lat}، ${loc.lon}`) : 'غير محدد'}</b>{!edit && <Button variant="soft" onClick={open}>تعديل</Button>}</span></Row>
    {loc && sunset !== null && !edit && <Row label="المغرب اليوم تقريبًا"><b>{new Date(sunset).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</b></Row>}
    {edit && <div className="space-y-2 rounded-xl bg-soft p-3">
      <div className="grid grid-cols-2 gap-2"><Field label="المدينة"><input value={city} placeholder="القاهرة" onChange={(e: any) => setCity(e.target.value)} onKeyDown={(e: any) => e.key === 'Enter' && city.trim() && searchCity()} /></Field>
        <Field label="البلد (اختياري)"><input value={country} placeholder="مصر" onChange={(e: any) => setCountry(e.target.value)} onKeyDown={(e: any) => e.key === 'Enter' && city.trim() && searchCity()} /></Field></div>
      <Button variant="soft" disabled={!city.trim() || searching} onClick={searchCity}>{searching ? 'جارٍ البحث…' : 'بحث'}</Button>
      {found && found.length > 0 && <ul className="space-y-1">{found.map((x, i) => <li key={i}><button type="button" className="w-full rounded-lg bg-card p-2 text-start"
        onClick={() => saveLoc(+x.latitude.toFixed(3), +x.longitude.toFixed(3), [x.name, x.admin1, x.country].filter(Boolean).join('، '))}>
        <b>{x.name}</b><span className="block text-xs text-muted">{[x.admin1, x.country].filter(Boolean).join('، ')} · {x.latitude.toFixed(2)}, {x.longitude.toFixed(2)}</span></button></li>)}</ul>}
      <div className="grid grid-cols-2 gap-2"><Field label="خط العرض"><input inputMode="decimal" dir="ltr" value={lat} onChange={(e: any) => setLat(e.target.value)} placeholder="30.04" /></Field>
        <Field label="خط الطول"><input inputMode="decimal" dir="ltr" value={lon} onChange={(e: any) => setLon(e.target.value)} placeholder="31.24" /></Field></div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => saveLoc(Number(lat), Number(lon), loc && Number(lat) === loc.lat && Number(lon) === loc.lon ? loc.label : undefined)} disabled={!lat || !lon}>حفظ</Button>
        <Button variant="soft" onClick={() => navigator.geolocation?.getCurrentPosition(p => saveLoc(+p.coords.latitude.toFixed(3), +p.coords.longitude.toFixed(3), 'موقع الجهاز'), () => setMsg('تعذر تحديد الموقع؛ أدخل الإحداثيات يدويًا.'))}>استخدم موقعي</Button>
        <Button variant="ghost" onClick={() => setEdit(false)}>إلغاء</Button>
      </div>
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
    </div>}
  </Section>;
}
function CalendarSettings() {
  const { settings: c } = useStore();
  return <Section title="التاريخ">
    <Row label="التاريخ الأساسي" hint="الهجري وفق تقويم أم القرى المدمج في المتصفح، وقد يختلف يومًا عن رؤية الهلال في بلدك.">
      <Seg label="التاريخ الأساسي" value={c.calendar} onChange={v => saveSettings({ calendar: v })} options={[['gregorian', 'ميلادي'], ['hijri', 'هجري']]} /></Row>
    {c.calendar === 'hijri' && <Row label="يبدأ اليوم من" hint="عند «المغرب» يبدأ اليوم الهجري من غروب الشمس ويُحسب وقته من موقعك. وإن لم يُحدَّد الموقع يبدأ اليوم من منتصف الليل. ومع «منتصف الليل» لا يتاح الرسم اليومي.">
      <Seg label="بداية اليوم" value={c.dayStart} onChange={v => saveSettings({ dayStart: v })} options={[['midnight', 'منتصف الليل'], ['maghrib', 'المغرب']]} /></Row>}
  </Section>;
}
function ReaderSettings() {
  const { settings: c, layout } = useStore();
  return <Section title="القارئ والمصحف والرئيسية">
    <Row label="طريقة العرض"><Seg label="طريقة العرض" value={c.readerView} onChange={v => saveSettings({ readerView: v })} options={[['page', 'صفحات'], ['surah', 'سور'], ['juz', 'أجزاء']]} /></Row>
    <CheckT checked={c.pageLayout} onChange={v => saveSettings({ pageLayout: v })} hint={<>عند التفعيل يتبع حجم الخط عرض الصفحة ولا يمكن تغييره بالأزرار. {layout ? `ملف التخطيط جاهز (${layout.goodPages.length} صفحة).` : 'يلزم استيراد ملف التخطيط من قسم بيانات المصحف، وإلا يُعرض النص العادي.'}</>}>تخطيط صفحة المدينة (الأسطر)</CheckT>
    <Check checked={c.surahInfo} onChange={v => saveSettings({ surahInfo: v })}>بيانات السورة بجوار اسمها</Check>
    <CheckT checked={c.sideBox} onChange={v => saveSettings({ sideBox: v })} hint="تظهر علامات الأرباع والسجدات (مع بيان من يعتمد كل سجدة) على هامش الصفحة.">علامات الأرباع والسجدات</CheckT>
    <Check checked={c.groupByCategory} onChange={v => saveSettings({ groupByCategory: v })}>تجميع مهام الرئيسية حسب التصنيف</Check>
    <Check checked={c.showKhatmahs} onChange={v => saveSettings({ showKhatmahs: v })}>عرض الختمات في الرئيسية أسفل المهام</Check>
  </Section>;
}
function AthkarSettings() {
  return <Section title="الأذكار"><AthkarOptions /></Section>;
}
function InstallCard() {
  const inst = useInstall();
  return <Section title="تثبيت التطبيق على الهاتف">
    {inst.installed ? <p>التطبيق مثبّت على هذا الجهاز ✓</p> : inst.canPrompt ? <Button onClick={inst.prompt}><Icon name="download" />تثبيت وِرد</Button>
      : inst.ios ? <p>في سفاري: اضغط زر «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».</p>
        : <p>من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يلزم فتح الموقع عبر HTTPS (أو localhost) ليظهر خيار التثبيت.</p>}
  </Section>;
}
function OfflineData() {
  const s = useStore();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [cache, setCache] = useState<string>('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    (async () => {
      try { const k = (await caches.keys()).find(x => x.startsWith('wird-')); setCache(k ? `${(await (await caches.open(k)).keys()).length} ملفًا` : 'غير مخزّن بعد'); } catch { setCache('غير متاح'); }
      try { setPersisted(await navigator.storage?.persisted?.()); } catch { /* تجاهل */ }
    })();
  }, [busy]);
  const run = (name: string, f: () => Promise<void>) => async () => {
    setBusy(name); setMsg('');
    try { await f(); setMsg('تم التحميل والتحقق وحُفظ على جهازك.'); } catch (e) { setMsg((e as Error).message || 'تعذر التحميل.'); }
    setBusy('');
  };
  const total = s.athkar ? countDhikr(s.athkar.collection) : 0;
  return <Section title="البيانات للعمل دون اتصال">
    <p className="text-sm text-muted">بعد تحميل هذه البيانات لا يحتاج التطبيق إلى أي اتصال. التحميل من موقع التطبيق نفسه ثم التحقق وحفظه في جهازك.</p>
    <ul className="space-y-2">
      <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3"><span>القرآن وبياناته: {s.dataset ? `✓ ${s.dataset.ayahs.length} آية` : 'غير محمّل'}</span>
        <Button variant="soft" disabled={!!busy} onClick={run('q', refreshDataset)}><Icon name="download" />{busy === 'q' ? 'جارٍ…' : s.dataset ? 'تحديث' : 'تحميل'}</Button></li>
      <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3"><span>الأذكار: {s.athkar ? `✓ ${total} ذكر · ${kb(s.athkar.bytes)}` : 'غير محمّلة'}</span>
        <Button variant="soft" disabled={!!busy} onClick={run('a', refreshAthkar)}><Icon name="download" />{busy === 'a' ? 'جارٍ…' : s.athkar ? 'تحديث' : 'تحميل'}</Button></li>
      <li className="rounded-xl bg-soft p-3">ملفات التطبيق المخزّنة للعمل دون اتصال: {cache || '…'}</li>
    </ul>
    {msg && <p role="status">{msg}</p>}
    {persisted === false && <Button variant="soft" onClick={async () => setPersisted(await navigator.storage.persist())}>طلب تخزين دائم من المتصفح</Button>}
    {persisted && <p className="text-sm">التخزين الدائم مفعّل.</p>}
  </Section>;
}
const SAMPLE = `{
  "format": "wird-pack-v1",
  "name": "أوراد الأسبوع",
  "description": "اختياري",
  "collections": {
    "ورد الجمعة": [
      { "id": "f1", "text": "اللهم صلّ وسلم على نبينا محمد", "counter": 100 }
    ]
  },
  "templates": [
    { "name": "ورد الجمعة", "collection": "ورد الجمعة",
      "schedule": { "kind": "weekdays", "days": [5] }, "category": "أوراد شرعية" }
  ]
}`;
function Packs() {
  const s = useStore();
  const [errors, setErrors] = useState<string[]>([]);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState('');
  const add = async (text: string, name: string, origin: string) => {
    try { const p = parsePack(text, name, origin, uid()); await addPack(p); setErrors([]); setOk(`أُضيفت «${p.name}»: ${Object.keys(p.collections).length} مجموعة، ${p.templates.length} قالب.`); }
    catch (e) { setOk(''); setErrors([e instanceof PackError || e instanceof Error ? e.message : 'تعذرت الإضافة.']); }
  };
  return <Section title="الحزم والأنواع المخصصة">
    <p className="text-sm text-muted">أضف مجموعة أذكار أو أوراد خاصة بك (بنفس شكل ملف الأذكار) مع قوالب مهام جاهزة، من ملف JSON أو رابط. تُجلب مرة واحدة ثم تُحفظ على جهازك، ولا تُنفَّذ أي شيفرة من الملف.</p>
    <Field label="من ملف JSON"><input type="file" accept=".json,application/json" onChange={async (e: any) => { const f = e.target.files[0]; if (f) await add(await f.text(), f.name.replace(/\.json$/i, ''), `file:${f.name}`); e.target.value = ''; }} /></Field>
    <Field label="من رابط (يلزم أن يسمح الخادم بالوصول CORS)"><div className="flex gap-2"><input dir="ltr" type="url" placeholder="https://…/pack.json" value={url} onChange={(e: any) => setUrl(e.target.value)} />
      <Button variant="soft" disabled={!/^https:\/\//.test(url) || busy} onClick={async () => { setBusy(true); try { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); await add(await r.text(), new URL(url).pathname.split('/').pop()!.replace(/\.json$/i, '') || 'حزمة', url); } catch (e) { setErrors([`تعذر جلب الرابط: ${(e as Error).message}`]); } setBusy(false); }}>جلب</Button></div></Field>
    <ErrorList errors={errors} />{ok && <p role="status">{ok}</p>}
    <ul className="space-y-2">{s.packs.filter(p => p.origin !== 'user').map(p => <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-soft p-3">
      <span className="min-w-0"><b>{p.name}</b><span className="block text-sm text-muted">{Object.keys(p.collections).length} مجموعة · {countDhikr(p.collections)} عنصر · {p.templates.length} قالب</span></span>
      <ConfirmButton label={<Icon name="trash" />} title="حذف الحزمة" confirmLabel="حذف" onConfirm={() => deletePack(p)} message={`تُحذف الحزمة «${p.name}» ومجموعاتها. العادات المرتبطة بها تبقى لكن يتعذر فتح أذكارها.`} /></li>)}</ul>
    <details><summary className="font-medium">شكل الحزمة (ويمكن توليدها بسكربت بايثون)</summary>
      <pre className="mt-2 overflow-auto whitespace-pre rounded-xl bg-soft p-3 text-xs" dir="ltr">{SAMPLE}</pre>
      <p className="mt-2 text-sm text-muted">يُقبل أيضًا ملف مجموعات مجرد بالشكل نفسه لملف الأذكار: {'{ "اسم المجموعة": [ { "id", "text", "counter" } ] }'}. يوجد في مجلد المشروع سكربت <span dir="ltr">scripts/make_pack.py</span> يحوّل ملف CSV إلى حزمة، وتفاصيل الصيغة في <span dir="ltr">docs/PACKS.md</span>. لا يشغّل التطبيق ملفات بايثون داخل المتصفح حفاظًا على الخصوصية؛ بل يستقبل الناتج JSON.</p></details>
  </Section>;
}

export function Settings() {
  const s = useStore();
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  async function choose(e: any) {
    const input = e.target, f = input.files[0];
    if (!f) return;
    setParsed(null); setErrors([]); setMessage('');
    try { setParsed(parseBackup(await f.text())); } catch (err) { setErrors([(err as Error).message]); }
    input.value = '';
  }
  async function apply(mode: 'replace' | 'merge') {
    try { await importData(parsed!.data, mode); setParsed(null); setMessage('تم الاستيراد.'); }
    catch (e) { setErrors([(e as Error).message]); }
  }
  const empty = !s.habits.length && !s.khatmahs.length;
  const d = parsed?.data;
  return <>
    <Title>الإعدادات والبيانات</Title>
    <a href="#/settings/help" className="flex items-center justify-between rounded-2xl border border-line bg-card p-4 font-bold text-brand"><span>تعليمات الاستخدام والإشادات</span><span aria-hidden>‹</span></a>
    <Appearance />
    <CalendarSettings />
    <LocationSection />
    <PrayerSettings />
    <ReaderSettings />
    <AthkarSettings />
    <InstallCard />
    <OfflineData />
    <Packs />
    <Section title="خصوصيتك والنسخ الاحتياطي">
      <p>بياناتك محفوظة في هذا المتصفح وحده، ولا تُرسل إلى أي خادم. قد تُفقد عند مسح بيانات الموقع أو تغيير المتصفح أو الجهاز، فصدّر نسخة احتياطية دوريًا.</p>
      <p className="text-sm text-muted">آخر تصدير: {s.settings.lastExport ? new Date(s.settings.lastExport).toLocaleString('ar-EG') : 'لم يحدث بعد'}</p>
      <Button onClick={download}>تصدير البيانات (JSON)</Button>
      <Field label="استيراد نسخة احتياطية"><input type="file" accept=".json,application/json" onChange={choose} /></Field>
      <ErrorList errors={errors} />
      {message && <p role="status">{message}</p>}
      {d && <div className="space-y-3 rounded-xl bg-soft p-3">
        <p>تاريخ التصدير: {new Date(parsed!.exportedAt).toLocaleString('ar-EG')}</p>
        <p>{d.habits.length} عادة · {d.categories.length} تصنيف · {d.entries.length} سجل إنجاز · {d.khatmahs.length} ختمة · {d.logs.length} سجل قراءة · {d.packs.length} حزمة</p>
        <div className="flex flex-wrap gap-2">
          {!empty && <Button onClick={() => apply('merge')}>دمج مع الحالية</Button>}
          {empty ? <Button onClick={() => apply('replace')}>استيراد</Button>
            : <ConfirmButton label="استبدال الحالية" title="استبدال البيانات" message="ستُحذف بياناتك الحالية ويحل محلها محتوى الملف." confirmLabel="استبدال" onConfirm={() => apply('replace')} extra={<Button variant="soft" onClick={download}>تصدير الحالية أولًا</Button>} />}
          <Button variant="ghost" onClick={() => setParsed(null)}>إلغاء</Button>
        </div>
        {!empty && <p className="text-sm text-muted">الدمج: تبقى النسخة الأحدث تعديلًا من كل سجل. تبقى إعداداتك الحالية.</p>}
      </div>}
    </Section>
    <Section title="بيانات المصحف والخط">
      {s.dataset && <details><summary>المصدر والبصمة وإعادة الاستيراد اليدوي</summary><div className="mt-2 space-y-3">
        <p className="break-all text-xs" dir="ltr">text SHA-256: {s.dataset.sha256.text}<br />metadata SHA-256: {s.dataset.sha256.metadata}</p>
        <pre className="whitespace-pre-wrap text-xs" dir="ltr">{s.dataset.notice || 'Tanzil.net'}</pre>
        <DataImport />
      </div></details>}
      <QuranExtras />
    </Section>
    <Section title="استعادة الإعدادات">
      <ConfirmButton label="استعادة الإعدادات الافتراضية" title="استعادة الإعدادات" confirmLabel="استعادة"
        message="تعود كل الإعدادات (المظهر والموقع والقارئ والأذكار…) إلى وضعها الأول. لا تُحذف عاداتك ولا ختماتك ولا قوالبك ولا مفضلة الأذكار." onConfirm={() => saveSettings({ ...DEFAULT_SETTINGS, templates: getState().settings.templates, athkarFavs: getState().settings.athkarFavs, lastExport: getState().settings.lastExport })} />
    </Section>
    <Section title="حذف جميع بياناتي">
      <ConfirmButton label="حذف كل البيانات" title="تأكيد الحذف" confirmLabel="احذف نهائيًا" onConfirm={async () => { await deleteAll(); setMessage('حُذفت بياناتك.'); }}
        message="ستُحذف العادات والتصنيفات والختمات والسجلات والحزم والإعدادات الشخصية، ولا يمكن التراجع. لا تُحذف بيانات المصحف والأذكار المضمّنة ولا ملفات التطبيق."
        extra={<Button onClick={download}>تصدير نسخة أولًا</Button>} />
    </Section>
  </>;
}
