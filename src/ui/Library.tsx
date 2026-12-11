import { useRef, useState } from 'react';
import { addFromTpl, saveSettings, uid, useStore } from '../state/store';
import { BASE, baseCategory, buildTpl, isTpl, mapText, type Draft, type Tpl } from '../habits/library';
import { evalDate, fillText } from '../habits/formula';
import { todayKey, formatGregorian } from '../habits/dates';
import { describeSchedule } from '../habits/describe';
import type { Schedule } from '../habits/types';
import { Button, Card, CatIcon, ConfirmButton, ErrorList, Field, Icon, Modal, Seg, Tip } from './kit';
import { DraftEditor, DTYPE, cleanDrafts } from './DraftEditor';

const needsAthkar = (d: Draft): boolean => d.type === 'athkar' || !!d.children?.some(needsAthkar);
const Tree = ({ list }: { list: Draft[] }) => <ul className="ps-4">{list.map((d, i) => <li key={i} className="list-disc">{d.name || '(بلا اسم)'}{d.children?.length ? <Tree list={d.children} /> : null}</li>)}</ul>;

/** استخدام قالب: اسم وتاريخ وخيارات، مع معاينة للمهام بعد الدمج */
function UseTemplate({ t, onDone, onClose }: { t: Tpl; onDone: () => void; onClose: () => void }) {
  const s = useStore(), today = todayKey();
  const [name, setName] = useState(fillText(t.root.name, today));
  const [date, setDate] = useState(evalDate(t.date ?? '', today) ?? '');
  const [sel, setSel] = useState<string[]>((t.options ?? []).filter(o => o.default).map(o => o.id));
  const [errors, setErrors] = useState<string[]>([]);
  const c = s.settings, draft = mapText(buildTpl(t, sel, { maghribFirst: c.calendar === 'hijri' && c.dayStart === 'maghrib' }), x => fillText(x, today));
  const blocked = !s.athkar && needsAthkar(draft);
  async function go(e: any) {
    e.preventDefault();
    const errs: string[] = [];
    if (!name.trim()) errs.push('اكتب اسم المهمة.');
    if (t.kind === 'task' && !date) errs.push('حدد موعد المهمة.');
    if (blocked) errs.push('ملف الأذكار غير محمّل؛ حمّله من الإعدادات أو ألغِ الخيار الذي يحتاجه.');
    setErrors(errs); if (errs.length) return;
    await addFromTpl(t, sel, { name, date: t.kind === 'task' ? date : undefined }); onDone();
  }
  return <Modal title={`إضافة من قالب «${t.label}»`} onClose={onClose}>
    <form className="space-y-3" onSubmit={go} noValidate>
      <Field label="الاسم"><input value={name} onChange={(e: any) => setName(e.target.value)} /></Field>
      {t.kind === 'task' && <Field label="موعد المهمة"><input type="date" value={date} onChange={(e: any) => setDate(e.target.value)} /></Field>}
      {!!t.options?.length && <fieldset className="space-y-2 rounded-xl border border-line p-3"><legend className="px-1 text-sm text-muted">اختر ما تريد إضافته</legend>
        {t.options.map(o => <label key={o.id} className="flex items-center gap-2"><input type="checkbox" checked={sel.includes(o.id)} onChange={() => setSel(sel.includes(o.id) ? sel.filter(x => x !== o.id) : [...sel, o.id])} />{o.label}</label>)}</fieldset>}
      {!!draft.children?.length && <div className="rounded-xl bg-soft p-3 text-sm"><p className="mb-1 font-bold">ستُضاف:</p><Tree list={draft.children} /></div>}
      <ErrorList errors={errors} />
      <div className="flex justify-end gap-2"><Button variant="soft" onClick={onClose}>إلغاء</Button><Button type="submit">إضافة</Button></div>
    </form>
  </Modal>;
}

const WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
/** إنشاء قالب أو تعديله (قوالب المستخدم فقط؛ الأساسية تُنسخ ثم تُعدَّل النسخة) */
function TemplateEditor({ init, onClose }: { init: Tpl | null; onClose: () => void }) {
  const s = useStore(), today = todayKey();
  const [label, setLabel] = useState(init?.label ?? '');
  const [description, setDescription] = useState(init?.description ?? '');
  const [category, setCategory] = useState(init?.category ?? '');
  const [kind, setKind] = useState<Tpl['kind']>(init?.kind ?? 'task');
  const [root, setRoot] = useState<Draft>(init?.root ?? { name: '', type: 'check' });
  const [date, setDate] = useState(init?.date ?? '');
  const sch0 = init?.root.schedule;
  const [schKind, setSchKind] = useState<'daily' | 'weekdays' | 'none' | 'keep'>(!sch0 || sch0.kind === 'daily' ? 'daily' : sch0.kind === 'weekdays' ? 'weekdays' : sch0.kind === 'none' ? 'none' : 'keep');
  const [days, setDays] = useState<number[]>(sch0?.kind === 'weekdays' ? sch0.days : []);
  const [options, setOptions] = useState(init?.options ?? []);
  const [merge, setMerge] = useState(init?.mergeSame ?? true);
  const [errors, setErrors] = useState<string[]>([]);
  const names = [...new Set([...s.categories.map(c => c.name), ...(category ? [category] : [])])];
  const schedule: Schedule | undefined = kind === 'task' ? undefined : schKind === 'weekdays' ? { kind: 'weekdays', days } : schKind === 'none' ? { kind: 'none' } : schKind === 'keep' ? sch0 : { kind: 'daily' };
  async function save(e: any) {
    e.preventDefault();
    const errs: string[] = [];
    if (!label.trim()) errs.push('اكتب اسمًا للقالب.');
    if (kind === 'task' && date.trim() && evalDate(date, today) === null) errs.push('معادلة التاريخ غير مفهومة؛ اكتب تاريخًا أو مثل Date()+3.');
    if (kind === 'habit' && schKind === 'weekdays' && !days.length) errs.push('اختر يومًا من أيام الأسبوع.');
    if (options.some(o => !o.label.trim())) errs.push('لكل خيار كلمة؛ اكتب كلمته أو احذفه.');
    if (root.type === 'athkar' && !root.athkar) errs.push('اختر مجموعة الأذكار للمهمة الرئيسية.');
    setErrors(errs); if (errs.length) return;
    const [r] = cleanDrafts([{ ...root, name: root.name.trim() || ' ' }]);
    const t: Tpl = { id: init?.id ?? uid(), label: label.trim(), description: description.trim() || undefined, category: category || undefined, kind,
      root: { ...r!, name: root.name.trim(), schedule: schedule && schedule.kind !== 'daily' ? schedule : kind === 'habit' ? { kind: 'daily' } : undefined },
      date: kind === 'task' ? date.trim() : undefined,
      options: options.length ? options.map(o => ({ ...o, label: o.label.trim(), items: cleanDrafts(o.items) })) : undefined, mergeSame: options.length ? merge : undefined };
    const cur = s.settings.templates;
    await saveSettings({ templates: cur.some(x => x.id === t.id) ? cur.map(x => (x.id === t.id ? t : x)) : [...cur, t] });
    onClose();
  }
  return <Modal wide title={init && s.settings.templates.some(x => x.id === init.id) ? 'تعديل القالب' : 'قالب جديد'} onClose={onClose}>
    <form className="space-y-3" onSubmit={save} noValidate>
      <Field label="اسم القالب"><input value={label} onChange={(e: any) => setLabel(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="التصنيف"><select value={category} onChange={(e: any) => setCategory(e.target.value)}><option value="">بلا تصنيف</option>{names.map(n => <option key={n}>{n}</option>)}</select></Field>
        <Field label="النوع"><Seg label="النوع" value={kind} onChange={setKind} options={[['task', 'مهمة'], ['habit', 'عادة']]} /></Field>
      </div>
      <Field label="وصف القالب (اختياري)"><input value={description} onChange={(e: any) => setDescription(e.target.value)} /></Field>
      <fieldset className="space-y-2 rounded-xl border border-line p-3"><legend className="flex items-center gap-1 px-1 text-sm text-muted">المهمة الرئيسية
        <Tip>اترك أي حقل فارغًا ليُملأ عند الاستخدام. في الاسم والوصف اكتب {'{Date()+3}'} لإدراج التاريخ بجوار النص، أو {'{Date()+3:هجري}'} للتاريخ الهجري. أضف تحتها مهامًا فرعية ثابتة من أي نوع.</Tip></legend>
        <DraftEditor single value={[root]} onChange={v => setRoot(v[0] ?? root)} />
        {kind === 'task' ? <Field label="موعد المهمة (تاريخ أو معادلة، اختياري)" hint="مثل Date()+3 أي بعد ثلاثة أيام من يوم الاستخدام، أو Date()-1، أو تاريخ ثابت 2026-12-31. تُترك فارغة لتحديدها عند الاستخدام.">
          <input dir="ltr" value={date} placeholder="Date()+3" onChange={(e: any) => setDate(e.target.value)} /></Field>
          : <Field label="الجدول"><select value={schKind} onChange={(e: any) => setSchKind(e.target.value)}><option value="daily">يوميًا</option><option value="weekdays">أيام من الأسبوع</option><option value="none">بلا جدول ثابت</option>{sch0 && schKind === 'keep' && <option value="keep">{describeSchedule(sch0)}</option>}</select></Field>}
        {kind === 'task' && date.trim() && <p className="text-sm text-muted">{evalDate(date, today) ? `إن استُخدم اليوم: ${formatGregorian(evalDate(date, today)!)}` : 'المعادلة غير مفهومة.'}</p>}
        {kind === 'habit' && schKind === 'weekdays' && <div className="flex flex-wrap gap-2">{WD.map((n, i) => <label key={n} className="flex items-center gap-1"><input type="checkbox" checked={days.includes(i)} onChange={() => setDays(days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort())} />{n}</label>)}</div>}
      </fieldset>
      <fieldset className="space-y-2 rounded-xl border border-line p-3"><legend className="flex items-center gap-1 px-1 text-sm text-muted">خيارات القالب (اختياري)
        <Tip>كل خيار كلمة، وتحتها مهام من أي نوع تُضاف عند اختيار الخيار. عند اختيار أكثر من خيار تُدمج المهام المتفقة في الاسم: تُضاف مرة واحدة وتُجمع مهامها الفرعية (مثل الفجر: «على وقتها» و«في المسجد»).</Tip></legend>
        {options.map(o => <div key={o.id} className="space-y-2 rounded-xl bg-soft p-2">
          <div className="flex items-center gap-2"><input aria-label="كلمة الخيار" placeholder="كلمة الخيار" value={o.label} onChange={(e: any) => setOptions(options.map(x => (x.id === o.id ? { ...x, label: e.target.value } : x)))} />
            <label className="flex flex-none items-center gap-1 text-sm"><input type="checkbox" checked={!!o.default} onChange={(e: any) => setOptions(options.map(x => (x.id === o.id ? { ...x, default: e.target.checked } : x)))} />محدد مسبقًا</label>
            <Button variant="ghost" aria-label="حذف الخيار" onClick={() => setOptions(options.filter(x => x.id !== o.id))}><Icon name="trash" /></Button></div>
          <DraftEditor value={o.items} onChange={v => setOptions(options.map(x => (x.id === o.id ? { ...x, items: v } : x)))} addLabel="مهمة تُضاف مع الخيار" />
        </div>)}
        <Button variant="soft" onClick={() => setOptions([...options, { id: uid(), label: '', items: [] }])}><Icon name="plus" />خيار</Button>
        {options.length > 0 && <label className="flex items-center gap-2"><input type="checkbox" checked={merge} onChange={(e: any) => setMerge(e.target.checked)} />دمج المهام المتفقة في الاسم تلقائيًا<Tip>إن ألغيت الدمج تتكرر المهمة بعدد الخيارات التي تحويها.</Tip></label>}
      </fieldset>
      <ErrorList errors={errors} />
      <div className="flex justify-end gap-2"><Button variant="soft" onClick={onClose}>إلغاء</Button><Button type="submit">حفظ القالب</Button></div>
    </form>
  </Modal>;
}

/** ملف مشاركة القوالب */
const FILE_KIND = 'wird-templates';
function download(name: string, tpls: Tpl[]) {
  const blob = new Blob([JSON.stringify({ kind: FILE_KIND, version: 1, templates: tpls }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function Library({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [use, setUse] = useState<Tpl | null>(null);
  const [edit, setEdit] = useState<Tpl | 'new' | null>(null);
  const [dup, setDup] = useState<Tpl | null>(null);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const added = (t: Tpl) => s.habits.some(h => h.templateKey === t.id && !h.parentId);
  const packs: Tpl[] = s.packs.flatMap(p => p.templates.map(t => ({ id: `pack:${p.id}:${t.name}`, label: t.name, description: t.description, category: t.category ?? p.name, kind: 'habit' as const,
    root: { name: t.name, type: 'athkar' as const, athkar: { source: p.id, collection: t.collection }, schedule: t.schedule } })));
  const base = [...BASE, ...packs], mine = s.settings.templates;
  const needsForm = (t: Tpl) => t.kind === 'task' || !!t.options?.length || !t.root.name.trim();
  async function start(t: Tpl, skipDup = false) {
    if (!skipDup && added(t)) { setDup(t); return; }
    if (needsForm(t)) { setUse(t); return; }
    if (!s.athkar && needsAthkar(t.root) && t.root.athkar?.source === 'builtin') { setMsg('ملف الأذكار غير محمّل؛ حمّله من الإعدادات (البيانات للعمل دون اتصال).'); return; }
    await addFromTpl(t, []); setMsg(`أُضيفت «${t.label}».`);
  }
  const groupBy = (list: Tpl[], order: string[]) => {
    const names = [...new Set([...order.filter(n => list.some(t => t.category === n)), ...list.map(t => t.category ?? '')])];
    return names.map(n => ({ name: n, items: list.filter(t => (t.category ?? '') === n) })).filter(g => g.items.length);
  };
  const icon = (t: Tpl, own: boolean) => own ? s.categories.find(c => c.name === t.category)?.icon : baseCategory(t.category)?.icon ?? '📦';
  const sub = (t: Tpl) => [t.kind === 'task' ? 'مهمة' : describeSchedule(t.root.schedule ?? { kind: 'daily' }), t.options?.length ? `${t.options.length} خيارات` : ''].filter(Boolean).join(' · ');
  const card = (t: Tpl, own: boolean) => <li key={t.id}><Card className="flex flex-wrap items-center gap-2">
    <span className="grid size-9 flex-none place-items-center rounded-full bg-soft"><CatIcon icon={icon(t, own)} /></span>
    <div className="min-w-0 flex-1"><h3 className="font-bold">{t.label}</h3>{t.description && <p className="text-sm text-muted">{t.description}</p>}<p className="text-xs text-muted">{sub(t)}{added(t) ? ' · ✓ مضاف سابقًا' : ''}</p></div>
    <Button variant={added(t) ? 'soft' : 'primary'} onClick={() => start(t)}><Icon name="plus" />إضافة</Button>
    <Button variant="ghost" aria-label={own ? 'تعديل القالب' : 'نسخة قابلة للتعديل'} title={own ? 'تعديل' : 'نسخ لتعديله'} onClick={() => setEdit(own ? t : { ...t, id: uid(), label: `${t.label} (نسخة)` })}><Icon name="edit" /></Button>
    {own && <Button variant="ghost" aria-label="مشاركة القالب" title="مشاركة بملف JSON" onClick={() => download(`${t.label.replace(/[^\p{L}\p{N} ._-]/gu, '')}.wird-template.json`, [t])}><Icon name="download" /></Button>}
    {own && <ConfirmButton label={<Icon name="trash" />} title="حذف القالب" confirmLabel="حذف" message={`يُحذف القالب «${t.label}». ما أُنشئ منه من مهام لا يتأثر.`} onConfirm={() => saveSettings({ templates: mine.filter(x => x.id !== t.id) })} />}
  </Card></li>;
  async function importFile(f: File) {
    try {
      const j = JSON.parse(await f.text());
      const list: unknown[] = Array.isArray(j) ? j : j?.kind === FILE_KIND && Array.isArray(j.templates) ? j.templates : [];
      const ok = list.filter(isTpl).slice(0, 100), bad = list.length - ok.length;
      if (!ok.length) { setMsg('الملف لا يحوي قوالب صالحة.'); return; }
      const ids = new Set([...mine.map(x => x.id), ...BASE.map(x => x.id)]);
      const fresh = ok.map(t => ({ ...t, id: ids.has(t.id) ? uid() : t.id }));
      await saveSettings({ templates: [...mine, ...fresh].slice(0, 300) });
      setMsg(`أُضيف ${fresh.length} قالب إلى «قوالبي»${bad ? `، وتُجوهل ${bad} غير صالح` : ''}.`);
    } catch { setMsg('تعذرت قراءة الملف: ليس JSON صالحًا.'); }
  }
  const Group = ({ name, icon: i, children }: { name: string; icon?: string; children: any }) => <section className="space-y-2"><h3 className="flex items-center gap-2 text-lg font-bold">{i && <CatIcon icon={i} className="size-5" />}{name || 'بلا تصنيف'}</h3><ul className="space-y-2">{children}</ul></section>;
  return <Modal wide title="مكتبة القوالب" onClose={onClose}>
    {msg && <p role="status" className="rounded-xl bg-soft p-2 text-sm">{msg}</p>}
    <section className="space-y-4"><h2 className="rounded-xl bg-soft px-3 py-2 text-xl font-bold">القوالب الأساسية</h2>
      {groupBy(base, ['أوراد شرعية', 'صحة', 'تطوير الذات', 'عام']).map(g => <Group key={g.name} name={g.name} icon={icon(g.items[0]!, false)}>{g.items.map(t => card(t, false))}</Group>)}</section>
    <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft px-3 py-2"><h2 className="text-xl font-bold">قوالبي</h2>
      <span className="flex flex-wrap gap-1"><Button onClick={() => setEdit('new')}><Icon name="plus" />قالب جديد</Button>
        <Button variant="soft" onClick={() => file.current?.click()}><Icon name="upload" />استيراد</Button>
        {mine.length > 0 && <Button variant="soft" onClick={() => download('wird-templates.json', mine)}><Icon name="download" />تصدير الكل</Button>}</span></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e: any) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
      {!mine.length && <p className="text-sm text-muted">قوالبك تظهر هنا مصنّفة بحسب تصنيفات العادات، ويمكنك مشاركتها بملف JSON واستيراد قوالب غيرك.</p>}
      {groupBy(mine, s.categories.map(c => c.name)).map(g => <Group key={g.name} name={g.name} icon={s.categories.find(c => c.name === g.name)?.icon}>{g.items.map(t => card(t, true))}</Group>)}</section>
    <div className="flex justify-end"><Button variant="soft" onClick={onClose}>إغلاق</Button></div>
    {use && <UseTemplate t={use} onClose={() => setUse(null)} onDone={() => { setMsg(`أُضيفت «${use.label}».`); setUse(null); }} />}
    {edit && <TemplateEditor key={edit === 'new' ? 'new' : edit.id} init={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    {dup && <Modal title="القالب مضاف بالفعل" onClose={() => setDup(null)}>
      <p>«{dup.label}» أُضيف من قبل إلى عاداتك أو مهامك. هل تريد إضافته مرة أخرى؟</p>
      <div className="flex justify-end gap-2"><Button variant="soft" onClick={() => setDup(null)}>إلغاء</Button><Button onClick={() => { const t = dup; setDup(null); void start(t, true); }}>إضافة مرة أخرى</Button></div>
    </Modal>}
  </Modal>;
}
