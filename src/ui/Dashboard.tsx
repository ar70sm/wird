import { useEffect, useState } from 'react';
import { logHabit, useStore, completeWird, setPosition, restartKhatmah } from '../state/store';
import { lateDays, currentIndex } from '../progress/engine';
import { AyahPicker } from './pickers';
import { dueChildren, isShown, isShownFlexible, isTask, statusOf, taskDate, taskState, weightOf, byOrder, type Ctx, type Status } from '../habits/engine';
import { addDays, diffDays, formatGregorian, formatHijri, relativeLabel, toKey, todayKey } from '../habits/dates';
import type { Category, Habit } from '../habits/types';
import { label } from '../quran/query';
import { Bar, Button, Card, CatIcon, Empty, Icon, LinkButton, Modal, pct, Title } from './kit';
import { useCtx } from './useCtx';
import { AthkarModal } from './AthkarViewer';
import { useInstall } from './install';
import { LinkChips } from './Links';
import { TimesCard } from './Times';

/** يتحدّث تلقائيًا عند تغيّر اليوم والتطبيق مفتوح */
export function useToday() {
  const [t, setT] = useState(todayKey);
  useEffect(() => { const i = setInterval(() => setT(todayKey()), 30_000); return () => clearInterval(i); }, []);
  return t;
}
const WEEKDAY = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function Ring({ st, onClick, name }: { st: Status; onClick?: () => void; name: string }) {
  const partial = st.level === 'partial';
  const cls = st.level === 'full' ? 'border-brand bg-brand text-on-brand' : st.level === 'min' ? 'border-brand bg-soft text-brand' : 'border-brand text-transparent';
  return (
    <button type="button" role="checkbox" aria-checked={st.done} aria-label={name} onClick={onClick} disabled={!onClick}
      className={`grid size-10 flex-none place-items-center rounded-full border-2 ${partial ? 'border-transparent' : cls}`}
      style={partial ? { background: `conic-gradient(var(--partial) ${Math.max(0.06, st.ratio) * 360}deg, var(--soft) 0)` } : undefined}>
      {partial ? <span className="size-7 rounded-full bg-card" /> : <Icon name="check" />}
    </button>
  );
}
const levelText = (st: Status) => st.level === 'min' ? 'بلغ الحد الأدنى' : st.level === 'partial' && st.min ? 'لم يبلغ الحد الأدنى' : '';

function Leaf({ h, date, ctx }: { h: Habit; date: string; ctx: Ctx }) {
  const [open, setOpen] = useState(false);
  const st = statusOf(h, date, ctx);
  const set = (v: number) => logHabit(h, date, { kind: 'set', value: v });
  const numeric = h.type === 'count' || h.type === 'quantity';
  const step = h.type === 'quantity' ? Math.max(1, Math.round(h.target / 10)) : 1;
  const entry = ctx.entry(h.id, date);
  const s = useStore();
  const kl = h.kLink ? s.khatmahs.find(x => x.id === h.kLink!.id) : undefined;
  const [kModal, setKModal] = useState<'late' | 'ask' | null>(null);
  const [pick, setPick] = useState(0);
  const lateN = kl ? lateDays(kl, todayKey()) : 0;
  const kIdx = kl ? currentIndex(kl.wirds, kl.position) : -1, kW = kl && s.dataset && kIdx >= 0 ? kl.wirds[kIdx] : undefined;
  const stopped = kl ? ([...s.logs].filter(l => l.khatmahId === kl.id).sort((a, b) => b.at.localeCompare(a.at))[0]?.date ?? kl.startDate) : '';
  const onRing = async () => {
    if (kl && !st.done && lateN > 0) return setKModal('late');
    await logHabit(h, date, { kind: 'toggle' });
    if (kl && h.kLink!.ask && !st.done) { setPick(kl.position || 1); setKModal('ask'); }
  };
  const sub = h.type === 'checklist' ? `${st.value} من ${st.target} عناصر${st.min ? ` · الحد الأدنى ${st.min}` : ''}`
    : numeric ? `${st.value} من ${st.target} ${h.unit}${st.min ? ` · الحد الأدنى ${st.min}` : ''}` : h.type === 'athkar' ? `الأذكار · ${h.athkar?.collection ?? ''}` : '';
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Ring st={st} name={`إتمام ${h.name}`} onClick={onRing} />
        <button type="button" className="min-w-0 flex-1 text-start" onClick={() => setOpen(true)}>
          <h3 className={`font-bold ${st.done ? 'text-muted' : ''} ${st.level === 'full' ? 'line-through' : ''}`}>{h.name}</h3>
          {sub && <p className="text-sm text-muted">{sub}</p>}
          {levelText(st) && <p className="text-xs font-bold" style={{ color: st.level === 'min' ? 'var(--brand)' : 'var(--partial)' }}>{levelText(st)}</p>}
        </button>
        {h.type === 'athkar' && <Button variant="soft" onClick={() => setOpen(true)}><Icon name="beads" />افتح</Button>}
        {numeric && <div className="flex items-center gap-1">
          <Button variant="soft" disabled={st.value <= 0} onClick={() => set(st.value - step)} aria-label="إنقاص">−</Button>
          <Button variant="soft" onClick={() => set(st.value + step)} aria-label={`زيادة ${step}`}><span dir="ltr">+{step}</span></Button>
        </div>}
      </div>
      <LinkChips links={h.links} />
      {kl && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-2 text-sm">
        <span>{kW && s.dataset ? <>ورد اليوم: {label(s.dataset, kW.start)} ← {label(s.dataset, kW.end)}</> : 'اكتملت الختمة'}{lateN > 0 && <b className="ms-2 text-[var(--partial)]">متأخر {lateN} {lateN === 1 ? 'يومًا' : 'أيام'}</b>}</span>
        <LinkButton variant="soft" href={`#/quran/khatmah/${kl.id}`}>الذهاب للختمة</LinkButton></div>}
      {kModal === 'late' && kl && <Modal title="أوراد متأخرة" onClose={() => setKModal(null)}>
        <p>لا يمكن إتمام «{h.name}» وفي ختمة «{kl.name}» {lateN} {lateN === 1 ? 'يوم' : 'أيام'} من الأوراد المتأخرة. اقرأها أو ابدأ من جديد، أو ارجع إلى اليوم الذي توقفت عنده.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="soft" onClick={() => { setKModal(null); window.dispatchEvent(new CustomEvent('wird-goto-date', { detail: stopped })); }}>الرجوع إلى يوم التوقف ({stopped})</Button>
          <LinkButton href={`#/quran/khatmah/${kl.id}`}>الذهاب للختمة</LinkButton>
        </div></Modal>}
      {kModal === 'ask' && kl && s.dataset && <Modal title="موضع القراءة" onClose={() => setKModal(null)}>
        <p>هل تريد تغيير موضع القراءة في «{kl.name}»؟</p>
        {kW && <Button onClick={async () => { await completeWird(kl.id); setKModal(null); }}>إتمام الورد الحالي ({label(s.dataset, kW.end)})</Button>}
        <AyahPicker ds={s.dataset} label="آخر آية قرأتها" value={pick} onChange={setPick} />
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setKModal(null)}>بدون تغيير</Button><Button variant="soft" onClick={async () => { await setPosition(kl.id, pick); setKModal(null); }}>حفظ الموضع</Button></div></Modal>}
      {(numeric || h.type === 'checklist') && <Bar value={st.ratio} label={h.name} partial={st.level === 'partial' || st.level === 'min'} />}
      {h.type === 'checklist' && <ul className="grid gap-1 sm:grid-cols-2">{h.items.map(i => (
        <li key={i.id}><label className="flex items-center gap-2 py-1"><input type="checkbox" checked={!!entry?.checked.includes(i.id)} onChange={() => logHabit(h, date, { kind: 'item', itemId: i.id })} />{i.text}</label></li>
      ))}</ul>}
      {open && h.type === 'athkar' && <AthkarModal habit={h} onClose={() => setOpen(false)} onDone={() => { if (!st.done) void logHabit(h, date, { kind: 'toggle' }); setOpen(false); }} />}
      {open && h.type !== 'athkar' && <Modal title={h.name} onClose={() => setOpen(false)}>
        {h.description && <p className="whitespace-pre-wrap">{h.description}</p>}
        {numeric && <label className="block space-y-1"><span className="text-sm text-muted">المنجز ({h.unit || 'عدد'})</span>
          <input type="number" min="0" step="any" inputMode="decimal" defaultValue={st.value} onBlur={(e: any) => set(Number(e.target.value))} onKeyDown={(e: any) => e.key === 'Enter' && e.target.blur()} /></label>}
        <div className="flex gap-2"><LinkButton variant="soft" href={`#/habits?edit=${h.id}`}>تعديل العادة</LinkButton><Button onClick={() => setOpen(false)}>تم</Button></div>
      </Modal>}
    </div>
  );
}

function QuranRow({ h, date, today }: { h: Habit; date: string; today: string }) {
  const s = useStore();
  const k = s.khatmahs.find(x => x.id === h.khatmahId);
  const q = useCtx().quran(h, date);
  const idx = k ? k.wirds.findIndex(w => w.end > (k.position)) : -1;
  const w = k && s.dataset ? k.wirds[idx >= 0 ? idx : k.wirds.length - 1] : undefined;
  const done = !!q?.done;
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <span className={`mt-1 grid size-8 flex-none place-items-center rounded-full ${done ? 'bg-brand text-on-brand' : 'bg-soft'}`}><Icon name={done ? 'check' : 'book'} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">{h.name}</h3>
          {!s.dataset ? <p className="text-sm text-muted">بيانات المصحف غير متوفرة على هذا الجهاز.</p>
            : w && idx >= 0 ? <p className="text-sm text-muted">الورد {idx + 1}: {label(s.dataset, w.start)} ← {label(s.dataset, w.end)} · {pct(q?.ratio ?? 0)}</p>
              : <p className="text-sm text-muted">اكتملت الختمة، تقبّل الله.</p>}
        </div>
      </div>
      {k && lateDays(k, today) > 0 && date === today && <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><b className="text-[var(--partial)]">متأخر {lateDays(k, today)} {lateDays(k, today) === 1 ? 'يومًا' : 'أيام'}</b>
        <Button variant="soft" onClick={() => restartKhatmah(k.id, today)}>ابدأ من جديد</Button></div>}
      {q && <Bar value={q.ratio} label={h.name} />}
      <div className="flex flex-wrap gap-2">
        <LinkButton variant="soft" href={s.dataset ? `#/quran/read?k=${h.khatmahId}` : '#/quran'}>{s.dataset ? 'اقرأ' : 'تجهيز المصحف'}</LinkButton>
        {s.dataset && <LinkButton variant="ghost" href={`#/quran/khatmah/${h.khatmahId}`}>التفاصيل</LinkButton>}
        {s.dataset && date === today && k && idx >= 0 && !done && <Button onClick={() => completeWird(k.id)}>إتمام الورد</Button>}
      </div>
    </div>
  );
}

function GroupNode({ h, date, ctx, depth, today }: { h: Habit; date: string; ctx: Ctx; depth: number; today: string }) {
  const [open, setOpen] = useState(depth === 0);
  const st = statusOf(h, date, ctx);
  const kids = dueChildren(h, date, ctx);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Ring st={st} name={`إتمام ${h.name} بنسبة 100%`} onClick={() => logHabit(h, date, { kind: 'toggle' })} />
        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-start" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="min-w-0 flex-1"><span className="block font-bold">{h.name}</span><span className="block text-sm text-muted">{st.doneCount} من {st.total} · {Math.round(st.ratio * 100).toLocaleString('ar-EG')}٪{st.min ? ` · الحد الأدنى ${st.min.toLocaleString('ar-EG')}${h.minMode === 'percent' ? '٪' : ''}` : ''}</span>{ctx.entry(h.id, date)?.forced && <span className="block text-xs font-bold text-brand">أُنجزت يدويًا 100%</span>}{!ctx.entry(h.id, date)?.forced && levelText(st) && <span className="block text-xs font-bold" style={{ color: st.level === 'min' ? 'var(--brand)' : 'var(--partial)' }}>{levelText(st)}</span>}</span>
          <Icon name={open ? 'up' : 'down'} />
        </button>
      </div>
      <Bar value={st.ratio} label={h.name} partial={st.level !== 'full'} />
      <LinkChips links={h.links} />
      {open && <ul className="space-y-3 border-s-2 border-line ps-3">{kids.map(c => <li key={c.id}><Node h={c} date={date} ctx={ctx} depth={depth + 1} today={today} /></li>)}</ul>}
    </div>
  );
}
function Node({ h, date, ctx, depth, today }: { h: Habit; date: string; ctx: Ctx; depth: number; today: string }) {
  if (h.type === 'group') return <GroupNode h={h} date={date} ctx={ctx} depth={depth} today={today} />;
  if (h.type === 'quran') return <QuranRow h={h} date={date} today={today} />;
  return <Leaf h={h} date={date} ctx={ctx} />;
}

function InstallBanner() {
  const inst = useInstall();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('wird-install-dismissed') === '1'; } catch { return false; } });
  if (inst.installed || hidden || (!inst.canPrompt && !inst.ios)) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem('wird-install-dismissed', '1'); } catch { /* تجاهل */ } };
  return <Card className="flex flex-wrap items-center justify-between gap-2">
    <p className="min-w-0 flex-1">{inst.canPrompt ? 'ثبّت وِرد على جهازك ليعمل كتطبيق ودون إنترنت.' : 'لتثبيت وِرد على الآيفون: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».'}</p>
    <span className="flex gap-1">{inst.canPrompt && <Button onClick={inst.prompt}><Icon name="download" />تثبيت</Button>}<Button variant="ghost" onClick={dismiss}>لاحقًا</Button></span>
  </Card>;
}

export function Dashboard() {
  const s = useStore();
  const today = useToday();
  const ctx = useCtx();
  const [offset, setOffset] = useState(0);
  const date = addDays(today, offset);
  useEffect(() => { const f = (e: any) => { const n = diffDays(todayKey(), String(e.detail)); if (n <= 0) setOffset(n); }; window.addEventListener('wird-goto-date', f); return () => window.removeEventListener('wird-goto-date', f); }, []);
  const top = [...s.habits].filter(h => !h.parentId).sort(byOrder);
  const habitsTop = top.filter(h => !isTask(h) && h.type !== 'quran'), tasks = top.filter(isTask);
  const quranTop = s.settings.showKhatmahs ? top.filter(h => h.type === 'quran' && !isTask(h)) : [];
  const dueQ = quranTop.filter(h => isShown(h, date, ctx)), flexQ = quranTop.filter(h => !dueQ.includes(h) && isShownFlexible(h, date) && ctx.quran(h, date) !== null);
  const due = habitsTop.filter(h => isShown(h, date, ctx));
  const dayTasks = tasks.filter(h => taskDate(h) === date), overdue = date === today ? tasks.filter(h => taskState(h, today, ctx) === 'overdue') : [];
  const allDue = [...due, ...dayTasks, ...overdue, ...dueQ];
  const flexible = habitsTop.filter(h => !due.includes(h) && isShownFlexible(h, date) && (h.type !== 'group' || dueChildren(h, date, ctx).length > 0) && (h.type !== 'quran' || ctx.quran(h, date) !== null));
  const done = allDue.filter(h => statusOf(h, isTask(h) ? taskDate(h) : date, ctx).done).length;
  // نسبة إنجاز اليوم مرجّحة بمعامل كل مهمة أساسية
  const sumW = allDue.reduce((n, h) => n + weightOf(h), 0), dayRatio = sumW ? allDue.reduce((n, h) => n + weightOf(h) * statusOf(h, isTask(h) ? taskDate(h) : date, ctx).ratio, 0) / sumW : 0;
  const hijriMain = s.settings.calendar === 'hijri';
  const wd = WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const sections: { cat?: Category; list: Habit[] }[] = [];
  if (s.settings.groupByCategory && s.categories.length) {
    const order = [...s.categories].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const c of order) { const list = due.filter(h => h.categoryId === c.id); if (list.length) sections.push({ cat: c, list }); }
    const rest = due.filter(h => !h.categoryId || !order.some(c => c.id === h.categoryId));
    if (rest.length) sections.push({ list: rest });
  } else sections.push({ list: due });
  const card = (h: Habit) => <li key={`${h.id}${date}`}><Card color={s.categories.find(c => c.id === h.categoryId)?.color}><Node h={h} date={date} ctx={ctx} depth={0} today={today} /></Card></li>;
  return <>
    <Title action={<LinkButton href="#/quran"><Icon name="book" />القرآن الكريم</LinkButton>}>{offset === 0 ? 'ورد اليوم' : 'يوم سابق'}</Title>
    <InstallBanner />
    {offset === 0 && <TimesCard />}
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => setOffset(offset - 1)} aria-label="اليوم السابق"><Icon name="prev" /></Button>
        <div className="text-center">
          <p className="font-bold">{hijriMain ? `${wd}، ${formatHijri(date)}` : formatGregorian(date)}</p>
          <p className="text-sm text-muted">{hijriMain ? formatGregorian(date) : formatHijri(date)}</p>
          {offset !== 0 && <p className="mt-1 inline-block rounded-full bg-soft px-3 py-0.5 text-sm font-bold">{relativeLabel(date, today)}</p>}
        </div>
        <Button variant="ghost" disabled={offset >= 0} onClick={() => setOffset(offset + 1)} aria-label="اليوم التالي"><Icon name="next" /></Button>
      </div>
      {allDue.length > 0 && <>
        <p className="flex items-baseline justify-between"><span className="font-bold">{done} من {allDue.length}</span><span className="text-xl font-bold">{pct(dayRatio)}</span></p>
        <Bar value={dayRatio} label="إنجاز اليوم" partial={dayRatio < 1} />
      </>}
    </Card>
    {!s.habits.length ? <Empty title="أهلًا بك في وِرد">
      <p className="text-muted">أضف أول عادة أو ورد لتبدأ المتابعة، أو اختر من القوالب الجاهزة. بياناتك تبقى على هذا الجهاز وحده.</p>
      <div className="flex flex-wrap justify-center gap-2"><LinkButton href="#/habits?lib=1"><Icon name="grid" />القوالب الجاهزة</LinkButton><LinkButton variant="soft" href="#/habits?edit=new"><Icon name="plus" />عادة جديدة</LinkButton><LinkButton variant="soft" href="#/quran">ابدأ ختمة</LinkButton></div>
    </Empty> : <>
      {due.length ? sections.map((sec, i) => <div key={sec.cat?.id ?? `r${i}`} className="space-y-3">
        {(sections.length > 1 || sec.cat) && <h2 className="flex items-center gap-2 pt-1 font-bold" style={sec.cat?.color ? { color: sec.cat.color } : undefined}>{sec.cat ? <><CatIcon icon={sec.cat.icon} className="size-5" />{sec.cat.name}</> : 'بلا تصنيف'}</h2>}
        <ul className="space-y-3">{sec.list.map(card)}</ul>
      </div>) : !dayTasks.length && !overdue.length && <Empty title="لا أنشطة مجدولة لهذا اليوم" />}
      {(dayTasks.length > 0 || overdue.length > 0) && <section className="space-y-3"><h2 className="pt-2 font-bold">المهام{overdue.length > 0 ? ' (ومنها متأخرة)' : ''}</h2>
        <ul className="space-y-3">{[...overdue, ...dayTasks].map(h => <li key={`${h.id}${date}`}><Card color={s.categories.find(c => c.id === h.categoryId)?.color}>
          {overdue.includes(h) && <p className="mb-1 text-xs font-bold text-danger">متأخرة · استحقاقها {relativeLabel(taskDate(h), today)} ({formatGregorian(taskDate(h))})</p>}
          <Node h={h} date={taskDate(h)} ctx={ctx} depth={0} today={today} /></Card></li>)}</ul></section>}
      {(dueQ.length > 0 || flexQ.length > 0) && <section className="space-y-3"><h2 className="pt-2 font-bold">الختمات</h2><ul className="space-y-3">{[...dueQ, ...flexQ].map(card)}</ul></section>}
      {flexible.length > 0 && <><h2 className="pt-2 font-bold text-muted">بلا موعد ثابت</h2><ul className="space-y-3">{flexible.map(card)}</ul></>}
      <div className="flex flex-wrap gap-2"><LinkButton variant="soft" href="#/habits?edit=new"><Icon name="plus" />إضافة عادة أو ورد</LinkButton><LinkButton variant="soft" href="#/habits?lib=1"><Icon name="grid" />القوالب الجاهزة</LinkButton></div>
    </>}
  </>;
}
