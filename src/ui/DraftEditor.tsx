import type { Draft } from '../habits/library';
import type { HabitType } from '../habits/types';
import { sourcesOf } from '../athkar/sources';
import { useStore } from '../state/store';
import { useState } from 'react';
import { Button, Field, Icon } from './kit';
import { LinksEditor } from './Links';

export const DTYPE: [HabitType, string][] = [['check', 'إنجاز (تم)'], ['count', 'عدد'], ['quantity', 'مقدار أو مدة'], ['checklist', 'قائمة عناصر'], ['athkar', 'أذكار بعدّاد'], ['group', 'مهمة بمهام فرعية']];
export const blankDraft = (): Draft => ({ name: '', type: 'check' });

/** محرر شجرة من المهام (أي نوع متاح في التطبيق)، يُستعمل للمهام الفرعية الجديدة وفي القوالب */
export function DraftEditor({ value, onChange, addLabel = 'مهمة', depth = 0, single, khatmah }: { value: Draft[]; onChange: (v: Draft[]) => void; addLabel?: string; depth?: number; single?: boolean; khatmah?: boolean }) {
  const [advOpen, setAdvOpen] = useState<number | null>(null);
  const s = useStore(), sources = sourcesOf(s.athkar, s.packs);
  const patch = (i: number, p: Partial<Draft>) => onChange(value.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const move = (i: number, d: number) => { const a = [...value], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; onChange(a); };
  return <div className="space-y-2">
    {value.map((d, i) => {
      const numeric = d.type === 'count' || d.type === 'quantity';
      return <div key={i} className="space-y-2 rounded-xl border border-line bg-soft p-2">
        <div className="flex flex-wrap items-center gap-1">
          <input className="min-w-0 flex-1" aria-label={`اسم المهمة ${i + 1}`} placeholder="الاسم" value={d.name} onChange={(e: any) => patch(i, { name: e.target.value })} />
          <select aria-label="النوع" className="!w-auto" value={d.type} onChange={(e: any) => patch(i, { type: e.target.value, children: e.target.value === 'group' ? d.children ?? [] : undefined })}>
            {DTYPE.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          {!single && <><Button variant="ghost" aria-label="تحريك للأعلى" disabled={!i} onClick={() => move(i, -1)}><Icon name="up" /></Button>
          <Button variant="ghost" aria-label="تحريك للأسفل" disabled={i === value.length - 1} onClick={() => move(i, 1)}><Icon name="down" /></Button>
          <Button variant="ghost" aria-label="حذف" onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="trash" /></Button></>}
        </div>
        {numeric && <div className="grid grid-cols-2 gap-2"><input type="number" min="0" step="any" aria-label="الهدف" placeholder="الهدف" value={d.target ?? ''} onChange={(e: any) => patch(i, { target: e.target.value === '' ? undefined : Number(e.target.value) })} />
          <input aria-label="الوحدة" placeholder="الوحدة" value={d.unit ?? ''} onChange={(e: any) => patch(i, { unit: e.target.value })} /></div>}
        {d.type === 'checklist' && <textarea rows={3} aria-label="عناصر القائمة" placeholder="عنصر في كل سطر" value={(d.items ?? []).join('\n')} onChange={(e: any) => patch(i, { items: e.target.value.split('\n') })} />}
        {d.type === 'athkar' && <select aria-label="مجموعة الأذكار" value={d.athkar ? `${d.athkar.source}|${d.athkar.collection}` : ''} onChange={(e: any) => { const v: string = e.target.value, k = v.indexOf('|'); patch(i, { athkar: k < 0 ? undefined : { source: v.slice(0, k), collection: v.slice(k + 1) }, name: d.name || v.slice(k + 1) }); }}>
          <option value="">اختر مجموعة الأذكار</option>
          {sources.map(src => <optgroup key={src.id} label={src.title}>{Object.keys(src.collection).map(n => <option key={n} value={`${src.id}|${n}`}>{n}</option>)}</optgroup>)}</select>}
        <button type="button" className="text-sm font-bold text-brand underline" aria-expanded={advOpen === i} onClick={() => setAdvOpen(advOpen === i ? null : i)}>{advOpen === i ? 'إخفاء الإعدادات المتقدمة' : 'إعدادات متقدمة'}</button>
        {advOpen === i && <div className="space-y-3 rounded-xl border border-line bg-card p-2">
          <Field label="الوصف"><textarea rows={2} value={d.description ?? ''} onChange={(e: any) => patch(i, { description: e.target.value || undefined })} /></Field>
          <Field label="المعامل" hint="يؤثر في نسبة إنجاز المهمة الأم. الافتراضي 1."><input type="number" min="0.1" step="any" value={d.weight ?? 1} onChange={(e: any) => patch(i, { weight: Number(e.target.value) || undefined })} /></Field>
          {(numeric || d.type === 'checklist' || d.type === 'group') && <div className="grid grid-cols-2 gap-2">
            <Field label="الحد الأدنى" hint="عند بلوغه تُعدّ المهمة منجزة ويبقى شريطها ناقصًا حتى الهدف."><input type="number" min="0" step="any" value={d.min ?? ''} onChange={(e: any) => patch(i, { min: e.target.value === '' ? undefined : Number(e.target.value) })} /></Field>
            {(d.type === 'checklist' || d.type === 'group') && <Field label="يُحتسب بـ"><select value={d.minMode ?? 'count'} onChange={(e: any) => patch(i, { minMode: e.target.value })}><option value="count">عدد</option><option value="percent">نسبة %</option></select></Field>}</div>}
          {khatmah && d.type === 'check' && s.khatmahs.length > 0 && <div className="space-y-2">
            <Field label="ربط بختمة"><select value={d.kLink?.id ?? ''} onChange={(e: any) => patch(i, { kLink: e.target.value ? { id: e.target.value, ask: d.kLink?.ask ?? false } : undefined })}><option value="">بلا ربط</option>{s.khatmahs.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select></Field>
            {d.kLink && <label className="flex items-center gap-2"><input type="checkbox" checked={d.kLink.ask} onChange={(e: any) => patch(i, { kLink: { ...d.kLink!, ask: e.target.checked } })} />سؤالي عن تغيير موضع القراءة عند الإتمام</label>}</div>}
          <LinksEditor links={(d.links ?? []).map((l, k) => ({ ...l, id: String(k) }))} onChange={l => patch(i, { links: l.length ? l.map(({ id: _id, ...r }) => r) : undefined })} />
        </div>}
        {d.type === 'group' && depth < 6 && <div className="border-s-2 border-line ps-2"><DraftEditor depth={depth + 1} khatmah={khatmah} value={d.children ?? []} onChange={c => patch(i, { children: c })} addLabel="مهمة فرعية" /></div>}
      </div>;
    })}
    {!single && <Button variant="soft" onClick={() => onChange([...value, blankDraft()])}><Icon name="plus" />{addLabel}</Button>}
  </div>;
}
/** تنظيف مسودات المحرر قبل الاستعمال: حذف الفارغ وتقليم النصوص */
export function cleanDrafts(list: Draft[]): Draft[] {
  return list.filter(d => d.name.trim()).map(d => ({ ...d, name: d.name.trim(), items: d.type === 'checklist' ? (d.items ?? []).map(x => x.trim()).filter(Boolean) : undefined,
    children: d.type === 'group' && d.children ? cleanDrafts(d.children) : undefined, target: d.type === 'count' || d.type === 'quantity' ? d.target ?? 1 : undefined, unit: d.type === 'count' || d.type === 'quantity' ? d.unit : undefined }));
}
