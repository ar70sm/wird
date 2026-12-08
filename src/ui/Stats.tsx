import { useState } from 'react';
import { useStore } from '../state/store';
import { addDays, formatGregorian } from '../habits/dates';
import { byOrder, isDue, isShown, isShownFlexible, isTask, statusOf, streaks, weightOf, type Ctx } from '../habits/engine';
import type { Habit } from '../habits/types';
import { khatmahRatio } from '../progress/engine';
import { Bar, Button, Card, Empty, pct, Title } from './kit';
import { useToday } from './Dashboard';
import { useCtx } from './useCtx';

export function Stats() {
  const s = useStore(), today = useToday(), ctx = useCtx();
  const [span, setSpan] = useState(7);
  const top = s.habits.filter(h => !h.parentId && !isTask(h)).sort(byOrder);
  const counts = (id: string, date: string) => { const h = ctx.byId.get(id)!; return isShown(h, date, ctx) || (isShownFlexible(h, date) && statusOf(h, date, ctx).done); };
  const done = (id: string, date: string) => statusOf(ctx.byId.get(id)!, date, ctx).done;
  const dates = Array.from({ length: span }, (_, i) => addDays(today, i - span + 1));
  const days = dates.map(date => { const due = top.filter(h => counts(h.id, date)), w = due.reduce((n, h) => n + weightOf(h), 0); return { date, due: due.length, done: due.filter(h => done(h.id, date)).length, ratio: w ? due.reduce((n, h) => n + weightOf(h) * statusOf(h, date, ctx).ratio, 0) / w : 0 }; });
  const due = days.reduce((n, d) => n + d.due, 0), ok = days.reduce((n, d) => n + d.done, 0);
  return <>
    <Title action={<div className="flex gap-1">{[7, 30, 90].map(n => <Button key={n} variant={span === n ? 'primary' : 'soft'} aria-pressed={span === n} onClick={() => setSpan(n)}>{n} يومًا</Button>)}</div>}>الإحصائيات</Title>
    {!s.habits.length && !s.khatmahs.length ? <Empty title="لا بيانات بعد"><p className="text-muted">تظهر الإحصائيات من سجلك الفعلي بعد إضافة عادة.</p></Empty> : <>
      <Card className="space-y-3">
        <p>أنجزت <b>{ok}</b> من <b>{due}</b> نشاطًا مستحقًا{due > 0 && ` (نسبة الإنجاز المرجّحة بالمعامل: ${pct(days.filter(d => d.due).reduce((n, d) => n + d.ratio, 0) / days.filter(d => d.due).length)})`}</p>
        <div className="flex h-32 items-end gap-px" role="img" aria-label={`نسبة الإنجاز اليومية خلال ${span} يومًا`}>
          {days.map(d => <div key={d.date} title={`${formatGregorian(d.date)}: ${d.done}/${d.due}`} className="flex h-full flex-1 items-end rounded-t bg-soft">
            <div className="w-full rounded-t bg-brand" style={{ height: d.due ? `${d.ratio * 100}%` : 0 }} /></div>)}
        </div>
        <div className="flex justify-between text-xs text-muted"><span>{dates[0]}</span><span>اليوم</span></div>
      </Card>
      {top.length > 0 && <Card><h2 className="mb-1 font-bold">حسب العادة</h2>
        <p className="mb-3 text-xs text-muted">المربعات: <Sq l="full" /> كامل <Sq l="min" /> حد أدنى <Sq l="partial" /> جزئي <Sq l="none" /> لم يُنجز <Sq l="off" /> غير مستحق</p>
        <ul className="space-y-4">{top.map(h => <li key={h.id}><HabitStats h={h} dates={dates} ctx={ctx} today={today} depth={0} /></li>)}</ul></Card>}
      {s.dataset && s.khatmahs.length > 0 && <Card><h2 className="mb-3 font-bold">الختمات ({s.khatmahs.filter(k => k.completedAt).length} مكتملة)</h2><ul className="space-y-3">{s.khatmahs.map(k => <li key={k.id} className="space-y-1">
        <div className="flex justify-between"><a className="font-bold underline" href={`#/quran/khatmah/${k.id}`}>{k.name}</a><span>{pct(khatmahRatio(s.dataset!, k.position))}</span></div>
        <Bar value={khatmahRatio(s.dataset!, k.position)} label={k.name} /></li>)}</ul></Card>}
    </>}
  </>;
}

const SQ: Record<string, string> = { full: 'var(--brand)', min: 'color-mix(in srgb, var(--brand) 55%, var(--card))', partial: 'var(--partial)', none: 'var(--line)', off: 'transparent' };
function Sq({ l, title }: { l: string; title?: string }) {
  return <span title={title} className="inline-block size-3.5 rounded-[3px] align-middle" style={{ background: SQ[l], border: l === 'off' ? '1px dashed var(--line)' : undefined }} />;
}
/** إحصائيات مهمة: نسبتها، سلسلتها الحالية وأفضل سلسلة، وجدول مربعات لأيام الفترة؛ وعند فتحها إحصائيات مهامها الداخلية */
function HabitStats({ h, dates, ctx, today, depth }: { h: Habit; dates: string[]; ctx: Ctx; today: string; depth: number }) {
  const kids = (ctx.children.get(h.id) ?? []).slice().sort(byOrder);
  const dueOn = (d: string) => isDue(h, d, ctx.byId) && (h.type !== 'group' || (ctx.children.get(h.id) ?? []).some(c => isDue(c, d, ctx.byId)));
  const shown = (d: string) => (depth === 0 ? isShown(h, d, ctx) || (isShownFlexible(h, d) && statusOf(h, d, ctx).done) : dueOn(d));
  const mine = dates.filter(shown), done = (d: string) => statusOf(h, d, ctx).done;
  const n = mine.filter(done).length, sumRatio = mine.reduce((x, d) => x + statusOf(h, d, ctx).ratio, 0);
  const { current, best } = streaks(h.startDate, d => shown(d), done, today);
  const grid = <div className="flex flex-wrap gap-[3px]" role="img" aria-label={`جدول إنجاز ${h.name}`}>{dates.map(d => {
    const on = shown(d), st = on ? statusOf(h, d, ctx) : null;
    return <Sq key={d} l={!on ? 'off' : st!.done || st!.level === 'full' ? (st!.level === 'min' ? 'min' : 'full') : st!.level === 'partial' ? 'partial' : 'none'} title={`${d}${on ? ` · ${Math.round(st!.ratio * 100)}%` : ''}`} />;
  })}</div>;
  const head = <div className="space-y-1"><div className="flex justify-between gap-2"><b>{h.name}{weightOf(h) !== 1 ? <span className="text-xs font-normal text-muted"> · معامل {weightOf(h)}</span> : null}</b><span>{mine.length ? pct(sumRatio / mine.length) : '—'}</span></div>
    <Bar value={mine.length ? sumRatio / mine.length : 0} label={h.name} />
    <p className="text-sm text-muted">{n} من {mine.length} أيام مكتملة · السلسلة الحالية: <b>{current}</b> · أفضل سلسلة: <b>{best}</b></p>{grid}</div>;
  return kids.length ? <details className={depth ? 'ps-3' : ''}><summary className="list-none">{head}<span className="text-xs text-brand underline">المهام الداخلية ({kids.length})</span></summary>
    <ul className="mt-3 space-y-4 border-s-2 border-line ps-3">{kids.map(c => <li key={c.id}><HabitStats h={c} dates={dates} ctx={ctx} today={today} depth={depth + 1} /></li>)}</ul></details> : <div className={depth ? 'ps-3' : ''}>{head}</div>;
}
