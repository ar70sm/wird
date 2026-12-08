import { useState } from 'react';
import { useStore } from '../state/store';
import type { Dataset } from '../quran/types';
import type { Khatmah } from '../khatmah/types';
import { currentIndex, khatmahRatio } from '../progress/engine';
import { label } from '../quran/query';
import { Bar, Button, Card, Empty, Icon, LinkButton, pct, Title } from './kit';
import { go } from './router';
import { KhatmahEditor } from './KhatmahEditor';

export function KhatmahCard({ ds, k }: { ds: Dataset; k: Khatmah }) {
  const i = currentIndex(k.wirds, k.position), r = khatmahRatio(ds, k.position);
  return <Card className="space-y-2">
    <div className="flex justify-between gap-2"><h3 className="font-bold">{k.name}</h3><span>{pct(r)}</span></div>
    <Bar value={r} label={k.name} />
    <p className="text-sm text-muted">{i < 0 ? 'مكتملة' : `الورد ${i + 1} من ${k.wirds.length}`} · {k.position ? `آخر قراءة: ${label(ds, k.position)}` : 'لم تبدأ'}</p>
    <div className="flex gap-2">{i >= 0 && <LinkButton href={`#/quran/read?k=${k.id}`}>متابعة القراءة</LinkButton>}<LinkButton variant="soft" href={`#/quran/khatmah/${k.id}`}>الأوراد والسجل</LinkButton></div>
  </Card>;
}

export function QuranHome({ ds, creating }: { ds: Dataset; creating?: boolean }) {
  const s = useStore();
  const [q, setQ] = useState('');
  const list = [...s.khatmahs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = list.filter(k => !k.completedAt), finished = list.filter(k => k.completedAt);
  const surahs = ds.surahs.filter(x => !q.trim() || x.name.includes(q.trim()) || String(x.id) === q.trim());
  return <>
    <Title action={<LinkButton href="#/quran/new"><Icon name="plus" />ختمة جديدة</LinkButton>}>القرآن الكريم</Title>
    {creating && <KhatmahEditor ds={ds} onClose={() => go('/quran')} />}
    <p className="text-sm text-muted">مصحف المدينة المنورة · رواية حفص عن عاصم</p>
    <Button variant="soft" onClick={() => go(`/quran/read?p=${s.settings.lastPage}`)}><Icon name="book" />فتح المصحف (صفحة {s.settings.lastPage})</Button>
    <h2 className="pt-2 text-lg font-bold">الختمات النشطة</h2>
    {active.length ? active.map(k => <KhatmahCard key={k.id} ds={ds} k={k} />) : <Empty title="لا توجد ختمة نشطة"><LinkButton href="#/quran/new">أنشئ ختمة</LinkButton></Empty>}
    {finished.length > 0 && <><h2 className="pt-2 text-lg font-bold">الختمات المكتملة</h2>{finished.map(k => <KhatmahCard key={k.id} ds={ds} k={k} />)}</>}
    <h2 className="pt-2 text-lg font-bold">السور</h2>
    <input type="search" aria-label="بحث عن سورة" placeholder="ابحث باسم السورة أو رقمها" value={q} onChange={(e: any) => setQ(e.target.value)} />
    <ul className="grid gap-2 sm:grid-cols-2">{surahs.map(x => <li key={x.id}>
      <a href={`#/quran/read?a=${x.first}`} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
        <span className="grid size-9 place-items-center rounded-full bg-soft text-sm">{x.id}</span>
        <span className="flex-1 font-bold">{x.name}</span><span className="text-sm text-muted">{x.revelation} · {x.ayahCount} آية</span>
      </a></li>)}</ul>
    <p className="whitespace-pre-wrap text-xs text-muted">النص من مشروع Tanzil (tanzil.net) دون تعديل.</p>
  </>;
}
