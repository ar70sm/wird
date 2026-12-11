import { useState } from 'react';
import { uid, useStore } from '../state/store';
import { sourcesOf } from '../athkar/sources';
import type { TaskLink } from '../habits/types';
import { Button, Field, Icon } from './kit';

const KIND: Record<Exclude<TaskLink['kind'], 'athkar'>, string> = { link: 'رابط', file: 'ملف (مسار فقط)', app: 'تطبيق' };
const splitRef = (v: string) => { const i = v.indexOf('|'); return i < 0 ? { s: '', c: '' } : { s: v.slice(0, i), c: v.slice(i + 1) }; };
const isPackage = (v: string) => /^[a-z][\w]*(\.[\w]+)+$/i.test(v.trim());
/** عنوان الفتح: رابط عادي، أو تطبيق أندرويد باسم الحزمة (intent) أو بمخطط رابط مثل whatsapp:// */
export function linkHref(l: Pick<TaskLink, 'kind' | 'value'>): string | null {
  const v = l.value.trim();
  if (!v) return null;
  if (l.kind === 'athkar') { const r = splitRef(v); return r.c ? `#/athkar/view?s=${encodeURIComponent(r.s)}&c=${encodeURIComponent(r.c)}` : null; }
  if (l.kind === 'app') return isPackage(v) ? `intent://#Intent;package=${v};end` : v;
  if (l.kind === 'link') return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  return null;
}
/** أزرار فتح روابط المهمة. الملفات: تُحفظ المسارات فقط، ولا يستطيع المتصفح فتحها مباشرة فيُنسخ المسار */
export function LinkChips({ links }: { links?: TaskLink[] }) {
  const [msg, setMsg] = useState('');
  if (!links?.length) return null;
  return <div className="space-y-1"><div className="flex flex-wrap gap-2">{links.map(l => {
    const href = linkHref(l), text = l.label.trim() || 'فتح';
    return href ? <a key={l.id} href={href} target={l.kind === 'link' ? '_blank' : undefined} rel="noopener noreferrer"
        className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-soft px-3 py-1 text-sm font-medium" onClick={(e: any) => e.stopPropagation()}><Icon name="grid" />{text}</a>
      : <button key={l.id} type="button" className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-soft px-3 py-1 text-sm font-medium"
        onClick={async (e: any) => { e.stopPropagation(); try { await navigator.clipboard.writeText(l.value); } catch { /* تجاهل */ } setMsg(`نُسخ مسار «${text}»: ${l.value} — لا تسمح المتصفحات للمواقع بفتح الملفات مباشرة، فافتحه من تطبيق الملفات.`); }}><Icon name="download" />{text}</button>;
  })}</div>{msg && <p role="status" className="text-xs text-muted">{msg}</p>}</div>;
}
export function LinksEditor({ links, onChange }: { links: TaskLink[]; onChange: (l: TaskLink[]) => void }) {
  const st = useStore(), sources = sourcesOf(st.athkar, st.packs);
  const patch = (id: string, p: Partial<TaskLink>) => onChange(links.map(l => (l.id === id ? { ...l, ...p } : l)));
  return <fieldset className="space-y-2 rounded-xl border border-line p-3"><legend className="px-1 text-sm text-muted">روابط وملفات وتطبيقات وأذكار (اختياري)</legend>
    {links.map(l => <div key={l.id} className="space-y-2 rounded-lg bg-soft p-2">
      {l.kind === 'athkar' ? <>
        <p className="text-sm font-bold">ذكر</p>
        <select aria-label="الذكر" value={l.value} onChange={(e: any) => { const v = e.target.value, c = splitRef(v).c; patch(l.id, { value: v, label: l.label.trim() && l.label !== splitRef(l.value).c ? l.label : c }); }}>
          <option value="">اختر مجموعة الأذكار</option>
          {sources.map(src => <optgroup key={src.id} label={src.title}>{Object.keys(src.collection).map(n => <option key={n} value={`${src.id}|${n}`}>{n}</option>)}</optgroup>)}</select>
        <input aria-label="الكلمة التي يظهر بها الزر" placeholder="الكلمة على الزر" value={l.label} onChange={(e: any) => patch(l.id, { label: e.target.value })} />
        {!sources.length && <p className="text-xs text-danger">لا توجد أذكار محمّلة؛ حمّلها من الإعدادات.</p>}
      </> : <>
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="النوع" value={l.kind} onChange={(e: any) => patch(l.id, { kind: e.target.value })}>{(Object.keys(KIND) as (keyof typeof KIND)[]).map(k => <option key={k} value={k}>{KIND[k]}</option>)}</select>
        <input aria-label="الكلمة التي يظهر بها الزر" placeholder="الكلمة على الزر (فتح)" value={l.label} onChange={(e: any) => patch(l.id, { label: e.target.value })} /></div>
      <input dir="ltr" aria-label="القيمة" value={l.value} onChange={(e: any) => patch(l.id, { value: e.target.value })}
        placeholder={l.kind === 'link' ? 'https://example.com' : l.kind === 'app' ? 'com.whatsapp  أو  whatsapp://' : 'C:\\Docs\\file.pdf  أو  /storage/emulated/0/…'} />
      {l.kind === 'app' && <p className="text-xs text-muted">اكتب اسم حزمة التطبيق (أندرويد) أو رابطه الخاص. لا يستطيع المتصفح عرض قائمة تطبيقات هاتفك، ويعمل فتح التطبيق على أندرويد (كروم).</p>}
      {l.kind === 'file' && <p className="text-xs text-muted">يُحفظ المسار فقط ولا يُرفع الملف. لا تسمح المتصفحات للمواقع بفتح ملفات الجهاز، فسيُنسخ المسار عند الضغط.</p>}</>}
      <Button variant="ghost" onClick={() => onChange(links.filter(x => x.id !== l.id))}><Icon name="trash" />حذف</Button></div>)}
    <div className="flex flex-wrap gap-2">
      <Button variant="soft" onClick={() => onChange([...links, { id: uid(), kind: 'link', label: '', value: '' }])}><Icon name="plus" />رابط أو ملف أو تطبيق</Button>
      <Button variant="soft" onClick={() => onChange([...links, { id: uid(), kind: 'athkar', label: '', value: '' }])}><Icon name="plus" />ذكر</Button></div>
  </fieldset>;
}
export const _Field = Field;
