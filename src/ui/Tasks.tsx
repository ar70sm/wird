import { useState } from 'react';
import { deleteHabit, getState, logHabit, saveHabit, saveHabits, saveSettings, uid, useStore, moveEntries } from '../state/store';
import { byOrder, isTask, statusOf, taskDate, taskState, type TaskState } from '../habits/engine';
import { evalDate, fillText, isFormula } from '../habits/formula';
import { formatGregorian, relativeLabel, todayKey } from '../habits/dates';
import type { Habit, TaskLink } from '../habits/types';
import { instantiate, type Draft, type Tpl } from '../habits/library';
import { DraftEditor, cleanDrafts } from './DraftEditor';
import { findCollection, sourcesOf } from '../athkar/sources';
import { go } from './router';
import { Button, Card, ConfirmButton, ErrorList, Field, Icon, LinkButton, Modal } from './kit';
import { LinkChips, LinksEditor } from './Links';
import { useCtx } from './useCtx';

type TType = 'check' | 'count' | 'quantity' | 'checklist' | 'athkar' | 'group';
const TTYPES: [TType, string][] = [['check', 'إنجاز (تم / لم يتم)'], ['count', 'عدد'], ['quantity', 'مقدار أو مدة'], ['checklist', 'قائمة عناصر'], ['athkar', 'أذكار بعدّاد'], ['group', 'مهمة بمهام فرعية']];

/** نموذج المهمة لمرة واحدة (بلا تاريخ بداية أو نهاية، فقط موعد استحقاق). تظهر الخيارات الأساسية فقط والباقي تحت «إعدادات متقدمة». */
export function TaskForm({ habit, onClose }: { habit?: Habit; onClose: () => void }) {
  const s = useStore(), today = todayKey();
  const kidsOf = habit ? s.habits.filter(h => h.parentId === habit.id).sort(byOrder) : [];
  const [name, setName] = useState(habit?.name ?? '');
  const [description, setDescription] = useState(habit?.description ?? '');
  const [categoryId, setCategoryId] = useState(habit?.categoryId ?? '');
  const [type, setType] = useState<TType>((habit?.type as TType) ?? 'check');
  const [target, setTarget] = useState(String(habit && (habit.type === 'count' || habit.type === 'quantity') ? habit.target : ''));
  const [min, setMin] = useState(String(habit?.min ?? ''));
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [items, setItems] = useState<string[]>(habit ? habit.items.map(i => i.text) : []);
  const [ref, setRef] = useState(habit?.athkar);
  const [date, setDate] = useState(habit ? taskDate(habit) : today);
  const [links, setLinks] = useState<TaskLink[]>(habit?.links ?? []);
  const [weight, setWeight] = useState(String(habit?.weight ?? 1));
  const [kids, setKids] = useState<{ id?: string; name: string }[]>(kidsOf.map(k => ({ id: k.id, name: k.name })));
  const [newKids, setNewKids] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState('');
  const [filter, setFilter] = useState('');
  const [adv, setAdv] = useState(!!(description || categoryId || min || Number(weight) !== 1 || links.length));
  const sources = sourcesOf(s.athkar, s.packs);
  const numeric = type === 'count' || type === 'quantity';
  const typeList = TTYPES.filter(([k]) => k !== 'athkar' || type === 'athkar');

  function check(): string[] | null {
    const errs: string[] = [], clean = items.map(x => x.trim()).filter(Boolean);
    if (!name.trim()) errs.push('اكتب اسم المهمة.');
    if (!date) errs.push('حدد موعد المهمة.');
    if (numeric && !(Number(target) > 0)) errs.push('حدد هدفًا أكبر من صفر.');
    if (numeric && min.trim() && !(Number(min) > 0 && Number(min) < Number(target))) errs.push('الحد الأدنى يجب أن يكون أكبر من صفر وأقل من الهدف.');
    if (type === 'checklist' && !clean.length) errs.push('أضف عنصرًا واحدًا على الأقل.');
    if (type === 'athkar' && !(ref && findCollection(sources.find(x => x.id === ref.source)?.collection, ref.collection))) errs.push('اختر مجموعة الأذكار.');
    if (!(Number(weight) > 0)) errs.push('المعامل يجب أن يكون أكبر من صفر.');
    setErrors(errs); return errs.length ? null : [];
  }
  const rootDraft = (): Draft => ({ name: name.trim(), description: description.trim(), type, target: numeric ? Number(target) : undefined, min: numeric && min.trim() ? Number(min) : undefined, unit: numeric ? unit.trim() : undefined,
    weight: Number(weight) === 1 ? undefined : Number(weight), items: type === 'checklist' ? items.map(x => x.trim()).filter(Boolean) : undefined, athkar: type === 'athkar' ? ref : undefined,
    links: links.filter(l => l.value.trim()).map(({ id, ...r }) => r), children: type === 'group' ? cleanDrafts(newKids) : undefined });
  async function submit(e: any) {
    e.preventDefault();
    if (!check()) return;
    const now = new Date().toISOString(), once = { from: date, schedule: { kind: 'once', date } as const };
    if (!habit) {
      const hs = instantiate(rootDraft(), { today, uid, categoryId: categoryId || undefined, once: date });
      await saveHabits([...hs.slice(1), hs[0]!]);
      return onClose();
    }
    const clean = items.map(x => x.trim()).filter(Boolean);
    const h: Habit = { ...habit, name: name.trim(), description: description.trim(), categoryId: categoryId || undefined,
      target: numeric ? Number(target) : 1, min: numeric && min.trim() ? Number(min) : undefined, unit: numeric ? unit.trim() : '', weight: Number(weight) === 1 ? undefined : Number(weight),
      items: type === 'checklist' ? clean.map((text, i) => ({ id: habit.items[i]?.id ?? uid(), text })) : [], athkar: type === 'athkar' ? ref : undefined,
      schedules: [once], startDate: date, endDate: undefined, links: links.filter(l => l.value.trim()).length ? links.filter(l => l.value.trim()) : undefined, updatedAt: now };
    const mkKid = (n: string, i: number, old?: Habit): Habit => ({ ...(old ?? { id: uid(), description: '', type: 'check' as const, target: 1, unit: '', items: [], pauses: [], createdAt: now }), name: n, parentId: h.id, order: i, schedules: [once], startDate: date, updatedAt: now } as Habit);
    const old = taskDate(habit);
    if (habit.type === 'group') {
      const keep = kids.filter(k => k.name.trim()), gone = kidsOf.filter(k => !keep.some(x => x.id === k.id));
      for (const k of gone) await deleteHabit(k);
      const inst = instantiate({ name: '_', type: 'group', children: cleanDrafts(newKids) }, { today, uid, once: date }).slice(1), ids = new Set(inst.map(x => x.id));
      const roots = inst.filter(x => !ids.has(x.parentId ?? '')).map(x => ({ ...x, parentId: h.id })), rest = inst.filter(x => ids.has(x.parentId ?? ''));
      const orderBase = keep.length;
      await saveHabits([...keep.map((k, i) => mkKid(k.name.trim(), i, kidsOf.find(x => x.id === k.id))), ...roots.map((r, i) => ({ ...r, order: orderBase + i })), ...rest, h]);
      if (old !== date) for (const k of kidsOf) await moveEntries(k.id, old, date);
    } else await saveHabit(h);
    if (old !== date) await moveEntries(h.id, old, date);
    onClose();
  }
  function saveAsTemplate() {
    if (!name.trim()) { setErrors(['اكتب اسم المهمة أولًا ليُحفظ قالبها.']); return; }
    const t: Tpl = { id: uid(), label: name.trim(), category: s.categories.find(c => c.id === categoryId)?.name, kind: 'task', root: rootDraft(), date: '' };
    void saveSettings({ templates: [...getState().settings.templates, t] }).then(() => { setErrors([]); setSaved(`حُفظ القالب «${t.label}» في «قوالبي» ضمن المكتبة.`); });
  }
  const shown = sources.map(src => ({ ...src, names: Object.keys(src.collection).filter(n => !filter.trim() || n.includes(filter.trim())) })).filter(x => x.names.length);
  return <Modal wide title={habit ? 'تعديل المهمة' : 'مهمة جديدة'} onClose={onClose}>
    <form className="space-y-3" onSubmit={submit} noValidate>
      <Field label="الاسم"><input value={name} onChange={(e: any) => setName(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="النوع"><select value={type} disabled={!!habit} onChange={(e: any) => setType(e.target.value)}>{typeList.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
        <Field label="موعد المهمة" hint="يوم التنفيذ الوحيد للمهمة؛ لا تاريخ بداية ولا نهاية. النوع ثابت بعد الإنشاء حفاظًا على السجل."><input type="date" value={date} onChange={(e: any) => setDate(e.target.value)} /></Field>
      </div>
      {numeric && <div className="grid grid-cols-2 gap-2"><Field label="الهدف"><input type="number" min="0" step="any" value={target} onChange={(e: any) => setTarget(e.target.value)} /></Field>
        <Field label="الوحدة"><input value={unit} onChange={(e: any) => setUnit(e.target.value)} /></Field></div>}
      {type === 'checklist' && <fieldset className="space-y-2"><legend className="text-sm text-muted">العناصر</legend>
        {items.map((it, i) => <div key={i} className="flex gap-2"><input aria-label={`العنصر ${i + 1}`} value={it} onChange={(e: any) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button variant="ghost" aria-label="حذف العنصر" onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon name="trash" /></Button></div>)}
        <Button variant="soft" onClick={() => setItems([...items, ''])}><Icon name="plus" />عنصر</Button></fieldset>}
      {type === 'athkar' && <fieldset className="space-y-2"><legend className="text-sm text-muted">مجموعة الأذكار</legend>
        <input type="search" aria-label="بحث في الأذكار" placeholder="بحث" value={filter} onChange={(e: any) => setFilter(e.target.value)} />
        <div className="max-h-44 space-y-1 overflow-auto rounded-xl border border-line p-2">{shown.map(src => <div key={src.id}><p className="text-xs text-muted">{src.title}</p>
          {src.names.map(n => <label key={n} className="flex items-center gap-2 py-1"><input type="radio" name="tcoll" checked={ref?.source === src.id && ref.collection === n} onChange={() => setRef({ source: src.id, collection: n })} />{n}</label>)}</div>)}</div></fieldset>}
      {type === 'group' && <fieldset className="space-y-2"><legend className="text-sm text-muted">المهام الفرعية (من أي نوع)</legend>
        {habit && kids.map((k, i) => <div key={k.id ?? i} className="flex gap-1"><input aria-label={`مهمة فرعية ${i + 1}`} value={k.name} onChange={(e: any) => setKids(kids.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <Button variant="ghost" aria-label="تحريك للأعلى" disabled={!i} onClick={() => { const a = [...kids]; [a[i - 1], a[i]] = [a[i]!, a[i - 1]!]; setKids(a); }}><Icon name="up" /></Button>
          <Button variant="ghost" aria-label="تحريك للأسفل" disabled={i === kids.length - 1} onClick={() => { const a = [...kids]; [a[i + 1], a[i]] = [a[i]!, a[i + 1]!]; setKids(a); }}><Icon name="down" /></Button>
          <Button variant="ghost" aria-label="حذف" onClick={() => setKids(kids.filter((_, j) => j !== i))}><Icon name="trash" /></Button></div>)}
        <DraftEditor value={newKids} onChange={setNewKids} addLabel="مهمة فرعية" /></fieldset>}
      <button type="button" className="text-sm font-bold text-brand underline" aria-expanded={adv} onClick={() => setAdv(!adv)}>{adv ? 'إخفاء الإعدادات المتقدمة' : 'إعدادات متقدمة'}</button>
      {adv && <div className="space-y-3 rounded-xl border border-line p-3">
        <Field label="الوصف (اختياري)"><textarea rows={2} value={description} onChange={(e: any) => setDescription(e.target.value)} /></Field>
        <Field label="التصنيف (اختياري)"><select value={categoryId} onChange={(e: any) => setCategoryId(e.target.value)}><option value="">بلا تصنيف</option>{s.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        {numeric && <Field label="الحد الأدنى (اختياري)"><input type="number" min="0" step="any" value={min} onChange={(e: any) => setMin(e.target.value)} /></Field>}
        <Field label="معامل المهمة" hint="يؤثر في نسبة إنجاز اليوم: المهمة ذات المعامل 2 تُحسب ضعف مهمة معاملها 1 (الافتراضي)."><input type="number" min="0.1" step="any" value={weight} onChange={(e: any) => setWeight(e.target.value)} /></Field>
        <LinksEditor links={links} onChange={setLinks} />
      </div>}
      <ErrorList errors={errors} />{saved && <p role="status" className="text-sm text-brand">{saved}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {!habit && <Button variant="soft" onClick={saveAsTemplate}>حفظ كقالب</Button>}
        <Button variant="soft" onClick={onClose}>إلغاء</Button><Button type="submit">حفظ</Button></div>
    </form>
  </Modal>;
}

const GROUPS: [TaskState, string][] = [['overdue', 'متأخرة'], ['due', 'مستحقة اليوم'], ['upcoming', 'قادمة'], ['done', 'منتهية']];
/** حزمة المهام لمرة واحدة، مقسمة إلى متأخرة ومستحقة وقادمة ومنتهية */
export function TasksBundle({ onLibrary }: { onLibrary: () => void }) {
  const s = useStore(), today = todayKey(), ctx = useCtx();
  const [open, setOpen] = useState(true);
  const tasks = s.habits.filter(isTask).map(h => ({ h, st: taskState(h, today, ctx), d: taskDate(h) }));
  return <Card className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="flex items-center gap-2 text-lg font-bold" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'up' : 'down'} />المهام (لمرة واحدة) <span className="text-sm font-normal text-muted">({tasks.length})</span></button>
      <div className="flex flex-wrap gap-2"><LinkButton href="#/habits?edit=newtask"><Icon name="plus" />مهمة</LinkButton><Button variant="soft" onClick={onLibrary}><Icon name="grid" />القوالب</Button></div>
    </div>
    {open && (tasks.length ? GROUPS.map(([k, title]) => {
      const list = tasks.filter(x => x.st === k).sort((a, b) => (k === 'done' ? b.d.localeCompare(a.d) : a.d.localeCompare(b.d)));
      return list.length ? <section key={k} className="space-y-2"><h3 className={`font-bold ${k === 'overdue' ? 'text-danger' : ''}`}>{title} <span className="text-sm font-normal text-muted">({list.length})</span></h3>
        <ul className="space-y-2">{list.map(({ h, d }) => {
          const st = statusOf(h, d, ctx);
          return <li key={h.id} className="space-y-1 rounded-xl border border-line p-2">
            <div className="flex items-center gap-2">
              <input type="checkbox" aria-label={`إنجاز ${h.name}`} checked={st.done} onChange={() => logHabit(h, d, { kind: 'toggle' })} />
              <span className="min-w-0 flex-1"><b className={st.done ? 'text-muted line-through' : ''}>{h.name}</b><span className="block text-xs text-muted">{formatGregorian(d)} · {relativeLabel(d, today)}</span></span>
              <LinkButton variant="ghost" href={`#/habits?edit=${h.id}`}><Icon name="edit" /></LinkButton>
              <ConfirmButton label={<Icon name="trash" />} title="حذف المهمة" confirmLabel="حذف" message={`تُحذف «${h.name}».`} onConfirm={() => deleteHabit(h)} /></div>
            <LinkChips links={h.links} /></li>;
        })}</ul></section> : null;
    }) : <p className="text-sm text-muted">لا مهام بعد. المهمة تُنفَّذ مرة واحدة في يوم محدد، بلا تاريخ بداية أو نهاية.</p>)}
  </Card>;
}
export const _go = go;
