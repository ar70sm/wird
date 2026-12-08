import { useState } from 'react';
import { deleteHabit, getState, logHabit, saveHabit, saveSettings, uid, useStore, moveEntries } from '../state/store';
import { isTask, statusOf, taskDate, taskState, type TaskState } from '../habits/engine';
import { evalDate, fillText, isFormula } from '../habits/formula';
import { formatGregorian, relativeLabel, todayKey } from '../habits/dates';
import type { Habit, TaskLink, TaskTemplate } from '../habits/types';
import { findCollection, sourcesOf } from '../athkar/sources';
import { go } from './router';
import { Button, Card, ConfirmButton, ErrorList, Field, Icon, LinkButton, Modal } from './kit';
import { LinkChips, LinksEditor } from './Links';
import { useCtx } from './useCtx';

type TType = TaskTemplate['type'];
const TTYPES: [TType, string][] = [['check', 'إنجاز (تم / لم يتم)'], ['count', 'عدد'], ['quantity', 'مقدار أو مدة'], ['checklist', 'قائمة عناصر'], ['athkar', 'أذكار بعدّاد']];

/** نموذج المهمة لمرة واحدة (بلا تاريخ بداية أو نهاية، فقط موعد استحقاق). وبوضع القالب تُترك بعض الحقول فارغة وتُقبل معادلات التاريخ */
export function TaskForm({ habit, template, prefill, onClose }: { habit?: Habit; template?: TaskTemplate | 'new'; prefill?: TaskTemplate; onClose: () => void }) {
  const s = useStore(), today = todayKey();
  const tplMode = !!template, base = template && template !== 'new' ? template : prefill;
  const f = (t?: string) => (t ? fillText(t, today) : '');
  const [label, setLabel] = useState(template && template !== 'new' ? template.label : '');
  const [name, setName] = useState(habit?.name ?? (tplMode ? base?.name ?? '' : f(base?.name)));
  const [description, setDescription] = useState(habit?.description ?? (tplMode ? base?.description ?? '' : f(base?.description)));
  const [categoryId, setCategoryId] = useState(habit?.categoryId ?? base?.categoryId ?? '');
  const [type, setType] = useState<TType>((habit?.type as TType) ?? base?.type ?? 'check');
  const [target, setTarget] = useState(String(habit ? (habit.type === 'count' || habit.type === 'quantity' ? habit.target : '') : base && (base.type === 'count' || base.type === 'quantity') ? base.target : ''));
  const [min, setMin] = useState(String(habit?.min ?? base?.min ?? ''));
  const [unit, setUnit] = useState(habit?.unit ?? base?.unit ?? '');
  const [items, setItems] = useState<string[]>(habit ? habit.items.map(i => i.text) : base?.items ?? []);
  const [ref, setRef] = useState(habit?.athkar);
  const [date, setDate] = useState(habit ? taskDate(habit) : tplMode ? base?.date ?? '' : evalDate(base?.date ?? '', today) ?? '');
  const [links, setLinks] = useState<TaskLink[]>(habit?.links ?? (base?.links ?? []).map(l => ({ ...l, id: uid() })));
  const [weight, setWeight] = useState(String(habit?.weight ?? 1));
  const [errors, setErrors] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const sources = sourcesOf(s.athkar, s.packs);
  const numeric = type === 'count' || type === 'quantity';

  async function submit(e: any) {
    e.preventDefault();
    const errs: string[] = [], clean = items.map(x => x.trim()).filter(Boolean);
    if (tplMode) {
      if (!label.trim()) errs.push('اكتب اسمًا للقالب.');
      if (date.trim() && !(evalDate(date, today) !== null)) errs.push('معادلة التاريخ غير مفهومة؛ اكتب تاريخًا أو مثل Date()+3.');
    } else {
      if (!name.trim()) errs.push('اكتب اسم المهمة.');
      if (!date) errs.push('حدد موعد المهمة.');
    }
    if (numeric && target.trim() && !(Number(target) > 0)) errs.push('الهدف يجب أن يكون أكبر من صفر.');
    if (!tplMode && numeric && !(Number(target) > 0)) errs.push('حدد هدفًا أكبر من صفر.');
    if (numeric && min.trim() && !(Number(min) > 0 && Number(min) < Number(target))) errs.push('الحد الأدنى يجب أن يكون أكبر من صفر وأقل من الهدف.');
    if (!tplMode && type === 'checklist' && !clean.length) errs.push('أضف عنصرًا واحدًا على الأقل.');
    if (!tplMode && type === 'athkar' && !(ref && findCollection(sources.find(x => x.id === ref.source)?.collection, ref.collection))) errs.push('اختر مجموعة الأذكار.');
    if (!(Number(weight) > 0)) errs.push('المعامل يجب أن يكون أكبر من صفر.');
    setErrors(errs);
    if (errs.length) return;
    const cleanLinks = links.filter(l => l.value.trim());
    if (tplMode) {
      const t: TaskTemplate = { id: template !== 'new' && template ? template.id : uid(), label: label.trim(), name, description, categoryId: categoryId || undefined, type, target: Number(target) || 1, min: min.trim() ? Number(min) : undefined, unit, items: clean, date: date.trim(), links: cleanLinks.map(({ id, ...r }) => r) };
      const cur = getState().settings.taskTemplates;
      await saveSettings({ taskTemplates: cur.some(x => x.id === t.id) ? cur.map(x => (x.id === t.id ? t : x)) : [...cur, t] });
      return onClose();
    }
    const now = new Date().toISOString();
    const h: Habit = {
      ...(habit ?? { id: uid(), createdAt: now, pauses: [] as Habit['pauses'] }), name: name.trim(), description: description.trim(), categoryId: categoryId || undefined, type,
      target: numeric ? Number(target) : 1, min: numeric && min.trim() ? Number(min) : undefined, unit: numeric ? unit.trim() : '', weight: Number(weight) === 1 ? undefined : Number(weight),
      items: type === 'checklist' ? clean.map((text, i) => ({ id: habit?.items[i]?.id ?? uid(), text })) : [], athkar: type === 'athkar' ? ref : undefined,
      schedules: [{ from: date, schedule: { kind: 'once', date } }], startDate: date, endDate: undefined, links: cleanLinks.length ? cleanLinks : undefined, updatedAt: now,
    };
    const old = habit ? taskDate(habit) : undefined;
    await saveHabit(h);
    if (old && old !== date) await moveEntries(h.id, old, date);
    onClose();
  }
  const shown = sources.map(src => ({ ...src, names: Object.keys(src.collection).filter(n => !filter.trim() || n.includes(filter.trim())) })).filter(x => x.names.length);
  return <Modal wide title={tplMode ? (template === 'new' ? 'قالب مهمة جديد' : 'تعديل القالب') : habit ? 'تعديل المهمة' : prefill ? `مهمة من قالب «${prefill.label}»` : 'مهمة جديدة'} onClose={onClose}>
    <form className="space-y-3" onSubmit={submit} noValidate>
      {tplMode && <><Field label="اسم القالب"><input value={label} onChange={(e: any) => setLabel(e.target.value)} /></Field>
        <p className="rounded-xl bg-soft p-3 text-sm leading-7">اترك أي حقل فارغًا ليُملأ عند استدعاء القالب. في التاريخ يمكنك كتابة معادلة مثل <span dir="ltr">Date()+3</span> (بعد 3 أيام من اليوم) أو <span dir="ltr">Date()-1</span>، وفي الاسم والوصف يمكنك إدراج التاريخ بجوار النص بكتابة <span dir="ltr">{'{Date()+3}'}</span> أو <span dir="ltr">{'{Date()+3:هجري}'}</span>.</p></>}
      <Field label="الاسم"><input value={name} onChange={(e: any) => setName(e.target.value)} placeholder={tplMode ? 'مثل: تسليم التقرير {Date()+3}' : ''} /></Field>
      <Field label="الوصف (اختياري)"><textarea rows={2} value={description} onChange={(e: any) => setDescription(e.target.value)} /></Field>
      <Field label="التصنيف (اختياري)"><select value={categoryId} onChange={(e: any) => setCategoryId(e.target.value)}><option value="">بلا تصنيف</option>{s.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label={habit ? 'النوع (ثابت بعد الإنشاء)' : 'النوع'}><select value={type} disabled={!!habit} onChange={(e: any) => setType(e.target.value)}>{TTYPES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
      <Field label={tplMode ? 'موعد الاستحقاق: تاريخ أو معادلة (اختياري)' : 'موعد المهمة (يوم التنفيذ)'}>
        {tplMode ? <input dir="ltr" value={date} placeholder="Date()+3  أو  2026-12-31" onChange={(e: any) => setDate(e.target.value)} /> : <input type="date" value={date} onChange={(e: any) => setDate(e.target.value)} />}</Field>
      {tplMode && date.trim() && <p className="text-sm text-muted">{evalDate(date, today) ? `إن استُدعي اليوم: ${formatGregorian(evalDate(date, today)!)}` : 'المعادلة غير مفهومة.'}</p>}
      {numeric && <div className="grid grid-cols-3 gap-2"><Field label="الهدف"><input type="number" min="0" step="any" value={target} onChange={(e: any) => setTarget(e.target.value)} /></Field>
        <Field label="الحد الأدنى"><input type="number" min="0" step="any" value={min} onChange={(e: any) => setMin(e.target.value)} /></Field>
        <Field label="الوحدة"><input value={unit} onChange={(e: any) => setUnit(e.target.value)} /></Field></div>}
      {type === 'checklist' && <fieldset className="space-y-2"><legend className="text-sm text-muted">العناصر</legend>
        {items.map((it, i) => <div key={i} className="flex gap-2"><input aria-label={`العنصر ${i + 1}`} value={it} onChange={(e: any) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button variant="ghost" aria-label="حذف العنصر" onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon name="trash" /></Button></div>)}
        <Button variant="soft" onClick={() => setItems([...items, ''])}><Icon name="plus" />عنصر</Button></fieldset>}
      {type === 'athkar' && <fieldset className="space-y-2"><legend className="text-sm text-muted">مجموعة الأذكار</legend>
        <input type="search" aria-label="بحث في الأذكار" placeholder="بحث" value={filter} onChange={(e: any) => setFilter(e.target.value)} />
        <div className="max-h-44 space-y-1 overflow-auto rounded-xl border border-line p-2">{shown.map(src => <div key={src.id}><p className="text-xs text-muted">{src.title}</p>
          {src.names.map(n => <label key={n} className="flex items-center gap-2 py-1"><input type="radio" name="tcoll" checked={ref?.source === src.id && ref.collection === n} onChange={() => setRef({ source: src.id, collection: n })} />{n}</label>)}</div>)}</div></fieldset>}
      <Field label="معامل المهمة في نسبة إنجاز اليوم (الافتراضي 1)"><input type="number" min="0.1" step="any" value={weight} onChange={(e: any) => setWeight(e.target.value)} /></Field>
      <LinksEditor links={links} onChange={setLinks} />
      <ErrorList errors={errors} />
      <div className="flex flex-wrap justify-end gap-2">
        {!tplMode && !habit && <Button variant="soft" onClick={() => { setLabel(name); saveAsTemplate(); }}>حفظ كقالب</Button>}
        <Button variant="soft" onClick={onClose}>إلغاء</Button><Button type="submit">{tplMode ? 'حفظ القالب' : 'حفظ'}</Button></div>
    </form>
  </Modal>;
  function saveAsTemplate() {
    const cur = getState().settings.taskTemplates;
    const t: TaskTemplate = { id: uid(), label: name.trim() || 'قالب', name, description, categoryId: categoryId || undefined, type, target: Number(target) || 1, min: min.trim() ? Number(min) : undefined, unit, items: items.map(x => x.trim()).filter(Boolean), date: date, links: links.filter(l => l.value.trim()).map(({ id, ...r }) => r) };
    void saveSettings({ taskTemplates: [...cur, t] }).then(() => setErrors([`حُفظ القالب «${t.label}» (يمكنك تعديل معادلة التاريخ من «قوالب المهام»).`]));
  }
}

const GROUPS: [TaskState, string][] = [['overdue', 'متأخرة'], ['due', 'مستحقة اليوم'], ['upcoming', 'قادمة'], ['done', 'منتهية']];
/** حزمة المهام لمرة واحدة، مقسمة إلى متأخرة ومستحقة وقادمة ومنتهية */
export function TasksBundle() {
  const s = useStore(), today = todayKey(), ctx = useCtx();
  const [open, setOpen] = useState(true);
  const [tpls, setTpls] = useState(false);
  const tasks = s.habits.filter(isTask).map(h => ({ h, st: taskState(h, today, ctx), d: taskDate(h) }));
  const T = s.settings.taskTemplates;
  return <Card className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="flex items-center gap-2 text-lg font-bold" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'up' : 'down'} />المهام (لمرة واحدة) <span className="text-sm font-normal text-muted">({tasks.length})</span></button>
      <div className="flex flex-wrap gap-2"><LinkButton href="#/habits?edit=newtask"><Icon name="plus" />مهمة</LinkButton><Button variant="soft" onClick={() => setTpls(!tpls)}>القوالب ({T.length})</Button></div>
    </div>
    {tpls && <div className="space-y-2 rounded-xl bg-soft p-3">
      <div className="flex items-center justify-between"><b>قوالب المهام</b><LinkButton variant="soft" href="#/habits?edit=tpl:new"><Icon name="plus" />قالب</LinkButton></div>
      {!T.length && <p className="text-sm text-muted">القالب مهمة بعض بياناتها فارغة تُملأ عند استدعائه، وتقبل معادلات التاريخ مثل Date()+3.</p>}
      <ul className="space-y-2">{T.map(t => <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-card p-2"><span className="min-w-0 flex-1"><b>{t.label}</b>{t.date && <span className="block text-xs text-muted" dir="ltr">{t.date}</span>}</span>
        <LinkButton href={`#/habits?edit=use:${t.id}`}>استخدام</LinkButton><LinkButton variant="ghost" href={`#/habits?edit=tpl:${t.id}`}><Icon name="edit" /></LinkButton>
        <ConfirmButton label={<Icon name="trash" />} title="حذف القالب" confirmLabel="حذف" message={`يُحذف القالب «${t.label}». المهام التي أُنشئت منه لا تتأثر.`} onConfirm={() => saveSettings({ taskTemplates: T.filter(x => x.id !== t.id) })} /></li>)}</ul></div>}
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
