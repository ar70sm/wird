import { useState } from 'react';
import { deleteHabit, saveHabit, saveHabits, toggleActive, uid, useStore } from '../state/store';
import { byOrder, descendants, isActive, isTask, scheduleOn, withSchedule } from '../habits/engine';
import { GREGORIAN_MONTHS, HIJRI_MONTHS, todayKey } from '../habits/dates';
import { describeSchedule, WEEKDAYS } from '../habits/describe';
import type { AthkarRef, Cal, Habit, HabitType, Schedule, TaskLink } from '../habits/types';
import { findCollection, sourcesOf } from '../athkar/sources';
import { go } from './router';
import { Button, Card, CatIcon, ConfirmButton, Empty, ErrorList, Field, Icon, LinkButton, Modal, Seg, Tip, Title } from './kit';
import { CategoryEditor, CategoryManager } from './Categories';
import { Library } from './Library';
import { LinksEditor } from './Links';
import { DraftEditor, cleanDrafts } from './DraftEditor';
import { instantiate, type Draft } from '../habits/library';
import { TaskForm, TasksBundle } from './Tasks';

export const TYPE_LABEL: Record<HabitType, string> = {
  check: 'إنجاز (تم / لم يتم)', count: 'عدد', quantity: 'مقدار أو مدة', checklist: 'قائمة عناصر', quran: 'ورد قرآني', athkar: 'أذكار بعدّاد', group: 'مهمة تضم مهام داخلية',
};
const CREATABLE: HabitType[] = ['check', 'count', 'quantity', 'checklist', 'athkar', 'group'];
const KINDS: [Schedule['kind'], string][] = [['daily', 'يوميًا'], ['weekdays', 'أيام من الأسبوع'], ['monthdays', 'أيام من الشهر'], ['interval', 'تكرار دوري'], ['yearly', 'سنويًا'], ['none', 'بلا جدول ثابت']];

function Editor({ habit, parentId, onClose }: { habit?: Habit; parentId?: string; onClose: () => void }) {
  const s = useStore();
  const today = todayKey();
  const parent = s.habits.find(h => h.id === (habit?.parentId ?? parentId));
  const initial = habit ? scheduleOn(habit, today).schedule : ({ kind: 'daily' } as Schedule);
  const [name, setName] = useState(habit?.name ?? '');
  const [description, setDescription] = useState(habit?.description ?? '');
  const [categoryId, setCategoryId] = useState(habit?.categoryId ?? '');
  const [type, setType] = useState<HabitType>(habit?.type ?? 'check');
  const [target, setTarget] = useState(String(habit && (habit.type === 'count' || habit.type === 'quantity') ? habit.target : ''));
  const [min, setMin] = useState(habit?.min ? String(habit.min) : '');
  const [minMode, setMinMode] = useState<'count' | 'percent'>(habit?.minMode ?? 'count');
  const [weight, setWeight] = useState(String(habit?.weight ?? 1));
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [items, setItems] = useState(habit?.items.length ? habit.items : [{ id: uid(), text: '' }]);
  const [ref, setRef] = useState<AthkarRef | undefined>(habit?.athkar);
  const [filter, setFilter] = useState('');
  const [kind, setKind] = useState<Schedule['kind']>(initial.kind);
  const [weekdays, setWeekdays] = useState<number[]>(initial.kind === 'weekdays' ? initial.days : []);
  const [monthdays, setMonthdays] = useState<number[]>(initial.kind === 'monthdays' ? initial.days : []);
  const [mCal, setMCal] = useState<Cal>(initial.kind === 'monthdays' ? initial.calendar ?? 'gregorian' : 'gregorian');
  const [every, setEvery] = useState(initial.kind === 'interval' ? initial.every : 2);
  const [yCal, setYCal] = useState<Cal>(initial.kind === 'yearly' ? initial.calendar : 'gregorian');
  const [yMonth, setYMonth] = useState(initial.kind === 'yearly' ? initial.month : 1);
  const [yDay, setYDay] = useState(initial.kind === 'yearly' ? initial.day : 1);
  const [onceDate, setOnceDate] = useState(initial.kind === 'once' ? initial.date : today);
  const [startDate, setStart] = useState(habit?.startDate ?? today);
  const [endDate, setEnd] = useState(habit?.endDate ?? '');
  const [active, setActiveFlag] = useState(habit ? isActive(habit) : true);
  const [links, setLinks] = useState<TaskLink[]>(habit?.links ?? []);
  const [adv, setAdv] = useState(!!(habit && (habit.description || habit.categoryId || habit.min || habit.weight || habit.kLink || habit.links?.length || habit.endDate || !isActive(habit))));
  const [kId, setKId] = useState(habit?.kLink?.id ?? '');
  const [kAsk, setKAsk] = useState(habit?.kLink?.ask ?? false);
  const [newKids, setNewKids] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [newCat, setNewCat] = useState(false);
  const flip = (list: number[], d: number) => (list.includes(d) ? list.filter(x => x !== d) : [...list, d].sort((a, b) => a - b));
  const sources = sourcesOf(s.athkar, s.packs);
  const kids = habit ? s.habits.filter(h => h.parentId === habit.id).sort(byOrder) : [];
  /** إعادة ترتيب المهام الداخلية: تُعطى كل مهمة رقم ترتيبها الجديد */
  const moveKid = (i: number, d: number) => { const a = [...kids], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; void saveHabits(a.map((k, n) => ({ ...k, order: n, updatedAt: new Date().toISOString() }))); };

  async function submit(e: any) {
    e.preventDefault();
    const clean = items.map(i => ({ ...i, text: i.text.trim() })).filter(i => i.text);
    const numeric = type === 'count' || type === 'quantity';
    const errs: string[] = [];
    if (!name.trim()) errs.push('اكتب اسم العادة.');
    if (numeric && !(Number(target) > 0)) errs.push('حدد هدفًا أكبر من صفر.');
    if (type === 'count' && !Number.isInteger(Number(target))) errs.push('العدد المستهدف يجب أن يكون صحيحًا.');
    if (numeric && min.trim() && !(Number(min) > 0 && Number(min) < Number(target))) errs.push('الحد الأدنى يجب أن يكون أكبر من صفر وأقل من الهدف (أو اتركه فارغًا).');
    const listLike = type === 'group' || type === 'checklist';
    if (listLike && min.trim()) {
      const m = Number(min);
      if (minMode === 'percent' ? !(m > 0 && m < 100) : !(Number.isInteger(m) && m > 0)) errs.push(minMode === 'percent' ? 'نسبة الحد الأدنى يجب أن تكون بين 1 و99.' : 'الحد الأدنى يجب أن يكون عددًا صحيحًا موجبًا.');
      else if (type === 'checklist' && minMode === 'count' && m >= clean.length) errs.push('الحد الأدنى يجب أن يكون أقل من عدد العناصر.');
    }
    if (!(Number(weight) > 0 && Number(weight) <= 1000)) errs.push('المعامل يجب أن يكون أكبر من صفر.');
    if (type === 'checklist' && !clean.length) errs.push('أضف عنصرًا واحدًا على الأقل.');
    if (type === 'athkar' && !(ref && findCollection(sources.find(x => x.id === ref.source)?.collection, ref.collection))) errs.push('اختر مجموعة الأذكار.');
    if (kind === 'weekdays' && !weekdays.length) errs.push('اختر يومًا من أيام الأسبوع.');
    if (kind === 'monthdays' && !monthdays.length) errs.push('اختر يومًا من أيام الشهر.');
    if (kind === 'interval' && !(Number.isInteger(every) && every >= 1)) errs.push('فترة التكرار يوم واحد على الأقل.');
    if (kind === 'yearly' && !(yDay >= 1 && yDay <= 31)) errs.push('اليوم يجب أن يكون بين 1 و31.');
    if (kind === 'once' && !onceDate) errs.push('حدد تاريخ المهمة.');
    if (!startDate) errs.push('حدد تاريخ البداية.');
    if (endDate && endDate < startDate) errs.push('تاريخ النهاية قبل تاريخ البداية.');
    setErrors(errs);
    if (errs.length) return;
    const schedule: Schedule = kind === 'weekdays' ? { kind, days: weekdays } : kind === 'monthdays' ? { kind, days: monthdays, calendar: mCal }
      : kind === 'interval' ? { kind, every } : kind === 'yearly' ? { kind, month: yMonth, day: yDay, calendar: yCal } : kind === 'once' ? { kind, date: onceDate } : { kind };
    const now = new Date().toISOString();
    const base = {
      name: name.trim(), description: description.trim(), categoryId: parent ? undefined : categoryId || undefined, type, startDate: kind === 'once' && onceDate < startDate ? onceDate : startDate,
      endDate: endDate || undefined, updatedAt: now, target: numeric ? Number(target) : 1, min: (numeric || type === 'group' || type === 'checklist') && min.trim() ? Number(min) : undefined, minMode: (type === 'group' || type === 'checklist') && min.trim() ? minMode : undefined, weight: Number(weight) === 1 ? undefined : Number(weight), unit: numeric ? unit.trim() : '',
      kLink: type === 'check' && kId ? { id: kId, ask: kAsk } : undefined,
      items: type === 'checklist' ? clean : [], athkar: type === 'athkar' ? ref : undefined, links: links.filter(l => l.value.trim()).length ? links.filter(l => l.value.trim()) : undefined,
    };
    let next: Habit = habit
      ? { ...habit, ...base, schedules: withSchedule({ ...habit, startDate: base.startDate }, schedule, today) }
      : { id: uid(), ...base, parentId: parent?.id, schedules: [{ from: base.startDate, schedule }], pauses: [], createdAt: now };
    if (active !== isActive(next))
      next = { ...next, pauses: active ? next.pauses.map(p => (p.to ? p : { ...p, to: today })) : [...next.pauses, { from: today }] };
    const extra = type === 'group' ? cleanDrafts(newKids) : [];
    if (extra.length) {
      const inst = instantiate({ name: '_', type: 'group', children: extra }, { today, uid }).slice(1), ids = new Set(inst.map(x => x.id));
      const roots = inst.filter(x => !ids.has(x.parentId ?? '')).map((x, i) => ({ ...x, parentId: next.id, order: kids.length + i })), rest = inst.filter(x => ids.has(x.parentId ?? ''));
      await saveHabits([...roots, ...rest, next]); onClose();
    } else { await saveHabit(next); if (!habit && type === 'group') go(`/habits?edit=${next.id}`); else onClose(); }
  }
  const months = (yCal === 'hijri' ? HIJRI_MONTHS : GREGORIAN_MONTHS);
  const shownSources = sources.map(src => ({ ...src, names: Object.keys(src.collection).filter(n => !filter.trim() || n.includes(filter.trim())) })).filter(x => x.names.length);
  return (
    <Modal wide title={habit ? 'تعديل العادة' : parent ? `مهمة داخلية في «${parent.name}»` : 'عادة أو ورد جديد'} onClose={onClose}>
      <form className="space-y-3" onSubmit={submit} noValidate>
        <Field label="الاسم"><input value={name} onChange={(e: any) => setName(e.target.value)} required /></Field>
        <Field label={habit ? 'نوع المتابعة (ثابت بعد الإنشاء حفاظًا على السجل)' : 'نوع المتابعة'}>
          <select value={type} disabled={!!habit} onChange={(e: any) => setType(e.target.value)}>
            {(habit?.type === 'quran' ? (['quran'] as HabitType[]) : CREATABLE).map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </Field>
        {!habit && <p className="text-sm text-muted">للورد القرآني أنشئ ختمة من <a className="underline" href="#/quran">قسم القرآن</a>.</p>}
        {(type === 'count' || type === 'quantity') && <div className="grid grid-cols-2 gap-2">
          <Field label="الهدف"><input type="number" min="0" step={type === 'count' ? 1 : 'any'} inputMode="decimal" value={target} onChange={(e: any) => setTarget(e.target.value)} /></Field>
          <Field label="الوحدة"><input value={unit} placeholder={type === 'count' ? 'مرة' : 'دقيقة، صفحة…'} onChange={(e: any) => setUnit(e.target.value)} /></Field>
        </div>}
        {type === 'checklist' && <fieldset className="space-y-2"><legend className="text-sm text-muted">العناصر</legend>
          {items.map((it, i) => <div key={it.id} className="flex gap-2">
            <input aria-label={`العنصر ${i + 1}`} value={it.text} onChange={(e: any) => setItems(items.map(x => (x.id === it.id ? { ...x, text: e.target.value } : x)))} />
            <Button variant="ghost" aria-label="حذف العنصر" onClick={() => setItems(items.filter(x => x.id !== it.id))}><Icon name="trash" /></Button>
          </div>)}
          <Button variant="soft" onClick={() => setItems([...items, { id: uid(), text: '' }])}><Icon name="plus" />عنصر</Button>
        </fieldset>}
        {type === 'athkar' && <fieldset className="space-y-2"><legend className="text-sm text-muted">مجموعة الأذكار (تُفتح صفحة الأذكار عند الضغط على المهمة)</legend>
          {!sources.length && <p className="text-danger">لا توجد أذكار محمّلة. حمّلها من الإعدادات.</p>}
          <input type="search" aria-label="بحث في الأذكار" placeholder="بحث" value={filter} onChange={(e: any) => setFilter(e.target.value)} />
          <div className="max-h-52 space-y-2 overflow-auto rounded-xl border border-line p-2">
            {shownSources.map(src => <div key={src.id}><p className="text-xs text-muted">{src.title}</p>
              {src.names.map(n => <label key={n} className="flex items-center gap-2 py-1"><input type="radio" name="coll" checked={ref?.source === src.id && ref.collection === n} onChange={() => { setRef({ source: src.id, collection: n }); if (!name.trim()) setName(n); }} />{n}</label>)}</div>)}
          </div></fieldset>}
        {type === 'group' && <fieldset className="space-y-2 rounded-xl border border-line p-3"><legend className="flex items-center gap-1 px-1 text-sm text-muted">المهام الداخلية ({kids.length + newKids.length})
          <Tip>تُنجز المهمة حين تُنجز مهامها الداخلية المستحقة في اليوم، ويمكن أن تحوي مهامًا من أي نوع بما فيها مجموعات أخرى. تُحفظ المهام الجديدة مع المهمة نفسها.</Tip></legend>
          {habit && kids.length > 0 && <ul className="space-y-2">{kids.map((c, i) => <li key={c.id} className="flex items-center gap-2 rounded-lg bg-soft p-2"><span className="min-w-0 flex-1"><b>{c.name}</b><span className="block text-xs text-muted">{TYPE_LABEL[c.type]}{c.weight && c.weight !== 1 ? ` · معامل ${c.weight}` : ''} · {describeSchedule(scheduleOn(c, today).schedule)}</span></span>
            <Button variant="ghost" aria-label="تحريك للأعلى" disabled={!i} onClick={() => moveKid(i, -1)}><Icon name="up" /></Button>
            <Button variant="ghost" aria-label="تحريك للأسفل" disabled={i === kids.length - 1} onClick={() => moveKid(i, 1)}><Icon name="down" /></Button>
            <LinkButton variant="ghost" href={`#/habits?edit=${c.id}`}><Icon name="edit" /></LinkButton></li>)}</ul>}
          <DraftEditor khatmah value={newKids} onChange={setNewKids} addLabel="مهمة داخلية" />
        </fieldset>}
        <Field label="الجدول الزمني"><select value={kind} onChange={(e: any) => setKind(e.target.value)}>{KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
        {parent && <p className="text-sm text-muted">المهمة الداخلية تُجدول داخل جدول «{parent.name}».</p>}
        {kind === 'weekdays' && <div className="flex flex-wrap gap-2">{WEEKDAYS.map((d, i) => <Button key={d} variant={weekdays.includes(i) ? 'primary' : 'soft'} aria-pressed={weekdays.includes(i)} onClick={() => setWeekdays(flip(weekdays, i))}>{d}</Button>)}</div>}
        {kind === 'monthdays' && <div className="space-y-2"><Seg label="التقويم" value={mCal} onChange={setMCal} options={[['gregorian', 'ميلادي'], ['hijri', 'هجري']]} />
          <div className="grid grid-cols-7 gap-1">{Array.from({ length: mCal === 'hijri' ? 30 : 31 }, (_, i) => i + 1).map(d => <Button key={d} className="!px-0" variant={monthdays.includes(d) ? 'primary' : 'soft'} aria-pressed={monthdays.includes(d)} onClick={() => setMonthdays(flip(monthdays, d))}>{d}</Button>)}</div></div>}
        {kind === 'interval' && <Field label="مرة كل (أيام)"><input type="number" min="1" value={every} onChange={(e: any) => setEvery(Number(e.target.value))} /></Field>}
        {kind === 'yearly' && <div className="space-y-2"><Seg label="التقويم" value={yCal} onChange={setYCal} options={[['gregorian', 'ميلادي'], ['hijri', 'هجري']]} />
          <div className="grid grid-cols-2 gap-2"><Field label="الشهر"><select value={yMonth} onChange={(e: any) => setYMonth(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
            <Field label="اليوم"><input type="number" min="1" max={yCal === 'hijri' ? 30 : 31} value={yDay} onChange={(e: any) => setYDay(Number(e.target.value))} /></Field></div>
          {yCal === 'hijri' && <p className="text-sm text-muted">التاريخ الهجري وفق تقويم أم القرى، وقد يختلف يومًا عن رؤية الهلال.</p>}</div>}
        {kind === 'once' && <Field label="تاريخ المهمة"><input type="date" value={onceDate} onChange={(e: any) => setOnceDate(e.target.value)} /></Field>}
        <button type="button" className="text-sm font-bold text-brand underline" aria-expanded={adv} onClick={() => setAdv(!adv)}>{adv ? 'إخفاء الإعدادات المتقدمة' : 'إعدادات متقدمة'}</button>
        {adv && <div className="space-y-3 rounded-xl border border-line p-3">
        {type === 'check' && s.khatmahs.length > 0 && <div className="space-y-2">
          <Field label="ربط بختمة" hint="تظهر مع العادة ورد اليوم وزر للذهاب إلى الختمة. ولا يمكن إتمام العادة وفي الختمة أوراد متأخرة.">
            <select value={kId} onChange={(e: any) => setKId(e.target.value)}><option value="">بلا ربط</option>{s.khatmahs.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select></Field>
          {kId && <label className="flex items-center gap-2"><input type="checkbox" checked={kAsk} onChange={(e: any) => setKAsk(e.target.checked)} />سؤالي عن تغيير موضع القراءة عند الإتمام</label>}
        </div>}
        <Field label="الوصف (اختياري)"><textarea rows={2} value={description} onChange={(e: any) => setDescription(e.target.value)} /></Field>
        {!parent && <Field label="التصنيف (اختياري)"><div className="flex gap-2">
          <select value={categoryId} onChange={(e: any) => setCategoryId(e.target.value)}><option value="">بلا تصنيف</option>{s.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <Button variant="soft" onClick={() => setNewCat(true)} aria-label="تصنيف جديد"><Icon name="plus" /></Button></div></Field>}
        <Field label={parent ? `معامل المهمة داخل «${parent.name}» (الافتراضي 1)` : 'معامل المهمة في نسبة إنجاز اليوم (الافتراضي 1)'}><input type="number" min="0.1" step="any" inputMode="decimal" value={weight} onChange={(e: any) => setWeight(e.target.value)} /></Field>
        <p className="-mt-2 text-sm text-muted">{parent ? 'يؤثر المعامل في نسبة إنجاز المهمة الأم: مهمة بمعامل 3 وأخرى بمعامل 1، فإن أُنجزت الأولى فقط فالنسبة 75%.' : 'يؤثر المعامل في نسبة إنجازك اليومية على الرئيسية: الأكبر معامله يُحسب أثقل.'}</p>
        {(type === 'count' || type === 'quantity') && <><Field label="الحد الأدنى (اختياري)"><input type="number" min="0" step={type === 'count' ? 1 : 'any'} inputMode="decimal" value={min} onChange={(e: any) => setMin(e.target.value)} /></Field>
          <p className="text-sm text-muted">عند بلوغ الحد الأدنى تُعدّ المهمة منجزة ويبقى شريطها ناقصًا حتى الهدف.</p></>}
        {(type === 'group' || type === 'checklist') && <fieldset className="space-y-2 rounded-xl border border-line p-3"><legend className="px-1 text-sm text-muted">الحد الأدنى للإنجاز (اختياري)</legend>
          <div className="grid grid-cols-2 gap-2">
            <Field label="يُحتسب بـ"><select value={minMode} onChange={(e: any) => setMinMode(e.target.value)}>
              <option value="count">{type === 'group' ? 'عدد المهام المنجزة (مهمتان من ثلاث مثلًا)' : 'عدد العناصر المنجزة'}</option>
              <option value="percent">{type === 'group' ? 'نسبة الإنجاز (تتأثر بمعامل كل مهمة)' : 'نسبة الإنجاز'}</option></select></Field>
            <Field label={minMode === 'percent' ? 'النسبة %' : 'العدد'}><input type="number" min="1" step="1" inputMode="numeric" value={min} onChange={(e: any) => setMin(e.target.value)} /></Field></div>
          <p className="text-sm text-muted">عند بلوغ الحد الأدنى تُعدّ المهمة منجزة مع الإشارة إلى أنها غير مكتملة. اتركه فارغًا ليلزم إنجاز الكل.</p></fieldset>}
        <LinksEditor links={links} onChange={setLinks} />
        <div className="grid grid-cols-2 gap-2">
          <Field label="تاريخ البداية"><input type="date" value={startDate} onChange={(e: any) => setStart(e.target.value)} /></Field>
          <Field label="تاريخ النهاية (اختياري)"><div className="flex gap-1"><input type="date" value={endDate} onChange={(e: any) => setEnd(e.target.value)} />{endDate && <Button variant="ghost" aria-label="مسح تاريخ النهاية" onClick={() => setEnd('')}><Icon name="x" /></Button>}</div></Field>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={active} onChange={(e: any) => setActiveFlag(e.target.checked)} />مفعّلة</label>
        </div>}
        <ErrorList errors={errors} />
        <div className="flex justify-end gap-2"><Button variant="soft" onClick={onClose}>إلغاء</Button><Button type="submit">حفظ</Button></div>
      </form>
      {newCat && <CategoryEditor onClose={() => setNewCat(false)} onSaved={c => setCategoryId(c.id)} />}
    </Modal>
  );
}

export function Habits({ editing, parent, lib }: { editing: string | null; parent: string | null; lib: boolean }) {
  const s = useStore();
  const today = todayKey();
  const [libOpen, setLibOpen] = useState(lib);
  const [cats, setCats] = useState(false);
  const habit = s.habits.find(h => h.id === editing);
  const list = s.habits.filter(h => !h.parentId && !isTask(h)).sort(byOrder);
  const unlinked = s.khatmahs.filter(k => !s.habits.some(h => h.khatmahId === k.id));
  const close = () => go(habit?.parentId ?? parent ? `/habits?edit=${habit?.parentId ?? parent}` : '/habits');
  return <>
    <Title action={<div className="flex flex-wrap gap-2"><LinkButton href="#/habits?edit=new"><Icon name="plus" />عادة</LinkButton><LinkButton variant="soft" href="#/habits?edit=newtask"><Icon name="plus" />مهمة</LinkButton><Button variant="soft" onClick={() => setLibOpen(true)}><Icon name="grid" />المكتبة</Button><Button variant="soft" onClick={() => setCats(true)}><Icon name="tag" />التصنيفات</Button></div>}>العادات والأوراد</Title>
    <TasksBundle onLibrary={() => setLibOpen(true)} />
    {!list.length && <Empty title="لا توجد عادات بعد"><div className="flex flex-wrap justify-center gap-2"><LinkButton href="#/habits?edit=new">أضف أول عادة</LinkButton><Button variant="soft" onClick={() => setLibOpen(true)}>من القوالب الجاهزة</Button></div></Empty>}
    {unlinked.length > 0 && <p className="text-sm text-muted">لديك ختمات غير ظاهرة في الرئيسية؛ يمكنك ربطها من صفحة الختمة.</p>}
    <ul className="space-y-3">{list.map(h => {
      const cat = s.categories.find(c => c.id === h.categoryId), n = descendants(h.id, s.habits).length;
      return <li key={h.id}><Card color={cat?.color} className={`space-y-2 ${isActive(h) ? '' : 'opacity-70'}`}>
        <h2 className="flex items-center gap-2 font-bold">{cat && <CatIcon icon={cat.icon} className="size-5" />}{h.name}{!isActive(h) && <span className="rounded-full bg-soft px-2 text-sm">متوقفة</span>}</h2>
        <p className="text-sm text-muted">{[cat?.name, TYPE_LABEL[h.type], n ? `${n} مهمة داخلية` : '', describeSchedule(scheduleOn(h, today).schedule), h.endDate ? `حتى ${h.endDate}` : `من ${h.startDate}`].filter(Boolean).join(' · ')}</p>
        <div className="flex flex-wrap gap-2">
          <LinkButton variant="soft" href={`#/habits?edit=${h.id}`}><Icon name="edit" />تعديل</LinkButton>
          <Button variant="ghost" onClick={() => toggleActive(h)}>{isActive(h) ? 'إيقاف' : 'تفعيل'}</Button>
          <ConfirmButton label="حذف" title="حذف العادة" confirmLabel="حذف نهائي" onConfirm={() => deleteHabit(h)}
            message={h.type === 'quran' ? 'ستختفي من الرئيسية، وتبقى الختمة وسجل قراءتها في قسم القرآن.' : `ستُحذف «${h.name}»${n ? ` وكل مهامها الداخلية (${n})` : ''} وكل سجل إنجازها. للاحتفاظ بالسجل اختر «إيقاف» بدلًا من الحذف.`} />
        </div>
      </Card></li>;
    })}</ul>
    {(editing === 'new' || (habit && !isTask(habit))) && <Editor key={editing} habit={habit} parentId={parent ?? undefined} onClose={close} />}
    {(editing === 'newtask' || (habit && isTask(habit))) && <TaskForm key={editing} habit={habit} onClose={() => go('/habits')} />}
    {libOpen && <Library onClose={() => { setLibOpen(false); if (lib) go('/habits'); }} />}
    {cats && <CategoryManager onClose={() => setCats(false)} />}
  </>;
}
