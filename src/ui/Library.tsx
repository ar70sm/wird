import { useState } from 'react';
import { addFromDraft, addFromTemplate, useStore } from '../state/store';
import { TEMPLATES, type Draft, type Template } from '../habits/library';
import { describeSchedule } from '../habits/describe';
import { Button, Card, CatIcon, Icon, Modal } from './kit';

type Tab = 'sharia' | 'general' | 'packs';
export function Library({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [tab, setTab] = useState<Tab>('sharia');
  const [open, setOpen] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const added = (key: string) => s.habits.some(h => h.templateKey === key);
  const hasAthkar = !!s.athkar;
  const needs = (d: Draft): boolean => d.type === 'athkar' || !!d.children?.some(needs);
  async function add(key: string, run: () => Promise<void>) { setBusy(key); try { await run(); setOpen(''); } finally { setBusy(''); } }
  const card = (t: Template) => {
    const done = added(t.key), expanded = open === t.key;
    const blocked = !hasAthkar && needs(t.build(t.options ? sel : []));
    return <li key={t.key}><Card className="space-y-2">
      <div className="flex items-start gap-3">
        <span className="grid size-9 flex-none place-items-center rounded-full bg-soft"><CatIcon icon={t.category.icon} /></span>
        <div className="min-w-0 flex-1"><h3 className="font-bold">{t.name}</h3>{t.description && <p className="text-sm text-muted">{t.description}</p>}
          {!t.options && <p className="text-xs text-muted">{describeSchedule(t.build([]).schedule!)}</p>}</div>
        {done ? <span className="rounded-full bg-soft px-3 py-1 text-sm text-brand">✓ مضافة</span>
          : t.options ? <Button variant="soft" aria-expanded={expanded} onClick={() => { setOpen(expanded ? '' : t.key); setSel(t.options!.filter(o => o.default).map(o => o.id)); }}>اختيار</Button>
            : <Button disabled={blocked || busy === t.key} onClick={() => add(t.key, () => addFromTemplate(t, []))}><Icon name="plus" />إضافة</Button>}
      </div>
      {expanded && t.options && <div className="space-y-2 rounded-xl bg-soft p-3">
        <p className="text-sm">اختر ما تريد متابعته داخل كل صلاة من الصلوات الخمس:</p>
        {t.options.map(o => <label key={o.id} className="flex items-center gap-2"><input type="checkbox" checked={sel.includes(o.id)} onChange={() => setSel(sel.includes(o.id) ? sel.filter(x => x !== o.id) : [...sel, o.id])} />{o.label}</label>)}
        {!sel.length && <p className="text-sm text-muted">دون اختيار تُضاف الصلوات الخمس كمهام بسيطة.</p>}
        {blocked && <p className="text-sm text-danger">ملف الأذكار غير محمّل؛ ألغِ «أذكار بعد الصلاة» أو حمّله من الإعدادات.</p>}
        <Button disabled={blocked || busy === t.key} onClick={() => add(t.key, () => addFromTemplate(t, sel))}><Icon name="plus" />إضافة الصلاة</Button>
      </div>}
      {blocked && !t.options && <p className="text-sm text-danger">يلزم تحميل ملف الأذكار (الإعدادات ← البيانات للعمل دون اتصال).</p>}
    </Card></li>;
  };
  const packItems = s.packs.flatMap(p => p.templates.map(t => ({ p, t, key: `pack:${p.id}:${t.name}` })));
  return <Modal wide title="مكتبة المهام" onClose={onClose}>
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-soft p-1" role="tablist">
      {([['sharia', 'أوراد شرعية'], ['general', 'مقترحات عامة'], ['packs', 'من الحزم']] as [Tab, string][]).map(([k, t]) =>
        <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-9 rounded-lg text-sm font-medium ${tab === k ? 'bg-brand text-on-brand' : ''}`}>{t}</button>)}
    </div>
    {tab !== 'packs' && <ul className="space-y-2">{TEMPLATES.filter(t => t.section === tab).map(card)}</ul>}
    {tab === 'packs' && (packItems.length ? <ul className="space-y-2">{packItems.map(({ p, t, key }) => <li key={key}><Card className="flex items-center gap-3">
      <div className="min-w-0 flex-1"><h3 className="font-bold">{t.name}</h3><p className="text-sm text-muted">{p.name} · {describeSchedule(t.schedule)}</p>{t.description && <p className="text-sm">{t.description}</p>}</div>
      {added(key) ? <span className="rounded-full bg-soft px-3 py-1 text-sm text-brand">✓ مضافة</span>
        : <Button disabled={busy === key} onClick={() => add(key, () => addFromDraft({ name: t.name, description: t.description, type: 'athkar', athkar: { source: p.id, collection: t.collection }, schedule: t.schedule }, { name: t.category ?? p.name, color: '#6d28d9', icon: '📦' }, key))}><Icon name="plus" />إضافة</Button>}
    </Card></li>)}</ul> : <p className="text-muted">لا توجد قوالب من الحزم. أضف حزمة من الإعدادات ← الحزم والأنواع المخصصة.</p>)}
    <div className="flex justify-end"><Button variant="soft" onClick={onClose}>إغلاق</Button></div>
  </Modal>;
}
