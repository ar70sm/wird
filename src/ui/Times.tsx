import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { addDays, formatGregorian, gregorianParts, hijriParts, HIJRI_MONTHS, GREGORIAN_MONTHS, toKey, weekday } from '../habits/dates';
import { WEEKDAYS as WEEKDAY } from '../habits/describe';
import { currentPrayer, formatRemaining, prayerTimes, PRAYER_LABEL, type PrayerName } from '../time/prayer';
import { Card, LinkButton } from './kit';

const clock = (ms: number | null) => (ms === null ? '—' : new Date(ms).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }));
const num = (n: number) => n.toLocaleString('ar-EG', { useGrouping: false });
const hijriDM = (k: string) => { const h = hijriParts(k); return { t: `${num(h.d)} ${HIJRI_MONTHS[h.m - 1]}`, y: h.y }; };
const gregDM = (k: string) => { const g = gregorianParts(k); return { t: `${num(g.d)} ${GREGORIAN_MONTHS[g.m - 1]}`, y: g.y }; };

type Ev = { ms: number; name: PrayerName };
const PL: PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const RAKAT: Record<string, number> = { fajr: 2, dhuhr: 4, asr: 4, maghrib: 3, isha: 4 };
type Seg = { from: number; to: number; label: string };

/** رمز الصلاة: محراب بداخله عدد ركعاتها. يُضغط عليه لإظهار اسمه */
function Mihrab({ x, y, name, past, current, picked, onPick }: { x: number; y: number; name: PrayerName; past: boolean; current: boolean; picked: boolean; onPick: () => void }) {
  return <g role="button" tabIndex={0} aria-label={PRAYER_LABEL[name]} aria-pressed={picked} style={{ cursor: 'pointer' }} opacity={past && !current ? 0.55 : 1}
    onClick={onPick} onKeyDown={(e: any) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick())}>
    <circle cx={x} cy={y} r="15" fill="transparent" />
    <path d={`M${x - 9} ${y + 10} V${y - 3} a9 9 0 0 1 18 0 V${y + 10} Z`} fill={picked || current ? 'var(--brand)' : 'var(--card)'} stroke="var(--brand)" strokeWidth={current ? 2.4 : 1.4} />
    <text x={x} y={y + 6} fontSize="11" fontWeight="700" textAnchor="middle" fill={picked || current ? 'var(--on-brand, #fff)' : 'var(--brand)'}>{num(RAKAT[name]!)}</text>
  </g>;
}

/**
 * الرسم اليومي: المحور من اليمين إلى اليسار. الصلوات هي العنصر الأساسي (رموز تُضغط لإظهار اسمها)،
 * والشريط الكبير هو اليوم الأساس في التطبيق (هجري أو ميلادي) وتحته الصف الثانوي الذي يوضح علاقته بالتقويم الآخر.
 */
function DayGraphic({ start, end, events, now, primary, secondary }: { start: number; end: number; events: Ev[]; now: number; primary: string; secondary: Seg[] }) {
  const [pick, setPick] = useState<number | null>(null);
  const X0 = 14, W = 332, span = end - start, xr = (ms: number) => X0 + W - Math.min(1, Math.max(0, (ms - start) / span)) * W;
  const cl = (x: number) => Math.min(X0 + W - 30, Math.max(X0 + 30, x));
  const axisY = 36, py = 62, sy = py + 32, hy = secondary.length ? sy + 28 : py + 32;
  const nowOn = now >= start && now <= end;
  const cur = [...events].reverse().find(e => e.ms <= now);
  return <svg viewBox={`0 0 360 ${hy + 24}`} className="w-full" role="group" aria-label="رسم اليوم وأوقات الصلوات" dir="ltr" style={{ fontFamily: 'inherit' }}>
    <line x1={X0} x2={X0 + W} y1={axisY + 12} y2={axisY + 12} stroke="var(--line)" strokeWidth="1.2" />
    {events.map((e, i) => <Mihrab key={i} x={xr(e.ms)} y={axisY} name={e.name} past={e.ms < now} current={cur === e} picked={pick === i} onPick={() => setPick(pick === i ? null : i)} />)}
    {pick !== null && events[pick] && (() => { const x = cl(xr(events[pick]!.ms)), t = PRAYER_LABEL[events[pick]!.name]; return <g pointerEvents="none"><rect x={x - 26} y={2} width="52" height="16" rx="8" fill="var(--ink)" /><text x={x} y={13.5} fontSize="10" fontWeight="700" textAnchor="middle" fill="var(--card)">{t}</text></g>; })()}
    <rect x={X0} y={py} width={W} height="26" rx="7" fill="var(--brand)" opacity=".2" stroke="var(--brand)" />
    <text x={X0 + W / 2} y={py + 17} fontSize="12" fontWeight="700" textAnchor="middle" fill="var(--ink)">{primary}</text>
    {secondary.map((g, i) => { const xa = xr(g.from), xb = xr(g.to), w = Math.abs(xa - xb);
      return <g key={i}><rect x={Math.min(xa, xb)} y={sy} width={w} height="22" rx="6" fill="var(--soft)" stroke="var(--line)" />
        <text x={(xa + xb) / 2} y={sy + 15} fontSize={w > 90 ? 10 : 9} fontWeight="700" textAnchor="middle" fill="var(--ink)">{g.label}</text></g>; })}
    {secondary.slice(1).map((g, i) => <line key={i} x1={xr(g.from)} x2={xr(g.from)} y1={py + 22} y2={sy + 26} stroke="var(--ink)" strokeWidth="1.2" strokeDasharray="3 2" />)}
    {[start, end].map((c, i) => <line key={i} x1={xr(c)} x2={xr(c)} y1={axisY + 12} y2={(secondary.length ? sy + 22 : py + 26)} stroke="var(--brand)" strokeWidth="1.6" />)}
    {Array.from({ length: Math.floor(span / 36e5) + 2 }, (_, i) => new Date(Math.ceil(start / 36e5) * 36e5 + i * 36e5)).filter(t => t.getTime() <= end && t.getHours() % 6 === 0).map((t, i) => {
      const hh = t.getHours(); return <g key={i}><line x1={xr(t.getTime())} x2={xr(t.getTime())} y1={hy - 4} y2={hy + 1} stroke="var(--muted)" /><text x={xr(t.getTime())} y={hy + 11} fontSize="8" textAnchor="middle" fill="var(--muted)">{hh === 0 ? '١٢ ليلًا' : hh === 12 ? '١٢ ظهرًا' : `${num(hh % 12)} ${hh < 12 ? 'ص' : 'م'}`}</text></g>; })}
    {nowOn && <g pointerEvents="none"><line x1={xr(now)} x2={xr(now)} y1={axisY + 14} y2={hy} stroke="#dc2626" strokeWidth="1.4" /><circle cx={xr(now)} cy={axisY + 12} r="2.6" fill="#dc2626" /></g>}
  </svg>;
}

/** مربعات الصلوات: الاسم والوقت، والحالية مميزة، والمتبقي على نهاية وقتها */
function Boxes({ events, now, remaining, current, nextName }: { events: Ev[]; now: number; remaining?: number; current?: PrayerName; nextName: PrayerName }) {
  return <div className="space-y-2">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <p className="text-lg font-bold">{current ? `الآن: ${PRAYER_LABEL[current]}` : 'بين الشروق والظهر'}</p>
      {remaining !== undefined && <p className="text-sm">{current ? 'المتبقي على انتهاء وقتها' : `المتبقي على ${PRAYER_LABEL[nextName]}`}: <b>{formatRemaining(remaining - now)}</b></p>}
    </div>
    <ul className="grid grid-cols-5 gap-1 text-center">{events.map((e, i) => <li key={i} className={`rounded-xl border px-1 py-2 ${current === e.name ? 'border-2 border-brand bg-soft' : 'border-line'} ${e.ms < now && current !== e.name ? 'opacity-60' : ''}`}>
      <span className="block text-xs font-bold">{PRAYER_LABEL[e.name]}</span><span className="block text-xs text-muted">{clock(e.ms)}</span></li>)}</ul>
  </div>;
}

/** هل يتاح الرسم أصلًا؟ لا يتاح مع التقويم الهجري بنظام الـ24 ساعة */
export const graphicAvailable = (c: { calendar: string; dayStart: string }) => !(c.calendar === 'hijri' && c.dayStart === 'midnight');

export function TimesCard() {
  const s = useStore(), c = s.settings, loc = c.location;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(i); }, []);
  const graphic = c.prayer.graphic && graphicAvailable(c), show = c.prayer.show;
  if (!show && !graphic) return null;
  if (!loc) return <Card className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 flex-1">لإظهار مواقيت الصلاة والرسم اليومي حدّد موقعك.</p><LinkButton variant="soft" href="#/settings">تحديد الموقع</LinkButton></Card>;
  const P = (k: string) => prayerTimes(k, loc, c.prayer.method, c.prayer.hanafi);
  const g = toKey(new Date(now)), t = P(g), tomorrow = P(addDays(g, 1)), yesterday = P(addDays(g, -1));
  const cur = currentPrayer(t, now), before = now < (t.fajr ?? 0);
  const effCur = cur.current ?? (before ? 'isha' : undefined), endsAt = cur.endsAt ?? tomorrow.fajr ?? undefined;
  const nextName: PrayerName = cur.next ?? 'fajr';
  const hijriBase = c.calendar === 'hijri', linked = c.dayStart === 'maghrib';
  // مدى اليوم المعتمد: من المغرب إلى المغرب (هجري مربوط بالمغرب)، وإلا من منتصف الليل إلى منتصفه
  let start: number, end: number, appKey = g;
  if (hijriBase && linked && t.maghrib !== null && yesterday.maghrib !== null && tomorrow.maghrib !== null) {
    if (now >= t.maghrib) { start = t.maghrib; end = tomorrow.maghrib; appKey = addDays(g, 1); } else { start = yesterday.maghrib; end = t.maghrib; }
  } else { const [y, m, d] = g.split('-').map(Number) as [number, number, number]; start = new Date(y, m - 1, d).getTime(); end = start + 864e5; }
  const events: Ev[] = [];
  for (const k of [addDays(g, -1), g, addDays(g, 1)]) { const tk = P(k); for (const n of PL) { const ms = tk[n]; if (ms !== null && ms >= start && ms <= end) events.push({ ms, name: n }); } }
  events.sort((a, b) => a.ms - b.ms);
  const dayEvents = events.filter(e => e.ms >= (hijriBase && linked ? start : start) && e.ms <= end);
  // الشريط الأساسي والصف الثانوي، والسنة مرة واحدة إن تكررت
  const withYears = (list: { from: number; to: number; t: string; y: number }[]): Seg[] => list.map((x, i) => ({ from: x.from, to: x.to, label: i === 0 || list[i - 1]!.y !== x.y ? `${x.t} ${num(x.y)}` : x.t }));
  let primary: string, secondary: Seg[] = [];
  const keyAt = (ms: number) => toKey(new Date(ms + 1000));
  if (hijriBase && linked) {
    const h = hijriDM(appKey); primary = `${h.t} ${num(h.y)}`;
    const cuts = [start]; for (let m = new Date(new Date(start).getFullYear(), new Date(start).getMonth(), new Date(start).getDate() + 1).getTime(); m < end; m += 864e5) cuts.push(m); cuts.push(end);
    secondary = withYears(cuts.slice(0, -1).map((f, i) => { const d = gregDM(keyAt(f)); return { from: f, to: cuts[i + 1]!, t: d.t, y: d.y }; }));
  } else {
    const gd = gregDM(g), wd = WEEKDAY[weekday(g)];
    primary = `${wd} ${gd.t} ${num(gd.y)}`;
    if (linked && t.maghrib !== null) {
      const a = hijriDM(g), b = hijriDM(addDays(g, 1));
      secondary = withYears([{ from: start, to: t.maghrib, t: a.t, y: a.y }, { from: t.maghrib, to: end, t: b.t, y: b.y }]);
    }
  }
  return <Card className="space-y-3">
    {show && c.prayer.pos === 'above' && <Boxes events={dayEventsFor(g, P)} now={now} remaining={endsAt} current={effCur} nextName={nextName} />}
    {graphic && <DayGraphic start={start} end={end} events={dayEvents} now={now} primary={primary} secondary={secondary} />}
    {show && c.prayer.pos !== 'above' && <Boxes events={dayEventsFor(g, P)} now={now} remaining={endsAt} current={effCur} nextName={nextName} />}
  </Card>;
}
/** مواقيت صلوات اليوم المدني الخمس لمربعات الصلاة */
function dayEventsFor(g: string, P: (k: string) => ReturnType<typeof prayerTimes>): Ev[] {
  const tk = P(g); return PL.flatMap(n => (tk[n] !== null ? [{ ms: tk[n]!, name: n }] : []));
}
