import { useEffect, useRef, useState } from 'react';
import type { Ayah, Dataset, Layout } from '../quran/types';
import { splitWords } from '../quran/words';
import { fontFix } from '../quran/fontfix';
import { ayahAt, divisionOf, label, pageRange } from '../quran/query';
import { rangeInfo, SAJDA_FOOTNOTE, PART_NAMES } from '../quran/sajda';
import { completeWird, saveSettings, setPosition, useStore } from '../state/store';
import { currentIndex, wirdRatio } from '../progress/engine';
import type { Khatmah } from '../khatmah/types';
import { AyahNo, Bar, Button, Card, Icon, LinkButton, Modal, pct, Seg } from './kit';
import { AyahPicker } from './pickers';
import { go } from './router';

const ar = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]!);
/** نص الآيات الأصلي (تنزيل بلا تعديل) مقسّمًا حسب السورة، مع تذييل باسم السورة وأرقام الآيات */
export function copyText(ds: Dataset, from: number, to: number, withNo: boolean): string {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const parts: string[] = []; let i = a;
  while (i <= b) {
    const su = ayahAt(ds, i).surah; const grp: Ayah[] = [];
    while (i <= b && ayahAt(ds, i).surah === su) grp.push(ayahAt(ds, i++));
    const body = grp.map(x => splitWords(x.text).slice(x.basmala).join(' ') + (withNo ? ` ﴿${ar(x.number)}﴾` : '')).join(' ');
    const n1 = grp[0]!.number, n2 = grp[grp.length - 1]!.number;
    parts.push(`${body}\n(سورة ${ds.surahs[su - 1]!.name}: ${n1 === n2 ? ar(n1) : `${ar(n1)}–${ar(n2)}`})`);
  }
  return parts.join('\n\n');
}
const clampPage = (p: number) => Math.min(604, Math.max(1, Math.round(p)));
const CHUNK = 120;

/** ضغطة مطولة (اللمس) أو مزدوجة (الفأرة) تفتح خيارات الآية؛ والضغطة العادية تحدد الآية */
function useGestures(onSelect: (g: number) => void, onMenu: (g: number) => void) {
  const timer = useRef<number>(), fired = useRef(false), origin = useRef({ x: 0, y: 0 });
  const clear = () => clearTimeout(timer.current);
  return (g: number) => ({
    onPointerDown: (e: any) => {
      fired.current = false;
      if (e.pointerType === 'mouse') return;
      origin.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => { fired.current = true; navigator.vibrate?.(15); onMenu(g); }, 500);
    },
    onPointerMove: (e: any) => { if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 10) clear(); },
    onPointerUp: clear, onPointerCancel: clear, onPointerLeave: clear,
    onContextMenu: (e: any) => { if (e.pointerType !== 'mouse' && fired.current) e.preventDefault(); },
    onClick: () => { if (fired.current) { fired.current = false; return; } onSelect(g); },
    onDoubleClick: () => onMenu(g),
    onKeyDown: (e: any) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(g); } else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); onMenu(g); } },
    role: 'button', tabIndex: 0,
  });
}

type Marks = { quarter?: string; sajda?: { text: string; disputed: boolean; name: string } };
const NOTE_FONT = '"Noto Naskh Arabic", "Segoe UI", system-ui, sans-serif';
/** حاوية بها عمود هامش جانبي: تُوضع الملاحظات بجوار السطر لا داخله */
const MARGIN_W = '3.9rem';
/** الهامش خارج إطار صفحة النص: يُزاح بمقدار حشوة الإطار وحدّه وفاصل صغير */
const OUT = `calc(-1rem - 2px - .4rem - ${MARGIN_W})`;
const SYM = { fontFamily: 'inherit', fontSize: 17, lineHeight: 1.2 } as const;
/** ملاحظة هامشية تلتصق بالسطر الذي تقع عنده، وتقع خارج الإطار الذي فيه نص القرآن */
const MarginNote = ({ m }: { m: Marks }) => <span className="pointer-events-none" style={{ position: 'absolute', left: OUT, width: MARGIN_W, fontFamily: NOTE_FONT, fontSize: 10.5, lineHeight: 1.3, textAlign: 'center', direction: 'rtl' }}>
  {m.quarter && <span className="mb-1 block font-bold text-brand"><span className="quran block" style={SYM}>۞</span>{m.quarter}</span>}
  {m.sajda && <span className="block" style={{ color: m.sajda.disputed ? 'var(--partial)' : 'var(--brand)' }}><span className="quran block" style={SYM}>۩</span>سجدة {m.sajda.name}<br /><span className="text-muted">{m.sajda.text}</span></span>}
</span>;
/** مرساة بلا حجم داخل السطر ذاته */
const NoteAnchor = ({ m }: { m: Marks }) => (m.quarter || m.sajda) ? <span style={{ display: 'inline-block', width: 0, height: 0, overflow: 'visible' }}><MarginNote m={m} /></span> : null;
const hasMarks = (m: Marks) => !!(m.quarter || m.sajda);

function LineView({ ayahs, layout, cls, g, header, marks, fx, sideOn }: { ayahs: Ayah[]; layout: Layout; cls: (a: Ayah) => string; g: (n: number) => any; header: (a: Ayah) => any; marks: (n: number) => Marks; fx: (t: string) => string; sideOn: boolean }) {
  const rows = new Map<number, { a: Ayah; text: string; last: boolean; start: boolean; first: boolean }[]>();
  for (const a of ayahs) {
    const words = splitWords(a.text).slice(a.basmala);
    layout.ayahs[a.global - 1]!.forEach(([, line], i) => {
      if (!rows.has(line)) rows.set(line, []);
      rows.get(line)!.push({ a, text: words[i]!, last: i === words.length - 1, start: i === 0 && a.number === 1, first: i === 0 });
    });
  }
  return <div className="mushaf">{[...rows.entries()].sort((x, y) => x[0] - y[0]).map(([line, ws]) => <div key={line}>
    {ws.filter(w => w.start).map(w => <div key={w.a.global}>{header(w.a)}</div>)}
    <p className="quran mushaf-line" style={{ position: 'relative' }}>{ws.map(w => ({ w, m: marks(w.a.global) })).filter(x => (x.w.first && x.m.quarter) || (x.w.last && x.m.sajda)).map(({ w, m }) => <NoteAnchor key={`n${w.a.global}${w.first ? 'f' : 'l'}`} m={{ quarter: w.first ? m.quarter : undefined, sajda: w.last ? m.sajda : undefined }} />)}{ws.map((w, i) => <span key={i} id={w.last ? `a${w.a.global}` : undefined} className={`ayah ${cls(w.a)}`} {...g(w.a.global)}>{fx(w.text)}{w.last && <AyahNo n={w.a.number} />}</span>)}</p>
  </div>)}</div>;
}

interface Props { ds: Dataset; khatmahId: string | null; ayah: number; page: number; wird: number }
export function Reader({ ds, khatmahId, ayah, page: wanted, wird }: Props) {
  const s = useStore();
  const cfg = s.settings, view = cfg.readerView;
  const k: Khatmah | null = s.khatmahs.find(x => x.id === khatmahId) ?? null;
  const cur = k ? currentIndex(k.wirds, k.position) : -1;
  const wirdIndex = k ? (wird >= 0 && wird < k.wirds.length ? wird : cur >= 0 ? cur : k.wirds.length - 1) : -1;
  const shownWird = k && wirdIndex >= 0 ? k.wirds[wirdIndex] : undefined;
  const validAyah = ayah >= 1 && ayah <= ds.ayahs.length ? ayah : 0;
  const entry = validAyah || (wanted ? pageRange(ds, clampPage(wanted))[0] : shownWird ? Math.min(shownWird.end, Math.max(shownWird.start, wird >= 0 ? shownWird.start : k!.position + 1)) : pageRange(ds, clampPage(cfg.lastPage))[0]);
  const [anchor, setAnchor] = useState(entry);
  const [selected, setSelected] = useState(validAyah);
  const [full, setFull] = useState(false);
  const [menu, setMenu] = useState(0);
  const [copy, setCopy] = useState<{ from: number; to: number; no: boolean; done: boolean } | null>(null);
  const [extra, setExtra] = useState(0);
  const [focus, setFocus] = useState({ g: validAyah || (khatmahId ? entry : 0), n: 0 });
  const route = `${khatmahId}|${ayah}|${wanted}|${wird}`;
  useEffect(() => { setAnchor(entry); setSelected(validAyah); setFull(false); setFocus(f => ({ g: validAyah || (khatmahId ? entry : 0), n: f.n + 1 })); }, [route]);

  const a0 = ayahAt(ds, anchor), total = ds.ayahs.length;
  let first: number, last: number;
  if (full && shownWird) [first, last] = [shownWird.start, shownWird.end];
  else if (view === 'page') [first, last] = pageRange(ds, a0.page);
  else if (view === 'surah') { const su = ds.surahs[a0.surah - 1]!; [first, last] = [su.first, su.first + su.ayahCount - 1]; }
  else { const j = divisionOf(ds.divisions.juz, anchor); first = ds.divisions.juz[j - 1]!; last = j < 30 ? ds.divisions.juz[j]! - 1 : total; }
  useEffect(() => { setExtra(0); }, [first, last]);
  useEffect(() => { if (view === 'page' && !full && cfg.lastPage !== a0.page) void saveSettings({ lastPage: a0.page }); }, [a0.page, view, full]);
  const need = focus.g && focus.g >= first && focus.g <= last ? focus.g - first + 60 : 0;
  const limit = Math.max(CHUNK * (1 + extra), need);
  const shownLast = Math.min(last, first + limit - 1);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shownLast >= last || !sentinel.current) return;
    const o = new IntersectionObserver(es => { if (es[0]?.isIntersecting) setExtra(e => e + 1); }, { rootMargin: '600px' });
    o.observe(sentinel.current); return () => o.disconnect();
  }, [shownLast, last]);
  useEffect(() => {
    if (!focus.g) return;
    const t = requestAnimationFrame(() => document.getElementById(`a${focus.g}`)?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(t);
  }, [focus.n]);

  const ayahs = ds.ayahs.slice(first - 1, shownLast);
  const info = cfg.sideBox ? rangeInfo(ds, first, shownLast) : null;
  const marksMap = new Map<number, Marks>();
  info?.quarters.forEach(q => marksMap.set(q.global, { ...marksMap.get(q.global), quarter: `${PART_NAMES[q.part]} ${q.hizb} · الجزء ${q.juz}` }));
  info?.sajdas.forEach(x => marksMap.set(x.global, { ...marksMap.get(x.global), sajda: { text: x.text, disputed: x.disputed, name: `${ds.surahs[x.surah - 1]!.name} ${x.ayah}` } }));
  const fx = (t: string) => fontFix(t, !s.fontName);
  const marks = (n: number): Marks => marksMap.get(n) ?? {};
  const sideOn = !!info && (info.quarters.length > 0 || info.sajdas.length > 0);
  const hasDisputed = !!info?.sajdas.some(x => x.disputed);
  const layoutOn = cfg.pageLayout && !!s.layout;
  const byPage = layoutOn || view === 'page';
  const blocks: { page: number; list: Ayah[] }[] = [];
  if (byPage) for (const a of ayahs) { const b = blocks[blocks.length - 1]; if (b && b.page === a.page) b.list.push(a); else blocks.push({ page: a.page, list: [a] }); }
  else blocks.push({ page: a0.page, list: ayahs });
  const inWird = (g: number) => !!shownWird && g >= shownWird.start && g <= shownWird.end;
  const cls = (a: Ayah) => `${a.global === selected ? 'bg-mark' : inWird(a.global) ? 'bg-soft' : ''} ${k && a.global <= k.position ? 'text-muted' : ''}`;
  const g = useGestures(n => setSelected(n === selected ? 0 : n), setMenu);
  const header = (a: Ayah) => {
    const su = ds.surahs[a.surah - 1]!;
    return <div className="my-2 text-center">
      <h2 className="rounded-xl border border-line bg-soft py-1 text-lg font-bold">سورة {su.name}{cfg.surahInfo && <span className="ms-2 text-sm font-normal text-muted">· ترتيبها {su.id} · {su.ayahCount} آية · {su.revelation}</span>}</h2>
      {a.basmala > 0 && <p className="quran" style={{ fontSize: cfg.fontSize }}>{fx(splitWords(a.text).slice(0, a.basmala).join(' '))}</p>}
    </div>;
  };
  const textBlock = (list: Ayah[]) => list.reduce<Ayah[][]>((gr, a) => { if (!gr.length || a.number === 1) gr.push([]); gr[gr.length - 1]!.push(a); return gr; }, []).map(grp => <div key={grp[0]!.global}>
    {grp[0]!.number === 1 && header(grp[0]!)}
    <p className="quran text-justify" style={{ fontSize: cfg.fontSize, position: 'relative' }}>{grp.map(a => <span key={a.global}>
      {shownWird?.start === a.global && <mark className="mx-1 rounded bg-brand px-2 text-xs text-on-brand">بداية الورد</mark>}
      {hasMarks(marks(a.global)) && <NoteAnchor m={marks(a.global)} />}
      <span id={`a${a.global}`} aria-pressed={a.global === selected} className={`ayah ${cls(a)}`} {...g(a.global)}>{fx(splitWords(a.text).slice(a.basmala).join(' '))}<AyahNo n={a.number} /></span>
      {k?.position === a.global && <mark className="mx-1 rounded bg-mark px-2 text-xs text-ink">◄ موضعك</mark>}
      {shownWird?.end === a.global && <mark className="mx-1 rounded bg-brand px-2 text-xs text-on-brand">نهاية الورد</mark>}{' '}
    </span>)}</p></div>);

  const goPage = (p: number) => { const np = clampPage(p); setAnchor(pageRange(ds, np)[0]); setSelected(0); scrollTo(0, 0); };
  const goSurah = (n: number) => { const su = ds.surahs[Math.min(114, Math.max(1, n)) - 1]!; setAnchor(su.first); setSelected(0); scrollTo(0, 0); };
  const goJuz = (n: number) => { setAnchor(ds.divisions.juz[Math.min(30, Math.max(1, n)) - 1]!); setSelected(0); scrollTo(0, 0); };
  const juz = divisionOf(ds.divisions.juz, anchor);
  const prevNext: [() => void, boolean, () => void, boolean, string] = view === 'page' ? [() => goPage(a0.page - 1), a0.page <= 1, () => goPage(a0.page + 1), a0.page >= 604, 'الصفحة']
    : view === 'surah' ? [() => goSurah(a0.surah - 1), a0.surah <= 1, () => goSurah(a0.surah + 1), a0.surah >= 114, 'السورة'] : [() => goJuz(juz - 1), juz <= 1, () => goJuz(juz + 1), juz >= 30, 'الجزء'];
  const quarter = divisionOf(ds.divisions.quarter, selected || first);
  const active = s.khatmahs.filter(x => !x.completedAt);

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <LinkButton variant="ghost" href="#/quran">القرآن</LinkButton>
      <p className="text-sm text-muted">صفحة {a0.page} · الجزء {divisionOf(ds.divisions.juz, selected || first)} · الحزب {Math.ceil(quarter / 4)} · الربع {((quarter - 1) % 4) + 1}</p>
      <span className="flex gap-1">
        <Button variant="soft" aria-label="تصغير الخط" disabled={layoutOn} onClick={() => saveSettings({ fontSize: Math.max(18, cfg.fontSize - 2) })}>أ−</Button>
        <Button variant="soft" aria-label="تكبير الخط" disabled={layoutOn} onClick={() => saveSettings({ fontSize: Math.min(48, cfg.fontSize + 2) })}>أ+</Button>
      </span>
    </div>
    {layoutOn && <p className="text-xs text-muted">تخطيط صفحة المدينة مفعّل: حجم الخط يتبع عرض الصفحة ولا يتغير بالأزرار.</p>}
    <Card className="space-y-2">
      <AyahPicker ds={ds} label="انتقال إلى" value={selected || anchor} onChange={n => { setAnchor(n); setSelected(n); setFull(false); setFocus(f => ({ g: n, n: f.n + 1 })); }} />
    </Card>
    {k && shownWird && <Card className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" disabled={wirdIndex <= 0} aria-label="الورد السابق" onClick={() => go(`/quran/read?k=${k.id}&w=${wirdIndex - 1}`)}><Icon name="prev" /></Button>
        <p className="text-center"><b>{k.name} · الورد {wirdIndex + 1}</b><br /><span className="text-sm text-muted">{label(ds, shownWird.start)} ← {label(ds, shownWird.end)} · {pct(wirdRatio(ds, shownWird, k.position))}</span></p>
        <Button variant="ghost" disabled={wirdIndex >= k.wirds.length - 1} aria-label="الورد التالي" onClick={() => go(`/quran/read?k=${k.id}&w=${wirdIndex + 1}`)}><Icon name="next" /></Button>
      </div>
      <Bar value={wirdRatio(ds, shownWird, k.position)} label="تقدم الورد" />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={full ? 'primary' : 'soft'} aria-pressed={full} onClick={() => { setFull(!full); setSelected(0); setFocus(f => ({ g: 0, n: f.n + 1 })); }}>{full ? 'العودة للعرض المعتاد' : 'عرض كل الورد'}</Button>
        {k.position > 0 && <a className="text-sm underline" href={`#/quran/read?k=${k.id}&a=${k.position}`}>موضع القراءة: {label(ds, k.position)}</a>}
      </div>
    </Card>}
    <div className="md:flex md:items-start md:gap-4">
      <article className="min-w-0 flex-1 rounded-2xl border border-line bg-card p-4" style={sideOn ? { marginLeft: `calc(${MARGIN_W} + .4rem)`, overflow: 'visible' } : undefined} aria-label={`صفحة ${a0.page}`}>
        {blocks.map((b, bi) => <section key={`${b.page}-${bi}`}>
          {blocks.length > 1 && <div role="separator" aria-label={`صفحة ${b.page}`} className="my-3 flex items-center gap-2 text-xs text-muted"><span className="h-px flex-1 bg-line" />صفحة {b.page}<span className="h-px flex-1 bg-line" /></div>}
          {layoutOn && s.layout!.goodPages.includes(b.page) ? <LineView ayahs={b.list} layout={s.layout!} cls={cls} g={g} header={header} marks={marks} fx={fx} sideOn={sideOn} /> : textBlock(b.list)}
        </section>)}
        {shownLast < last && <div ref={sentinel} className="py-4 text-center"><Button variant="soft" onClick={() => setExtra(extra + 1)}>عرض المزيد ({last - shownLast} آية)</Button></div>}
        <p className="mt-3 border-t border-line pt-2 text-center text-xs text-muted">{layoutOn ? 'كلمات كل سطر وفق بيانات Quran Foundation؛ شكل الخط قد يختلف عن المطبوع.' : 'عرض نصي بحدود صفحات مصحف المدينة؛ توزيع الأسطر من المتصفح ولا يطابق المطبوع.'} النص: Tanzil. اضغط ضغطة مطولة (أو انقر نقرًا مزدوجًا) على أي آية لخياراتها. طريقة العرض (صفحات/سورة/جزء) من الإعدادات.</p>
        {hasDisputed && <p className="mt-1 text-center text-xs text-muted">{SAJDA_FOOTNOTE}</p>}
      </article>
    </div>
    {!full && <div className="flex items-center justify-between gap-2">
      <Button variant="soft" disabled={prevNext[1]} onClick={prevNext[0]}><Icon name="prev" />{view === 'page' ? 'السابقة' : 'السابق'}</Button>
      {view === 'page' ? <label className="flex items-center gap-1 text-sm">صفحة<input className="!w-20 text-center" type="number" min="1" max="604" key={a0.page} defaultValue={a0.page}
        onBlur={(e: any) => e.target.value && Number(e.target.value) !== a0.page && goPage(Number(e.target.value))} onKeyDown={(e: any) => e.key === 'Enter' && e.target.blur()} /></label>
        : <span className="text-sm text-muted">{view === 'surah' ? `سورة ${ds.surahs[a0.surah - 1]!.name}` : `الجزء ${juz}`}</span>}
      <Button variant="soft" disabled={prevNext[3]} onClick={prevNext[2]}>{view === 'page' ? 'التالية' : 'التالي'}<Icon name="next" /></Button>
    </div>}
    <div className="sticky bottom-20 z-[5] flex flex-wrap justify-center gap-2 md:bottom-4">
      {selected > 0 && <Button variant="soft" className="border border-line shadow-lg" onClick={() => setCopy({ from: selected, to: selected, no: true, done: false })}>نسخ</Button>}
      {selected > 0 && k && <Button className="shadow-lg" onClick={() => setPosition(k.id, selected)} disabled={k.position === selected}>آخر آية قرأتها: {label(ds, selected)}</Button>}
      {selected > 0 && !k && active.slice(0, 3).map(x => <Button key={x.id} className="shadow-lg" onClick={async () => { await setPosition(x.id, selected); go(`/quran/read?k=${x.id}&a=${selected}`); }}>توقفت هنا في «{x.name}»</Button>)}
      {k && cur >= 0 && wirdIndex === cur && <Button variant="soft" className="border border-brand shadow-lg" onClick={async () => { await completeWird(k.id); go(`/quran/read?k=${k.id}`); }}><Icon name="check" />إتمام الورد</Button>}
    </div>
    {menu > 0 && <Modal title={`خيارات الآية: ${label(ds, menu)}`} onClose={() => setMenu(0)}>
      <p className="quran text-center" style={{ fontSize: 22, lineHeight: 2.2 }}>{fx(splitWords(ayahAt(ds, menu).text).slice(ayahAt(ds, menu).basmala).join(' '))}</p>
      {active.length ? <div className="space-y-2"><p className="text-sm text-muted">وضع علامة النهاية بعد هذه الآية في الختمة:</p>
        {active.map(x => <Button key={x.id} variant={x.position === menu ? 'primary' : 'soft'} className="w-full" disabled={x.position === menu}
          onClick={async () => { await setPosition(x.id, menu); setMenu(0); }}>{x.name}{x.position === menu ? ' (موضعك الحالي)' : x.position ? ` · موضعك: ${label(ds, x.position)}` : ''}</Button>)}</div>
        : <p className="text-muted">لا توجد ختمة نشطة. <a className="underline" href="#/quran/new">أنشئ ختمة</a> لتضع علامة بعد الآية.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="soft" onClick={() => { setCopy({ from: menu, to: menu, no: true, done: false }); setMenu(0); }}>نسخ الآية أو عدة آيات</Button>
        <Button variant="ghost" onClick={() => setMenu(0)}>إغلاق</Button></div>
    </Modal>}
    {copy && (() => {
      const [lo, hi] = copy.from <= copy.to ? [copy.from, copy.to] : [copy.to, copy.from];
      const cnt = hi - lo + 1, tooMany = cnt > 300;
      const text = tooMany ? '' : copyText(ds, lo, hi, copy.no);
      return <Modal title="نسخ الآيات" onClose={() => setCopy(null)}>
        <AyahPicker ds={ds} label="من الآية" value={copy.from} onChange={n => setCopy({ ...copy, from: n, to: copy.to < n && copy.to === copy.from ? n : copy.to, done: false })} />
        <AyahPicker ds={ds} label="إلى الآية" value={copy.to} onChange={n => setCopy({ ...copy, to: n, done: false })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={copy.no} onChange={e => setCopy({ ...copy, no: e.target.checked, done: false })} />إضافة أرقام الآيات داخل النص</label>
        {tooMany ? <p className="text-sm text-[var(--partial)]">النطاق كبير ({ar(cnt)} آية)؛ الحد الأقصى ٣٠٠ آية في النسخة الواحدة.</p>
          : <p className="quran whitespace-pre-line rounded-xl border border-line bg-soft p-3 text-center" style={{ fontSize: 18, lineHeight: 2.1, maxHeight: '40vh', overflow: 'auto' }}>{fx(text)}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={tooMany} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopy({ ...copy, done: true }); } catch { setCopy({ ...copy, done: false }); } }}>{copy.done ? 'تم النسخ ✓' : 'نسخ'}</Button>
          <Button variant="ghost" onClick={() => setCopy(null)}>إغلاق</Button></div>
      </Modal>;
    })()}
  </>;
}
