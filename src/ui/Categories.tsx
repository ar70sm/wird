import { useState } from 'react';
import { deleteCategory, saveCategory, uid, useStore } from '../state/store';
import type { Category } from '../habits/types';
import { Button, CatIcon, ConfirmButton, ErrorList, Field, Icon, Modal } from './kit';

const SWATCHES = ['#3f5b35', '#0f766e', '#1d4ed8', '#6d28d9', '#be123c', '#92400e', '#334155', '#b45309'];
/** صورة مصغرة 96×96 مقصوصة من المركز، تُحفظ داخل البيانات المحلية */
export async function fileToThumb(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const size = 96, c = document.createElement('canvas'); c.width = c.height = size;
  const side = Math.min(bmp.width, bmp.height), ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/webp', 0.85);
}

export function CategoryEditor({ category, onClose, onSaved }: { category?: Category; onClose: () => void; onSaved?: (c: Category) => void }) {
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState<string | undefined>(category?.color);
  const [icon, setIcon] = useState<string | undefined>(category?.icon);
  const [err, setErr] = useState<string[]>([]);
  const s = useStore();
  async function save() {
    const n = name.trim();
    if (!n) return setErr(['اكتب اسم التصنيف.']);
    if (s.categories.some(c => c.name === n && c.id !== category?.id)) return setErr(['يوجد تصنيف بهذا الاسم.']);
    const now = new Date().toISOString();
    const next: Category = { id: category?.id ?? uid(), name: n, color, icon: icon?.trim() || undefined, createdAt: category?.createdAt ?? now, updatedAt: now };
    await saveCategory(next); onSaved?.(next); onClose();
  }
  return <Modal title={category ? 'تعديل التصنيف' : 'تصنيف جديد'} onClose={onClose}>
    <Field label="الاسم"><input value={name} onChange={(e: any) => setName(e.target.value)} /></Field>
    <fieldset className="space-y-2"><legend className="text-sm text-muted">اللون (اختياري)</legend>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={color ? 'soft' : 'primary'} aria-pressed={!color} onClick={() => setColor(undefined)}>بلا لون</Button>
        {SWATCHES.map(c => <button key={c} type="button" aria-label={`اللون ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
          className="size-9 rounded-full border-2" style={{ background: c, borderColor: color === c ? 'var(--ink)' : 'transparent' }} />)}
        <input type="color" aria-label="لون مخصص" className="!h-9 !w-12 !p-0" value={color ?? '#3f5b35'} onChange={(e: any) => setColor(e.target.value)} />
      </div></fieldset>
    <fieldset className="space-y-2"><legend className="text-sm text-muted">صورة مصغرة (اختيارية): رمز تعبيري أو صورة</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-12 place-items-center rounded-xl bg-soft"><CatIcon icon={icon} className="size-10" /></span>
        <input aria-label="رمز تعبيري" className="!w-24" maxLength={4} placeholder="🕌" value={icon?.startsWith('data:') ? '' : icon ?? ''} onChange={(e: any) => setIcon(e.target.value)} />
        <label className="inline-flex min-h-10 items-center rounded-xl bg-soft px-4 font-medium">رفع صورة<input type="file" accept="image/*" className="sr-only"
          onChange={async (e: any) => { const f = e.target.files[0]; if (!f) return; try { setIcon(await fileToThumb(f)); } catch { setErr(['تعذر قراءة الصورة.']); } e.target.value = ''; }} /></label>
        {icon && <Button variant="ghost" onClick={() => setIcon(undefined)}>إزالة</Button>}
      </div></fieldset>
    <ErrorList errors={err} />
    <div className="flex justify-end gap-2"><Button variant="soft" onClick={onClose}>إلغاء</Button><Button onClick={save}>حفظ</Button></div>
  </Modal>;
}

export function CategoryManager({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [edit, setEdit] = useState<Category | 'new' | null>(null);
  return <Modal title="التصنيفات" onClose={onClose}>
    {!s.categories.length && <p className="text-muted">لا توجد تصنيفات بعد. التصنيف يجمع العادات المتشابهة ويمكن أن يكون له لون وصورة.</p>}
    <ul className="space-y-2">{s.categories.map(c => <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line p-2" style={c.color ? { borderInlineStartColor: c.color, borderInlineStartWidth: 5 } : undefined}>
      <span className="grid size-9 place-items-center"><CatIcon icon={c.icon} /></span>
      <span className="min-w-0 flex-1"><b>{c.name}</b><span className="block text-sm text-muted">{s.habits.filter(h => h.categoryId === c.id && !h.parentId).length} عادة</span></span>
      <Button variant="ghost" aria-label={`تعديل ${c.name}`} onClick={() => setEdit(c)}><Icon name="edit" /></Button>
      <ConfirmButton label={<Icon name="trash" />} title="حذف التصنيف" confirmLabel="حذف" onConfirm={() => deleteCategory(c)} message={`يُحذف التصنيف «${c.name}» وتبقى عاداته بلا تصنيف.`} />
    </li>)}</ul>
    <div className="flex justify-between gap-2"><Button onClick={() => setEdit('new')}><Icon name="plus" />تصنيف جديد</Button><Button variant="soft" onClick={onClose}>إغلاق</Button></div>
    {edit && <CategoryEditor category={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
  </Modal>;
}
