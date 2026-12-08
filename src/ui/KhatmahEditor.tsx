import { useMemo, useState } from 'react';
import type { Dataset } from '../quran/types';
import { label } from '../quran/query';
import { planByAmount, splitByDays, validateWirds, wirdStats, UNIT_NAME, type Unit } from '../khatmah/engine';
import { TEMPLATES, resolveTemplate } from '../khatmah/templates';
import type { Khatmah, KhatmahType, Range } from '../khatmah/types';
import { createKhatmah, updateKhatmah, uid } from '../state/store';
import { todayKey } from '../habits/dates';
import { Button, Card, ErrorList, Field, Icon, Modal } from './kit';
import { AyahPicker } from './pickers';
import { go } from './router';

export const WirdLine = ({ ds, w, i }: { ds: Dataset; w: Range; i: number }) => {
  const st = wirdStats(ds, w);
  return <div><p className="font-bold">الورد {i + 1}: {label(ds, w.start)} ← {label(ds, w.end)}</p>
    <p className="text-sm text-muted">{st.ayahs} آية · {st.words} كلمة · {st.pages === 1 ? `صفحة ${st.firstPage}` : `الصفحات ${st.firstPage}–${st.lastPage}`}</p></div>;
};
function WirdEditor({ ds, initial, onSave, onClose }: { ds: Dataset; initial: Range; onSave: (w: Range) => void; onClose: () => void }) {
  const [w, setW] = useState(initial);
  return <Modal title="حدود الورد" onClose={onClose}>
    <AyahPicker ds={ds} label="البداية" value={w.start} onChange={start => setW({ start, end: Math.max(start, w.end) })} />
    <AyahPicker ds={ds} label="النهاية" value={w.end} onChange={end => setW({ ...w, end })} />
    <ErrorList errors={w.end < w.start ? ['النهاية قبل البداية.'] : []} />
    <div className="flex justify-end gap-2"><Button variant="soft" onClick={onClose}>إلغاء</Button><Button disabled={w.end < w.start} onClick={() => onSave(w)}>حفظ الورد</Button></div>
  </Modal>;
}

/** نافذة إنشاء الختمة أو تعديل بياناتها (الاسم والتاريخ وإعادة تقسيم الأوراد) */
export function KhatmahEditor({ ds, khatmah, onClose }: { ds: Dataset; khatmah?: Khatmah; onClose: () => void }) {
  const editing = !!khatmah;
  const templates = useMemo(() => TEMPLATES.map(t => ({ ...t, ...resolveTemplate(ds, t) })), [ds]);
  const [type, setType] = useState<KhatmahType | 'keep'>(editing ? 'keep' : 'template');
  const [templateId, setTemplate] = useState('');
  const [name, setName] = useState(khatmah?.name ?? '');
  const [startDate, setStart] = useState(khatmah?.startDate ?? todayKey());
  const [unit, setUnit] = useState<Unit>('page');
  const [days, setDays] = useState('30');
  const [amount, setAmount] = useState('10');
  const [distribute, setDistribute] = useState(false);
  const [custom, setCustom] = useState<Range[]>([]);
  const [wirdEdit, setWirdEdit] = useState<{ index: number; range: Range } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const template = templates.find(t => t.id === templateId);
  let wirds: Range[] = [], errors: string[] = [], plan: ReturnType<typeof planByAmount> | null = null;
  try {
    if (type === 'keep') wirds = khatmah!.wirds;
    else if (type === 'template') wirds = template?.wirds ?? [];
    else if (type === 'days') wirds = splitByDays(ds, unit, Number(days));
    else if (type === 'amount') { plan = planByAmount(ds, unit, Number(amount), distribute); wirds = plan.wirds; }
    else wirds = custom;
    if (wirds.length) errors = validateWirds(wirds, ds.ayahs.length);
  } catch (e) { errors = [(e as Error).message]; }
  const title = name.trim() || (type === 'template' ? template?.name ?? '' : '');
  const valid = wirds.length > 0 && !errors.length && !!startDate && !!title;
  const lastEnd = custom.length ? custom[custom.length - 1]!.end : 0;
  const [u1, uN] = UNIT_NAME[unit];
  const lastName = plan && plan.lastUnits === 1 ? u1 : uN;

  async function save() {
    setBusy(true);
    try {
      if (khatmah) { await updateKhatmah(khatmah, { name: title, startDate, wirds: type === 'keep' ? undefined : wirds }); onClose(); return; }
      const now = new Date().toISOString(), id = uid();
      await createKhatmah({ id, name: title, type: type as KhatmahType, templateId: type === 'template' ? templateId : undefined, startDate, wirds, position: 0, farthest: 0, createdAt: now, updatedAt: now });
      go(`/quran/khatmah/${id}`);
    } finally { setBusy(false); }
  }
  const modes: [KhatmahType | 'keep', string][] = [...(editing ? [['keep', 'إبقاء الأوراد'] as [any, string]] : []), ['template', 'جاهزة'], ['days', 'بعدد الأيام'], ['amount', 'بمقدار يومي'], ['custom', 'يدوية بالكامل']];
  return <Modal wide title={editing ? `تعديل الختمة: ${khatmah!.name}` : 'ختمة جديدة'} onClose={onClose}>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {modes.map(([k, t]) => <Button key={k} variant={type === k ? 'primary' : 'soft'} aria-pressed={type === k} onClick={() => { setType(k); setConfirming(false); }}>{t}</Button>)}
    </div>
    {type === 'keep' && <p className="text-sm text-muted">تعديل الاسم والتاريخ فقط؛ موضع قراءتك وسجلك يبقيان. اختر طريقة تقسيم أخرى لإعادة توزيع الأوراد (يبقى موضعك على مستوى الآية).</p>}
    {type !== 'keep' && editing && <p className="rounded-xl bg-soft p-2 text-sm">عند حفظ تقسيم جديد تُعاد حالات الأوراد وفق موضع قراءتك الحالي، ويبقى سجل القراءة.</p>}
    {type === 'template' && <ul className="space-y-2">{templates.map(t => <li key={t.id}><Card className={templateId === t.id ? '!border-brand !border-2' : ''}>
      <label className="flex gap-3"><input type="radio" name="t" disabled={!!t.errors.length} checked={templateId === t.id} onChange={() => setTemplate(t.id)} />
        <span className="space-y-1"><b className="block">{t.name} · {t.wirds.length} وردًا</b><span className="block">{t.description}</span><span className="block text-sm text-muted">المصدر: {t.source}</span></span></label>
      {t.hadith && <details className="mt-2 rounded-xl bg-soft p-2"><summary className="font-medium">نص الحديث ({t.hadith.ref})</summary><p className="mt-2 whitespace-pre-wrap leading-loose">{t.hadith.text}</p></details>}
      {t.errors.length > 0 && <div className="mt-2"><ErrorList errors={['غير متاح: فشل التحقق من هذا القالب.', ...t.errors]} /></div>}
    </Card></li>)}</ul>}
    {(type === 'days' || type === 'amount') && <Card className="grid gap-3 sm:grid-cols-2">
      <Field label="وحدة التقسيم"><select value={unit} onChange={(e: any) => setUnit(e.target.value)}><option value="page">الصفحات</option><option value="quarter">أرباع الأحزاب</option></select></Field>
      {type === 'days' ? <Field label="عدد أيام الختمة"><input type="number" min="1" value={days} onChange={(e: any) => setDays(e.target.value)} /></Field>
        : <Field label={unit === 'page' ? 'صفحات كل يوم' : 'أرباع كل يوم'}><input type="number" min="1" value={amount} onChange={(e: any) => { setAmount(e.target.value); setDistribute(false); }} /></Field>}
    </Card>}
    {type === 'amount' && plan && plan.shortLast && !distribute && <div role="alert" className="space-y-2 rounded-xl border border-brand p-3">
      <p>الورد الأخير <b>{plan.lastUnits} {lastName}</b> فقط، وهو أقل من بقية الأوراد ({plan.amount} {plan.amount === 1 ? u1 : uN}).</p>
      <p className="text-sm text-muted">يمكن توزيعه على الأوراد السابقة بزيادة {u1} واحدة على آخر {plan.lastUnits} {lastName === u1 ? 'ورد' : 'أوراد'}، فتصبح الأوراد {plan.wirds.length - 1} بدل {plan.wirds.length}.</p>
      <Button onClick={() => setDistribute(true)}>وزّع الباقي على الأوراد السابقة</Button></div>}
    {type === 'amount' && plan && distribute && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-3 text-sm">
      <span>وُزّع الباقي: آخر الأوراد صارت {plan.amount + 1} {uN} أو أكثر قليلًا.</span><Button variant="ghost" onClick={() => setDistribute(false)}>إلغاء التوزيع</Button></div>}
    <Card className="grid gap-3 sm:grid-cols-2">
      <Field label="اسم الختمة"><input value={name} placeholder={template && type === 'template' ? template.name : ''} onChange={(e: any) => setName(e.target.value)} /></Field>
      <Field label="تاريخ البداية"><input type="date" value={startDate} onChange={(e: any) => setStart(e.target.value)} /></Field>
    </Card>
    {type === 'custom' && <div className="flex flex-wrap gap-2">
      <Button disabled={lastEnd >= ds.ayahs.length} onClick={() => setWirdEdit({ index: custom.length, range: { start: lastEnd + 1, end: lastEnd + 1 } })}><Icon name="plus" />إضافة ورد</Button>
      {custom.length > 0 && lastEnd < ds.ayahs.length && <Button variant="soft" onClick={() => setCustom([...custom, { start: lastEnd + 1, end: ds.ayahs.length }])}>ضم الباقي في ورد أخير</Button>}
    </div>}
    {(type !== 'template' || template) && <>
      <ErrorList errors={errors} />
      {wirds.length > 0 && <Card><h2 className="mb-2 font-bold">{type === 'keep' ? 'الأوراد الحالية' : 'معاينة'}: {wirds.length} وردًا</h2>
        <ol className="max-h-80 space-y-3 overflow-auto">{wirds.map((w, i) => <li key={i} className="flex items-center justify-between gap-2 border-b border-line pb-2">
          {w.end >= w.start ? <WirdLine ds={ds} w={w} i={i} /> : <p>الورد {i + 1}: حدود غير صالحة</p>}
          {type === 'custom' && <span className="flex">
            <Button variant="ghost" aria-label={`تعديل الورد ${i + 1}`} onClick={() => setWirdEdit({ index: i, range: w })}><Icon name="edit" /></Button>
            <Button variant="ghost" aria-label={`حذف الورد ${i + 1}`} onClick={() => setCustom(custom.filter((_, j) => j !== i))}><Icon name="trash" /></Button>
          </span>}
        </li>)}</ol></Card>}
    </>}
    {!title && wirds.length > 0 && !errors.length && <p className="text-sm text-danger">اكتب اسمًا للختمة.</p>}
    {confirming && valid && <div role="alert" className="rounded-xl bg-soft p-3">{editing ? `سيُحفظ التعديل على «${title}».` : `«${title}» · ${wirds.length} وردًا تبدأ في ${startDate}، ويُضاف وردها إلى الصفحة الرئيسية.`}</div>}
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="soft" onClick={() => (confirming ? setConfirming(false) : onClose())}>{confirming ? 'رجوع' : 'إلغاء'}</Button>
      {confirming ? <Button disabled={busy} onClick={save}>{editing ? 'تأكيد الحفظ' : 'تأكيد الإنشاء'}</Button> : <Button disabled={!valid} onClick={() => setConfirming(true)}>{editing ? 'مراجعة وحفظ' : 'مراجعة وإنشاء'}</Button>}
    </div>
    {wirdEdit && <WirdEditor ds={ds} initial={wirdEdit.range} onClose={() => setWirdEdit(null)} onSave={w => {
      setCustom(wirdEdit.index < custom.length ? custom.map((x, i) => (i === wirdEdit.index ? w : x)) : [...custom, w]); setWirdEdit(null);
    }} />}
  </Modal>;
}
