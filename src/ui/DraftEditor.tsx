import type { Draft } from '../habits/library';
import type { HabitType } from '../habits/types';
import { sourcesOf } from '../athkar/sources';
import { useStore } from '../state/store';
import { Button, Icon } from './kit';

export const DTYPE: [HabitType, string][] = [['check', 'إنجاز (تم)'], ['count', 'عدد'], ['quantity', 'مقدار أو مدة'], ['checklist', 'قائمة عناصر'], ['athkar', 'أذكار بعدّاد'], ['group', 'مهمة بمهام فرعية']];
export const blankDraft = (): Draft => ({ name: '', type: 'check' });

/** محرر شجرة من المهام (أي نوع متاح في التطبيق)، يُستعمل للمهام الفرعية الجديدة وفي القوالب */
export function DraftEditor({ value, onChange, addLabel = 'مهمة', depth = 0, single }: { value: Draft[]; onChange: (v: Draft[]) => void; addLabel?: string; depth?: number; single?: boolean }) {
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
        {d.type === 'group' && depth < 6 && <div className="border-s-2 border-line ps-2"><DraftEditor depth={depth + 1} value={d.children ?? []} onChange={c => patch(i, { children: c })} addLabel="مهمة فرعية" /></div>}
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
