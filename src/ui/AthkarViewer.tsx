import { useEffect, useRef, useState } from 'react';
import { getState, saveSettings, useStore } from '../state/store';
import { findCollection, itemKey, sourcesOf } from '../athkar/sources';
import { totalOf, type Dhikr } from '../athkar/data';
import type { Settings } from '../storage/repo';
import type { Habit } from '../habits/types';
import { Bar, Button, Card, Icon, Modal, Seg, Tip } from './kit';

type Multi = Settings['athkar']['multi'];
export interface ViewPart { text: string; count: number }
export interface ViewItem { key: string; text: string; counter: number; cat?: string; reference?: string; parts?: ViewPart[] }

/** يحوّل الأذكار إلى عناصر عرض حسب نمط الذكر متعدد الأجزاء:
 *  nested = النص الأصلي مع عدّاد فرعي لكل جزء، text = النص الأصلي بعدّاده الأصلي، split = كل جزء مستقل وبيانات الذكر مع أولها. */
export function toItems(source: string, list: Dhikr[], cat?: string, multi: Multi = 'nested'): ViewItem[] {
  return list.flatMap((d): ViewItem[] => {
    const key = itemKey(source, d.id);
    if (!d.parts || multi === 'text') return [{ key, text: d.text, counter: d.counter, cat, reference: d.reference }];
    if (multi === 'nested') return [{ key, text: d.text, counter: totalOf(d), cat, reference: d.reference, parts: d.parts.map(p => ({ text: p.label ?? p.text, count: p.count })) }];
    return d.parts.map((p, i) => ({ key: `${key}#${i}`, text: p.label ?? p.text, counter: p.count, cat: i ? undefined : cat, reference: i ? undefined : d.reference }));
  });
}
const partKey = (k: string, j: number) => `${k}@${j}`;

export function AthkarOptions() {
  const cfg = useStore().settings.athkar;
  const set = (patch: Partial<typeof cfg>) => saveSettings({ athkar: { ...getState().settings.athkar, ...patch } });
  return <div className="space-y-3">
    <Seg label="طريقة العرض" value={cfg.view} onChange={v => set({ view: v })} options={[['single', 'ذكر واحد'], ['list', 'قائمة']]} />
    <Seg label="طريقة العدّ" value={cfg.tap} onChange={v => set({ tap: v })} options={[['page', 'بالضغط على الذكر'], ['button', 'بزر']]} />
    <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.autoAdvance} onChange={(e: any) => set({ autoAdvance: e.target.checked })} />الانتقال التلقائي بعد اكتمال الذكر (في عرض ذكر واحد)</label>
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-1.5">الذكر متعدد الأجزاء<Tip>الذكر الذي يضم أكثر من ذكر مثل «سبحان الله 33، الحمد لله 33…». تتبع عدّادات الأجزاء طريقة العدّ المختارة: باللمس إن اخترت اللمس، وبزر إن اخترت الزر.</Tip></span>
      <Seg label="الذكر متعدد الأجزاء" value={cfg.multi} onChange={v => set({ multi: v })} options={[['nested', 'عدّاد لكل جزء'], ['text', 'النص فقط'], ['split', 'كل جزء مستقل']]} /></div>
    <div className="flex items-center justify-between gap-2"><label className="flex items-center gap-2"><input type="checkbox" checked={cfg.showMeta} onChange={(e: any) => set({ showMeta: e.target.checked })} />إظهار المصدر والفضل تحت كل ذكر</label>
      <Tip end>عند إخفائه يظهر زر لإظهاره للذكر الحالي فقط، ويختفي بالضغط على العدّاد أو بالانتقال لذكر آخر.</Tip></div>
  </div>;
}

/** عارض الأذكار: عدّاد لكل ذكر (وعدّاد فرعي لكل جزء)، عرض قائمة أو ذكر واحد، انتقال تلقائي، عدّ بزر أو بالضغط على الذكر */
export function AthkarViewer({ items, onDone, doneLabel = 'تم' }: { items: ViewItem[]; onDone?: () => void; doneLabel?: string }) {
  const s = useStore();
  const cfg = s.settings.athkar;
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [idx, setIdx] = useState(0);
  const [scale, setScale] = useState(1);
  const [early, setEarly] = useState(false);
  const [metaOpen, setMetaOpen] = useState('');
  const timer = useRef<number>();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setMetaOpen(''); }, [idx]);
  const got = (i: ViewItem, j?: number) => counts[j === undefined ? i.key : partKey(i.key, j)] ?? 0;
  const progress = (i: ViewItem) => i.parts ? i.parts.reduce((n, p, j) => n + Math.min(got(i, j), p.count), 0) : Math.min(got(i), i.counter);
  const finished = (i: ViewItem) => progress(i) >= i.counter;
  const doneItems = items.filter(finished).length;
  const all = items.length > 0 && doneItems === items.length;
  const bump = (i: ViewItem, pos: number, part?: number) => {
    if (finished(i)) return;
    const j = i.parts ? (part ?? i.parts.findIndex((p, k) => got(i, k) < p.count)) : undefined;
    if (j !== undefined && (j < 0 || got(i, j) >= i.parts![j]!.count)) return;
    navigator.vibrate?.(8);
    const k = j === undefined ? i.key : partKey(i.key, j);
    setCounts({ ...counts, [k]: (counts[k] ?? 0) + 1 });
    setMetaOpen('');
    if (progress(i) + 1 >= i.counter && cfg.view === 'single' && cfg.autoAdvance && pos < items.length - 1) {
      clearTimeout(timer.current); timer.current = window.setTimeout(() => setIdx(x => Math.min(items.length - 1, x + 1)), 350);
    }
  };
  const card = (i: ViewItem, pos: number, big: boolean) => {
    const c = progress(i), fin = finished(i), shown = cfg.showMeta || metaOpen === i.key;
    return (
      <Card key={i.key} className={`space-y-3 ${fin ? 'opacity-70' : ''}`}>
        <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${fin ? 'bg-brand text-on-brand' : 'bg-soft'}`}>{fin ? '✓ ' : ''}{c} / {i.counter}</span>
        <div role={cfg.tap === 'page' ? 'button' : undefined} tabIndex={cfg.tap === 'page' ? 0 : undefined} aria-label={cfg.tap === 'page' ? 'اضغط للعدّ' : undefined}
          onClick={() => cfg.tap === 'page' && bump(i, pos)} onKeyDown={(e: any) => cfg.tap === 'page' && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), bump(i, pos))}
          className={`whitespace-pre-wrap leading-loose ${cfg.tap === 'page' ? 'cursor-pointer select-none' : ''} ${big ? 'min-h-40 py-4' : ''}`} style={{ fontSize: `${(big ? 1.35 : 1.1) * scale}rem` }}>{i.text}</div>
        {i.parts && <ul className="space-y-2" aria-label="عدّادات أجزاء الذكر">{i.parts.map((p, j) => {
          const pc = Math.min(got(i, j), p.count), pf = pc >= p.count;
          const tapMode = cfg.tap === 'page';
          return <li key={j} role={tapMode && !pf ? 'button' : undefined} tabIndex={tapMode && !pf ? 0 : undefined} aria-label={tapMode && !pf ? `اضغط للعدّ: ${p.text}` : undefined}
            onClick={() => tapMode && bump(i, pos, j)} onKeyDown={(e: any) => tapMode && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), bump(i, pos, j))}
            className={`flex items-center gap-2 rounded-xl bg-soft p-2 ${pf ? 'opacity-60' : ''} ${tapMode && !pf ? 'cursor-pointer select-none' : ''}`}>
            <span className="min-w-0 flex-1 text-sm leading-7">{p.text}</span>
            <span className="flex-none text-sm font-bold">{pf ? '✓ ' : ''}{pc} / {p.count}</span>
            {!tapMode && <Button variant="soft" aria-label={`عدّ: ${p.text}`} disabled={pf} onClick={() => bump(i, pos, j)}>{pf ? 'اكتمل' : 'سبّح'}</Button>}</li>;
        })}</ul>}
        {i.reference && (shown ? <p className="whitespace-pre-wrap rounded-xl border border-line p-2 text-sm leading-7 text-muted">{i.reference}</p>
          : <Button variant="ghost" onClick={() => setMetaOpen(i.key)}>إظهار المصدر والفضل</Button>)}
        {i.cat && <p className="text-xs text-muted">{i.cat}</p>}
        {cfg.tap === 'button' && <Button className="w-full !min-h-14 text-lg" disabled={fin} onClick={() => bump(i, pos)}>{fin ? 'اكتمل' : `سبّح (${i.counter - c} متبقٍ)`}</Button>}
      </Card>
    );
  };
  const cur = items[Math.min(idx, items.length - 1)];
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm"><span>{doneItems} من {items.length} اكتملت</span>
          <span className="flex gap-1">
            <Button variant="soft" aria-label="تصغير الخط" onClick={() => setScale(Math.max(0.8, scale - 0.1))}>أ−</Button>
            <Button variant="soft" aria-label="تكبير الخط" onClick={() => setScale(Math.min(1.8, scale + 0.1))}>أ+</Button>
            <Button variant="soft" aria-label="إعادة العدّ" onClick={() => { setCounts({}); setIdx(0); }}><Icon name="reset" /></Button></span></div>
        <Bar value={items.length ? doneItems / items.length : 0} label="تقدم الأذكار" />
      </div>
      <details className="rounded-xl border border-line p-2"><summary className="font-medium">إعدادات العرض</summary><div className="mt-2"><AthkarOptions /></div></details>
      {!items.length && <p className="text-muted">لا توجد أذكار هنا.</p>}
      {cfg.view === 'list' ? items.map((i, p) => card(i, p, false)) : cur && <>
        {card(cur, Math.min(idx, items.length - 1), true)}
        <div className="flex items-center justify-between gap-2">
          <Button variant="soft" disabled={idx <= 0} onClick={() => setIdx(idx - 1)}><Icon name="prev" />السابق</Button>
          <span className="text-sm text-muted">{Math.min(idx, items.length - 1) + 1} / {items.length}</span>
          <Button variant="soft" disabled={idx >= items.length - 1} onClick={() => setIdx(idx + 1)}>التالي<Icon name="next" /></Button>
        </div></>}
      {onDone && <div className="space-y-1">
        {early && !all && <p className="text-sm text-danger" role="alert">لم تكتمل بعض الأذكار. اضغط «{doneLabel}» مرة أخرى للتأكيد.</p>}
        <Button className="w-full" variant={all ? 'primary' : 'soft'} onClick={() => { if (all || early) onDone(); else setEarly(true); }}><Icon name="check" />{doneLabel}</Button></div>}
    </div>
  );
}

/** نافذة أذكار مهمة: تُتمّ المهمة بزر «تم» عند الانتهاء */
export function AthkarModal({ habit, onClose, onDone }: { habit: Habit; onClose: () => void; onDone: () => void }) {
  const s = useStore();
  const src = sourcesOf(s.athkar, s.packs).find(x => x.id === habit.athkar?.source);
  const found = findCollection(src?.collection, habit.athkar?.collection ?? '');
  return <Modal wide title={habit.name} onClose={onClose}>
    {found ? <AthkarViewer items={toItems(src!.id, found.list, undefined, s.settings.athkar.multi)} onDone={onDone} />
      : <p className="text-danger" role="alert">مجموعة الأذكار «{habit.athkar?.collection}» غير متوفرة (حمّل ملف الأذكار أو الحزمة من الإعدادات).</p>}
    <div className="flex justify-end"><Button variant="soft" onClick={onClose}>إغلاق</Button></div>
  </Modal>;
}
