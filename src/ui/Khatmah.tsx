import { useState } from 'react';
import type { Dataset } from '../quran/types';
import { completeWird, deleteKhatmah, linkKhatmah, restartKhatmah, setPosition, useStore } from '../state/store';
import { STATUS_LABEL, currentIndex, khatmahRatio, lateDays, skippedTotal, wirdRatio, wirdStatus } from '../progress/engine';
import { label } from '../quran/query';
import { Bar, Button, Card, ConfirmButton, Empty, Icon, LinkButton, Modal, pct, Title } from './kit';
import { AyahPicker } from './pickers';
import { WirdLine, KhatmahEditor } from './KhatmahEditor';
import { TEMPLATES } from '../khatmah/templates';
import { go } from './router';
import { todayKey } from '../habits/dates';

const hadith = TEMPLATES.find(t => t.id === 'sahaba')?.hadith;
const KIND = { complete: 'إتمام ورد', stop: 'تحديد موضع التوقف', rewind: 'رجوع إلى موضع سابق' };
export function KhatmahPage({ ds, id }: { ds: Dataset; id: string }) {
  const s = useStore();
  const [pick, setPick] = useState(0);
  const [limit, setLimit] = useState(20);
  const [editing, setEditing] = useState(false);
  const k = s.khatmahs.find(x => x.id === id);
  if (!k) return <Empty title="الختمة غير موجودة"><LinkButton href="#/quran">العودة</LinkButton></Empty>;
  const cur = currentIndex(k.wirds, k.position), r = khatmahRatio(ds, k.position);
  const logs = s.logs.filter(l => l.khatmahId === id).sort((a, b) => b.at.localeCompare(a.at));
  const late = lateDays(k, todayKey()), skipped = skippedTotal(k);
  const at = (g: number) => (g ? label(ds, g) : 'البداية');
  return <>
    <Title action={<LinkButton variant="soft" href="#/quran">القرآن</LinkButton>}>{k.name}</Title>
    <Card className="space-y-2">
      <p className="text-3xl font-bold">{pct(r)}</p><Bar value={r} label="تقدم الختمة" />
      <p>موضع القراءة: <b>{at(k.position)}</b></p>
      {k.farthest > k.position && <p className="text-sm text-muted">أبعد موضع بلغته: {at(k.farthest)}</p>}
      <p className="text-sm text-muted">بدأت في {k.startDate}{skipped > 0 && <> · مجموع الأيام المتجاوزة: <b>{skipped}</b></>}</p>
      {late > 0 && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[var(--partial)] p-3">
        <span>متأخر في القراءة <b>{late}</b> {late === 1 ? 'يومًا' : 'أيام'}</span>
        <ConfirmButton label="ابدأ من جديد" title="البدء من جديد" confirmLabel="ابدأ من جديد"
          message={`يُعدّ الورد الذي كان عليك قراءته هو ورد اليوم، وتُسجَّل في بيانات الختمة ${late} ${late === 1 ? 'يوم متجاوز' : 'أيام متجاوزة'}. لا يتغير موضع قراءتك.`} onConfirm={() => restartKhatmah(k.id, todayKey())} />
      </div>}
      <div className="flex flex-wrap gap-2">
        {cur >= 0 && <><LinkButton href={`#/quran/read?k=${k.id}`}>اقرأ الورد الحالي</LinkButton><Button variant="soft" onClick={() => completeWird(k.id)}>إتمام الورد {cur + 1}</Button></>}
        <Button variant="soft" onClick={() => setPick(k.position || 1)}>تحديد موضع التوقف</Button>
        {k.position > 0 && <ConfirmButton variant="ghost" label="إعادة للبداية" title="إعادة موضع القراءة" message="يعود الموضع إلى البداية، ويبقى سجل القراءة." confirmLabel="إعادة" onConfirm={() => setPosition(k.id, 0)} />}
        <Button variant="soft" onClick={() => setEditing(true)}><Icon name="edit" />تعديل الختمة</Button>
        {!s.habits.some(h => h.khatmahId === k.id) && <Button variant="soft" onClick={() => linkKhatmah(k)}>إظهار في الرئيسية</Button>}
      </div>
    </Card>
    {k.templateId === 'sahaba' && hadith && <details className="rounded-xl border border-line bg-card p-3"><summary className="font-bold">حديث تحزيب الصحابة ({hadith.ref})</summary><p className="mt-2 whitespace-pre-wrap leading-loose">{hadith.text}</p></details>}
    <h2 className="text-lg font-bold">الأوراد</h2>
    <ol className="space-y-2">{k.wirds.map((w, i) => {
      const st = wirdStatus(k, i);
      return <li key={i}><Card className={`space-y-2 ${st === 'reading' ? '!border-brand !border-2' : ''}`}>
        <div className="flex items-start justify-between gap-2"><WirdLine ds={ds} w={w} i={i} /><span className={`flex-none rounded-full px-2 text-sm ${st === 'completed' ? 'bg-brand text-on-brand' : 'bg-soft'}`}>{STATUS_LABEL[st]}</span></div>
        {st === 'reading' && <><Bar value={wirdRatio(ds, w, k.position)} label={`الورد ${i + 1}`} /><p className="text-sm">{pct(wirdRatio(ds, w, k.position))} من الورد</p></>}
        <LinkButton variant="ghost" href={`#/quran/read?k=${k.id}&w=${i}`}>فتح في المصحف</LinkButton>
      </Card></li>;
    })}</ol>
    {(k.skips?.length ?? 0) > 0 && <><h2 className="text-lg font-bold">الأيام المتجاوزة</h2>
      <Card><ul className="space-y-1">{[...k.skips!].reverse().map((x, i) => <li key={i}>يوم {x.date}: تم تجاوز {x.days} {x.days === 1 ? 'يوم' : 'أيام'}</li>)}</ul>
        <p className="mt-2 border-t border-line pt-2 font-bold">الإجمالي: {skipped} {skipped === 1 ? 'يوم' : 'أيام'}</p></Card></>}
    <h2 className="text-lg font-bold">سجل القراءة</h2>
    <Card>{logs.length ? <ul className="space-y-2">{logs.slice(0, limit).map(l => <li key={l.id} className="border-b border-line pb-2">
      <p><b>{KIND[l.kind]}</b>: {at(l.prev)} ← {at(l.next)}</p>
      <p className="text-sm text-muted">{new Date(l.at).toLocaleString('ar-EG')} · الأوراد المتأثرة: {l.wirds.length > 6 ? `${l.wirds[0]! + 1}–${l.wirds[l.wirds.length - 1]! + 1}` : l.wirds.map(i => i + 1).join('، ')}</p>
    </li>)}</ul> : <p className="text-muted">لا سجل بعد.</p>}
      {logs.length > limit && <Button variant="soft" onClick={() => setLimit(limit + 50)}>عرض المزيد</Button>}
    </Card>
    <ConfirmButton label="حذف الختمة" title="حذف الختمة" confirmLabel="حذف نهائي" message="تُحذف الختمة وسجل قراءتها وعادتها في الرئيسية. لا تتأثر بيانات المصحف." onConfirm={async () => { await deleteKhatmah(k); go('/quran'); }} />
    {editing && <KhatmahEditor ds={ds} khatmah={k} onClose={() => setEditing(false)} />}
    {pick > 0 && <Modal title="آخر آية قرأتها" onClose={() => setPick(0)}>
      <AyahPicker ds={ds} label="موضع التوقف" value={pick} onChange={setPick} />
      {pick < k.position && <p className="text-sm text-muted">هذا موضع سابق: يعاد حساب التقدم ويبقى السجل.</p>}
      <div className="flex justify-end gap-2"><Button variant="soft" onClick={() => setPick(0)}>إلغاء</Button><Button onClick={async () => { await setPosition(k.id, pick); setPick(0); }}>حفظ الموضع</Button></div>
    </Modal>}
  </>;
}
