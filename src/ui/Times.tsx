import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { addDays, formatGregorian, hijriParts, HIJRI_MONTHS, toKey } from '../habits/dates';
import { currentPrayer, formatRemaining, moonPhase, prayerTimes, PRAYER_LABEL, type PrayerName } from '../time/prayer';
import { Card, LinkButton } from './kit';

const clock = (ms: number | null) => (ms === null ? '—' : new Date(ms).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }));
const num = (n: number) => n.toLocaleString('ar-EG', { useGrouping: false });
const hijriShort = (k: string) => { const h = hijriParts(k); return `${num(h.d)} ${HIJRI_MONTHS[h.m - 1]}`; };

/** قمر بشكل يوافق اليوم من الشهر الهجري (المتزايد مضاء من اليمين) */
export function Moon({ day, x, y, r = 9 }: { day: number; x: number; y: number; r?: number }) {
  const { illum, waxing } = moonPhase(day), rx = (r * Math.abs(1 - 2 * illum)).toFixed(2);
  const lit = illum < 0.5 ? `M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${rx} ${r} 0 0 0 0 ${-r}Z` : `M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${rx} ${r} 0 0 1 0 ${-r}Z`;
  return <g transform={`translate(${x} ${y})${waxing ? '' : ' scale(-1 1)'}`}><title>{`القمر في اليوم ${num(day)} من الشهر الهجري`}</title>
    <circle r={r} fill="var(--line)" stroke="var(--muted)" strokeWidth=".6" /><path d={lit} fill="#f2cf5b" /></g>;
}
const Sun = ({ x, y, r = 6, half }: { x: number; y: number; r?: number; half?: boolean }) => <g transform={`translate(${x} ${y})`} stroke="#d97706" fill="#fbbf24" strokeWidth="1.2" strokeLinecap="round">
  {Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <line key={i} x1={Math.cos(a) * (r + 2)} y1={Math.sin(a) * (r + 2)} x2={Math.cos(a) * (r + 5)} y2={Math.sin(a) * (r + 5)} />; })}
  <circle r={r} stroke="none" />{half && <rect x={-r - 6} y={0} width={2 * r + 12} height={r + 8} fill="var(--card)" stroke="none" />}</g>;

/** رسم يوضح: عند المغرب يبدأ يوم هجري جديد مع استمرار اليوم الميلادي، وعند 12 ليلًا يبدأ يوم ميلادي جديد مع استمرار الهجري */
function DayRelation({ g, maghrib, sunrise, dhuhr, now, ticks }: { g: string; maghrib: number; sunrise: number | null; dhuhr: number; now: number; ticks: number[] }) {
  const [y, m, d] = g.split('-').map(Number) as [number, number, number], start = new Date(y, m - 1, d).getTime();
  const X0 = 18, W = 324, x = (ms: number) => X0 + Math.min(1, Math.max(0, (ms - start) / 864e5)) * W;
  const h1 = hijriShort(g), h2 = hijriShort(addDays(g, 1)), d1 = hijriParts(g).d, d2 = hijriParts(addDays(g, 1)).d, xm = x(maghrib);
  const gShort = new Intl.DateTimeFormat('ar-EG-u-ca-gregory', { day: 'numeric', month: 'long', timeZone: 'UTC' }), gk = (k: string) => gShort.format(new Date(`${k}T00:00:00Z`));
  return <svg viewBox="0 0 360 168" className="w-full" role="img" dir="ltr" aria-label={`اليوم الميلادي ${gk(g)} يتقاطع مع اليومين الهجريين ${h1} و${h2}، وينتقل اليوم الهجري عند المغرب`} style={{ fontFamily: 'inherit' }}>
    {/* الأفق والسماء */}
    <line x1={X0} x2={X0 + W} y1={46} y2={46} stroke="var(--line)" strokeWidth="1.2" />
    {sunrise !== null && <Sun x={x(sunrise)} y={36} r={5} half />}
    <Sun x={x(dhuhr)} y={20} r={6} />
    <Sun x={xm} y={36} r={5} half />
    <Moon day={d1} x={X0 + 12} y={24} r={8} /><Moon day={d2} x={Math.min(xm + 14, X0 + W - 10)} y={24} r={8} />
    {ticks.map((t, i) => <circle key={i} cx={x(t)} cy={52} r="1.8" fill="var(--brand)" />)}
    <text x={x(sunrise ?? dhuhr) } y={60} fontSize="7.5" textAnchor="middle" fill="var(--muted)">{sunrise !== null ? `شروق ${clock(sunrise)}` : ''}</text>
    <text x={xm} y={60} fontSize="7.5" textAnchor="middle" fill="var(--muted)">{`غروب ${clock(maghrib)}`}</text>
    {/* اليوم الميلادي */}
    <rect x={X0} y={68} width={W} height={26} rx="6" fill="var(--soft)" stroke="var(--line)" />
    <text x={X0 + W / 2} y={85} fontSize="11" fontWeight="700" textAnchor="middle" fill="var(--ink)">{`اليوم الميلادي: ${gk(g)}`}</text>
    {/* اليوم الهجري: ينتقل عند المغرب */}
    <rect x={X0} y={100} width={xm - X0} height={26} rx="6" fill="var(--partial)" opacity=".28" stroke="var(--partial)" />
    <rect x={xm} y={100} width={X0 + W - xm} height={26} rx="6" fill="var(--brand)" opacity=".28" stroke="var(--brand)" />
    <text x={(X0 + xm) / 2} y={117} fontSize="10.5" fontWeight="700" textAnchor="middle" fill="var(--ink)">{h1}</text>
    <text x={(xm + X0 + W) / 2} y={117} fontSize="10.5" fontWeight="700" textAnchor="middle" fill="var(--ink)">{h2}</text>
    {/* محور الوقت */}
    {[0, 6, 12, 18, 24].map(hh => <g key={hh}><line x1={X0 + (hh / 24) * W} x2={X0 + (hh / 24) * W} y1={128} y2={133} stroke="var(--muted)" /><text x={X0 + (hh / 24) * W} y={144} fontSize="8" textAnchor="middle" fill="var(--muted)">{hh === 0 || hh === 24 ? '١٢ ليلًا' : hh === 12 ? '١٢ ظهرًا' : num(hh % 12)}</text></g>)}
    <line x1={xm} x2={xm} y1={66} y2={130} stroke="var(--brand)" strokeWidth="1.5" strokeDasharray="3 2" />
    <line x1={X0} x2={X0} y1={66} y2={130} stroke="var(--ink)" strokeWidth="1.2" strokeDasharray="3 2" /><line x1={X0 + W} x2={X0 + W} y1={66} y2={130} stroke="var(--ink)" strokeWidth="1.2" strokeDasharray="3 2" />
    {now >= start && now <= start + 864e5 && <g><line x1={x(now)} x2={x(now)} y1={44} y2={132} stroke="#dc2626" strokeWidth="1.4" /><text x={x(now)} y={157} fontSize="8" textAnchor="middle" fill="#dc2626" fontWeight="700">الآن</text></g>}
  </svg>;
}

export function TimesCard() {
  const s = useStore(), c = s.settings, loc = c.location;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(i); }, []);
  const relation = c.prayer.relation && c.calendar === 'hijri' && c.dayStart === 'maghrib';
  if (!c.prayer.show && !relation) return null;
  if (!loc) return <Card className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 flex-1">لإظهار مواقيت الصلاة وعلاقة اليوم بالمغرب حدّد موقعك.</p><LinkButton variant="soft" href="#/settings">تحديد الموقع</LinkButton></Card>;
  const g = toKey(new Date(now)), t = prayerTimes(g, loc, c.prayer.method, c.prayer.hanafi);
  // بعد العشاء حتى منتصف الليل: الصلاة الحالية العشاء، والتالية فجر الغد
  const cur = currentPrayer(t, now), tomorrow = prayerTimes(addDays(g, 1), loc, c.prayer.method, c.prayer.hanafi);
  const before = now < (t.fajr ?? 0) ? prayerTimes(addDays(g, -1), loc, c.prayer.method, c.prayer.hanafi) : null;
  const effCur = cur.current ?? (before ? 'isha' : undefined), endsAt = cur.endsAt ?? tomorrow.fajr ?? undefined;
  const nextName: PrayerName | undefined = cur.next ?? 'fajr';
  const rows: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const ticks = (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[]).map(n => t[n]).filter((v): v is number => v !== null);
  return <Card className="space-y-3">
    {c.prayer.show && <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-bold">{effCur ? `الآن: ${PRAYER_LABEL[effCur]}` : 'بين الشروق والظهر'}</p>
        {endsAt !== undefined && <p>{effCur ? 'المتبقي على انتهاء وقتها' : `المتبقي على ${PRAYER_LABEL[nextName]}`}: <b>{formatRemaining(endsAt - now)}</b></p>}
      </div>
      <ul className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">{rows.map(n => <li key={n} className={`rounded-xl p-2 ${n === effCur ? 'bg-brand text-on-brand' : 'bg-soft'}`}><span className="block text-sm">{PRAYER_LABEL[n]}</span><b>{clock(t[n])}</b></li>)}</ul>
    </>}
    {relation && t.maghrib !== null && <div className="space-y-2">
      <DayRelation g={g} maghrib={t.maghrib} sunrise={t.sunrise} dhuhr={t.dhuhr!} now={now} ticks={c.prayer.show ? ticks : []} />
      <p className="text-sm leading-7 text-muted">عند المغرب ({clock(t.maghrib)}) يبدأ <b>{hijriShort(addDays(g, 1))}</b> مع استمرار اليوم الميلادي {formatGregorian(g)}؛ وعند ١٢ منتصف الليل يبدأ يوم ميلادي جديد ويستمر {hijriShort(addDays(g, 1))}. بهذا يوافق يوم التطبيق الهجري المغرب إلى المغرب.</p>
    </div>}
    <p className="text-xs text-muted">{loc.label ?? 'موقعك المحفوظ'} · حساب فلكي محلي تقريبي، قد يختلف دقائق عن التقويم المعتمد في بلدك.</p>
  </Card>;
}
