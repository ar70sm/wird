import { useState } from 'react';
import { addPack, deletePack, saveSettings, uid, useStore } from '../state/store';
import { findCollection, itemKey, sourcesOf, type Source } from '../athkar/sources';
import type { Dhikr, Pack } from '../athkar/data';
import { Button, Card, ConfirmButton, Empty, ErrorList, Field, Icon, LinkButton, Modal, Title } from './kit';
import { AthkarViewer, toItems } from './AthkarViewer';

interface Entry { src: Source; name: string; list: Dhikr[]; user: boolean; pack?: Pack }
const normalize = (t: string) => t.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا');

/** محرر قسم شخصي: أذكار من صنعك أو منسوخة من قاعدة الأذكار، وعدّاد لكل ذكر */
function SectionEditor({ pack, onClose }: { pack?: Pack; onClose: () => void }) {
  const s = useStore();
  const [name, setName] = useState(pack?.name ?? '');
  const [items, setItems] = useState<Dhikr[]>(pack ? Object.values(pack.collections)[0]! : []);
  const [errors, setErrors] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const builtin = s.athkar?.collection ?? {};
  const t = normalize(q.trim());
  const found = !picking || !t ? [] : Object.entries(builtin).flatMap(([title, list]) => list.map(d => ({ title, d })))
    .filter(({ title, d }) => normalize(title).includes(t) || normalize(d.text).includes(t)).slice(0, 30);
  const patch = (id: string, p: Partial<Dhikr>) => setItems(items.map(x => (x.id === id ? { ...x, ...p } : x)));
  const move = (i: number, d: number) => { const a = [...items], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; setItems(a); };
  async function save() {
    const errs: string[] = [];
    const n = name.trim();
    if (!n) errs.push('اكتب اسم القسم.');
    if (s.packs.some(p => p.origin === 'user' && p.id !== pack?.id && p.name === n)) errs.push('يوجد قسم بهذا الاسم.');
    if (!items.length) errs.push('أضف ذكرًا واحدًا على الأقل.');
    items.forEach((d, i) => { if (!d.text.trim()) errs.push(`الذكر ${i + 1}: النص فارغ.`); if (!(Number.isInteger(d.counter) && d.counter >= 1)) errs.push(`الذكر ${i + 1}: العدد يجب أن يكون صحيحًا موجبًا.`); });
    setErrors(errs);
    if (errs.length) return;
    await addPack({ id: pack?.id ?? uid(), name: n, description: '', collections: { [n]: items }, templates: [], origin: 'user', addedAt: pack?.addedAt ?? new Date().toISOString() });
    onClose();
  }
  return <Modal wide title={pack ? 'تعديل القسم' : 'قسم أذكار جديد'} onClose={onClose}>
    <Field label="اسم القسم"><input value={name} placeholder="مثل: أذكاري بعد الفجر" onChange={(e: any) => setName(e.target.value)} /></Field>
    <ul className="space-y-3">{items.map((d, i) => <li key={d.id} className="space-y-2 rounded-xl border border-line p-2">
      <textarea aria-label={`نص الذكر ${i + 1}`} rows={3} value={d.text} onChange={(e: any) => patch(d.id, { text: e.target.value })} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm">العدد <input type="number" min="1" className="!w-20" value={d.counter} disabled={!!d.parts} onChange={(e: any) => patch(d.id, { counter: Math.floor(Number(e.target.value)) })} /></label>
        {d.parts && <span className="text-xs text-muted">ذكر بأجزاء ({d.parts.map(p => p.count).join('+')})</span>}
        <span className="ms-auto flex gap-1">
          <Button variant="ghost" aria-label="تحريك للأعلى" disabled={!i} onClick={() => move(i, -1)}><Icon name="up" /></Button>
          <Button variant="ghost" aria-label="تحريك للأسفل" disabled={i === items.length - 1} onClick={() => move(i, 1)}><Icon name="down" /></Button>
          <Button variant="ghost" aria-label="حذف الذكر" onClick={() => setItems(items.filter(x => x.id !== d.id))}><Icon name="trash" /></Button></span>
      </div>
      <details><summary className="text-sm text-muted">المصدر أو الفضل (اختياري)</summary>
        <textarea aria-label="المصدر أو الفضل" rows={2} value={d.reference ?? ''} onChange={(e: any) => patch(d.id, { reference: e.target.value || undefined })} /></details>
    </li>)}</ul>
    <div className="flex flex-wrap gap-2">
      <Button variant="soft" onClick={() => setItems([...items, { id: uid(), text: '', counter: 1 }])}><Icon name="plus" />ذكر من عندي</Button>
      <Button variant="soft" onClick={() => setPicking(!picking)}>{picking ? 'إخفاء البحث' : 'إضافة من قاعدة الأذكار'}</Button>
    </div>
    {picking && <div className="space-y-2 rounded-xl bg-soft p-2">
      <input type="search" aria-label="بحث في قاعدة الأذكار" placeholder="ابحث بالعنوان أو بالنص" value={q} onChange={(e: any) => setQ(e.target.value)} />
      <ul className="max-h-60 space-y-2 overflow-auto">{found.map(({ title, d }) => <li key={d.id} className="flex items-start gap-2 rounded-lg bg-card p-2">
        <span className="min-w-0 flex-1"><span className="block text-xs text-muted">{title}</span><span className="line-clamp-2 text-sm">{d.text}</span></span>
        <Button variant="soft" aria-label="إضافة هذا الذكر" onClick={() => setItems([...items, { ...d, id: uid() }])}><Icon name="plus" /></Button></li>)}
        {t && !found.length && <li className="text-sm text-muted">لا نتائج.</li>}</ul></div>}
    <ErrorList errors={errors} />
    <div className="flex flex-wrap justify-end gap-2">
      {pack && <ConfirmButton label="حذف القسم" title="حذف القسم" confirmLabel="حذف" message={`يُحذف القسم «${pack.name}» وأذكاره. المهام المرتبطة به يتعذر فتح أذكارها.`} onConfirm={async () => { await deletePack(pack); onClose(); }} />}
      <Button variant="soft" onClick={onClose}>إلغاء</Button><Button onClick={save}>حفظ</Button></div>
  </Modal>;
}

export function AthkarPage({ view, query }: { view: boolean; query: URLSearchParams }) {
  const s = useStore();
  const sources = sourcesOf(s.athkar, s.packs);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Pack | 'new' | null>(null);
  const favs = s.settings.athkarFavs;
  const multi = s.settings.athkar.multi;

  if (view) {
    const src = sources.find(x => x.id === query.get('s')), name = query.get('c') ?? '';
    const found = findCollection(src?.collection, name);
    return <>
      <Title action={<LinkButton variant="soft" href="#/athkar">كل الأذكار</LinkButton>}>{found?.name ?? name}</Title>
      {found ? <AthkarViewer items={toItems(src!.id, found.list, undefined, multi)} /> : <Empty title="المجموعة غير موجودة"><LinkButton href="#/athkar">العودة</LinkButton></Empty>}
    </>;
  }
  if (!sources.length) return <><Title>الأذكار</Title><Empty title="ملف الأذكار غير محمّل"><p className="text-muted">حمّله من الإعدادات ← البيانات للعمل دون اتصال.</p><LinkButton href="#/settings">الإعدادات</LinkButton></Empty></>;
  const t = normalize(q.trim());
  const entries: Entry[] = sources.flatMap(src => {
    const pack = s.packs.find(p => p.id === src.id);
    return Object.entries(src.collection).map(([name, list]) => ({ src, name, list, user: pack?.origin === 'user', pack }));
  }).filter(e => !t || normalize(e.name).includes(t) || e.list.some(d => normalize(d.text).includes(t)));
  const favKey = (e: Entry) => itemKey(e.src.id, e.name);
  const favorites = entries.filter(e => favs.includes(favKey(e)));
  const rest = entries.filter(e => !favs.includes(favKey(e)));
  const mine = rest.filter(e => e.user);
  const toggleFav = (e: Entry) => saveSettings({ athkarFavs: favs.includes(favKey(e)) ? favs.filter(x => x !== favKey(e)) : [...favs, favKey(e)] });
  const row = (e: Entry) => <li key={favKey(e)} className="flex items-stretch gap-1 rounded-xl border border-line bg-card">
    <a href={`#/athkar/view?s=${encodeURIComponent(e.src.id)}&c=${encodeURIComponent(e.name)}`} className="flex min-w-0 flex-1 items-center justify-between gap-2 p-3">
      <span className="min-w-0"><span className="block font-bold">{e.name}</span>{e.user && <span className="block text-xs text-brand">من صنعك</span>}</span>
      <span className="flex-none text-sm text-muted">{e.list.length} ذكر</span></a>
    {e.pack && e.user && <button type="button" aria-label={`تعديل ${e.name}`} onClick={() => setEditing(e.pack!)} className="px-2 text-muted"><Icon name="edit" /></button>}
    <button type="button" aria-label={favs.includes(favKey(e)) ? `إزالة ${e.name} من المفضلة` : `إضافة ${e.name} إلى المفضلة`} aria-pressed={favs.includes(favKey(e))} onClick={() => toggleFav(e)}
      className={`px-3 text-2xl ${favs.includes(favKey(e)) ? 'text-brand' : 'text-muted'}`}>{favs.includes(favKey(e)) ? '★' : '☆'}</button></li>;
  const groups = sources.filter(src => !s.packs.find(p => p.id === src.id && p.origin === 'user')).map(src => ({ src, list: rest.filter(e => e.src.id === src.id) })).filter(g => g.list.length);
  return <>
    <Title action={<Button onClick={() => setEditing('new')}><Icon name="plus" />قسم جديد</Button>}>الأذكار</Title>
    <input type="search" aria-label="بحث" placeholder="ابحث في أسماء المجموعات والنصوص" value={q} onChange={(e: any) => setQ(e.target.value)} />
    {favorites.length > 0 && <section className="space-y-2"><h2 className="pt-2 font-bold">المفضلة <span className="text-sm font-normal text-muted">({favorites.length})</span></h2><ul className="grid gap-2 sm:grid-cols-2">{favorites.map(row)}</ul></section>}
    <section className="space-y-2"><h2 className="pt-2 font-bold">أقسامي <span className="text-sm font-normal text-muted">(من صنعك، يمكنك تعديلها وإضافة أذكار من خارج القاعدة)</span></h2>
      {mine.length ? <ul className="grid gap-2 sm:grid-cols-2">{mine.map(row)}</ul> : !t && <p className="text-sm text-muted">لم تنشئ أقسامًا بعد. اضغط «قسم جديد» لتجمع فيه أذكارك.</p>}</section>
    {groups.map(({ src, list }) => <section key={src.id} className="space-y-2"><h2 className="pt-2 font-bold">{src.title} <span className="text-sm font-normal text-muted">({list.length})</span></h2><ul className="grid gap-2 sm:grid-cols-2">{list.map(row)}</ul></section>)}
    {editing && <SectionEditor pack={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
  </>;
}
export { itemKey, Card };
