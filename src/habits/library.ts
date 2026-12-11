import type { AthkarRef, Habit, HabitType, Schedule, TaskLink } from './types';

export interface Draft {
  name: string; type: HabitType; description?: string; target?: number; min?: number; unit?: string; weight?: number;
  minMode?: 'count' | 'percent'; kLink?: { id: string; ask: boolean };
  items?: string[]; athkar?: AthkarRef; schedule?: Schedule; children?: Draft[]; links?: Omit<TaskLink, 'id'>[];
}
/** خيار في القالب: كلمة، وتحتها مهام من أي نوع تُضاف عند اختياره */
export interface TplOption { id: string; label: string; default?: boolean; items: Draft[] }
/**
 * بنية القالب الموحدة: القوالب الأساسية وقوالب المستخدم لها البنية نفسها (وقابلة للمشاركة بملف JSON).
 * kind='task' مهمة لمرة واحدة بتاريخ (قد يكون معادلة Date()+3)، kind='habit' عادة متكررة بجدول.
 */
export interface Tpl {
  id: string; label: string; description?: string; category?: string; kind: 'habit' | 'task';
  root: Draft; date?: string; options?: TplOption[]; mergeSame?: boolean;
}
const BASE_CATS: Record<string, { color: string; icon: string }> = {
  'أوراد شرعية': { color: '#3f5b35', icon: '🕌' }, 'صحة': { color: '#0f766e', icon: '💧' }, 'تطوير الذات': { color: '#1d4ed8', icon: '📚' }, 'عام': { color: '#92400e', icon: '✨' },
};
export const baseCategory = (name?: string) => (name ? BASE_CATS[name] : undefined);
const SHARIA = 'أوراد شرعية', HEALTH = 'صحة', GROWTH = 'تطوير الذات', GENERAL = 'عام';
/** عناوين مجموعات ملف حصن المسلم المضمّن (حرفيًا بالتشكيل) */
export const ATHKAR = { morning: 'أَذْكَارُ الصَّبَاحِ', evening: 'أَذْكَارُ المَسَاءِ', sleep: 'أَذْكَارُ النَّوْمِ', afterPrayer: 'الأَذْكَارُ بَعْدَ السَّلَامِ مِنَ الصَّلَاةِ' } as const;
const athkar = (collection: string): AthkarRef => ({ source: 'builtin', collection });
const daily: Schedule = { kind: 'daily' };
const habit = (id: string, category: string, label: string, description: string, root: Omit<Draft, 'name'>): Tpl => ({ id, label, description, category, kind: 'habit', root: { name: label, ...root } });

export const PRAYER_NAMES = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
export const PRAYER_PARTS = [
  { id: 'ontime', label: 'على وقتها', default: true },
  { id: 'jamaa', label: 'في جماعة', default: true },
  { id: 'mosque', label: 'في المسجد', default: false },
  { id: 'athkar', label: 'أذكار بعد الصلاة', default: true },
  { id: 'takbir', label: 'تكبيرة الإحرام', default: false },
];
const partDraft = (id: string): Draft => id === 'athkar'
  ? { name: 'أذكار بعد الصلاة', type: 'athkar', athkar: athkar(ATHKAR.afterPrayer), schedule: daily }
  : { name: PRAYER_PARTS.find(p => p.id === id)!.label, type: 'check', schedule: daily };

export const BASE: Tpl[] = [
  habit('athkar-morning', SHARIA, 'أذكار الصباح', 'تُفتح صفحة الأذكار بعدّاد، وتُتمّ بزر «تم».', { type: 'athkar', athkar: athkar(ATHKAR.morning), schedule: daily }),
  habit('athkar-evening', SHARIA, 'أذكار المساء', 'تُفتح صفحة الأذكار بعدّاد، وتُتمّ بزر «تم».', { type: 'athkar', athkar: athkar(ATHKAR.evening), schedule: daily }),
  habit('athkar-sleep', SHARIA, 'أذكار النوم', 'تُفتح صفحة الأذكار بعدّاد، وتُتمّ بزر «تم».', { type: 'athkar', athkar: athkar(ATHKAR.sleep), schedule: daily }),
  habit('fast-mon-thu', SHARIA, 'صيام الاثنين والخميس', 'كل اثنين وخميس.', { type: 'check', schedule: { kind: 'weekdays', days: [1, 4] } }),
  habit('fast-white', SHARIA, 'صيام الأيام البيض', '13 و14 و15 من كل شهر هجري (وفق تقويم أم القرى، وقد يختلف يومًا عن الرؤية).', { type: 'check', schedule: { kind: 'monthdays', days: [13, 14, 15], calendar: 'hijri' } }),
  habit('fast-tasua', SHARIA, 'صيام تاسوعاء', '9 محرم.', { type: 'check', schedule: { kind: 'yearly', month: 1, day: 9, calendar: 'hijri' } }),
  habit('fast-ashura', SHARIA, 'صيام عاشوراء', '10 محرم.', { type: 'check', schedule: { kind: 'yearly', month: 1, day: 10, calendar: 'hijri' } }),
  habit('fast-arafah', SHARIA, 'صيام يوم عرفة', '9 ذو الحجة (لغير الحاج).', { type: 'check', schedule: { kind: 'yearly', month: 12, day: 9, calendar: 'hijri' } }),
  habit('qiyam', SHARIA, 'القيام', 'قيام الليل.', { type: 'check', schedule: daily }),
  habit('witr', SHARIA, 'الوتر', '', { type: 'check', schedule: daily }),
  habit('duha', SHARIA, 'الضحى', '', { type: 'check', schedule: daily }),
  habit('kahf', SHARIA, 'سورة الكهف يوم الجمعة', '', { type: 'check', schedule: { kind: 'weekdays', days: [5] } }),
  {
    id: 'prayer', label: 'الصلاة', category: SHARIA, kind: 'habit', mergeSame: true,
    description: 'مهمة تضم الصلوات الخمس، وداخل كل صلاة المهام التي تختارها فقط.',
    root: { name: 'الصلاة', type: 'group', schedule: daily, children: PRAYER_NAMES.map(n => ({ name: n, type: 'check' as const, schedule: daily })) },
    options: PRAYER_PARTS.map(o => ({ id: o.id, label: o.label, default: o.default, items: PRAYER_NAMES.map(n => ({ name: n, type: 'group' as const, schedule: daily, children: [partDraft(o.id)] })) })),
  },
  habit('water', HEALTH, 'شرب الماء', 'ثمانية أكواب، والحد الأدنى ستة.', { type: 'count', target: 8, min: 6, unit: 'كوب', schedule: daily }),
  habit('exercise', HEALTH, 'الرياضة', '30 دقيقة، والحد الأدنى 15.', { type: 'quantity', target: 30, min: 15, unit: 'دقيقة', schedule: daily }),
  habit('walk', HEALTH, 'المشي', '', { type: 'quantity', target: 6000, min: 3000, unit: 'خطوة', schedule: daily }),
  habit('sleep-early', HEALTH, 'النوم المبكر', '', { type: 'check', schedule: daily }),
  habit('reading', GROWTH, 'قراءة كتاب', '10 صفحات، والحد الأدنى 5.', { type: 'quantity', target: 10, min: 5, unit: 'صفحة', schedule: daily }),
  habit('learning', GROWTH, 'تعلّم مهارة', '', { type: 'quantity', target: 30, unit: 'دقيقة', schedule: daily }),
  habit('plan', GROWTH, 'تخطيط الغد', '', { type: 'check', schedule: daily }),
  habit('sadaqa', GENERAL, 'صدقة', '', { type: 'check', schedule: daily }),
  habit('parents', GENERAL, 'برّ الوالدين', '', { type: 'check', schedule: daily }),
  habit('kin', GENERAL, 'صلة الرحم', 'مرة في الأسبوع.', { type: 'check', schedule: { kind: 'weekdays', days: [5] } }),
  habit('tidy', GENERAL, 'ترتيب البيت', '', { type: 'check', schedule: daily }),
];


const MAGHRIB_FIRST = ['المغرب', 'العشاء', 'الفجر', 'الظهر', 'العصر'];
/**
 * دمج المهام التي تتفق في الاسم: تُضاف مرة واحدة، وتُجمع مهامها الفرعية (وتُدمج بدورها بالاسم).
 * مهمة عادية بلا فرعيات تتكرر اسمًا فتُضاف مرة واحدة أيضًا.
 */
export function mergeDrafts(list: Draft[]): Draft[] {
  const out: Draft[] = [];
  for (const d of list) {
    const hit = out.find(x => x.name.trim() === d.name.trim());
    if (!hit) { out.push({ ...d, children: d.children?.length ? mergeDrafts(d.children) : undefined }); continue; }
    const kids = mergeDrafts([...(hit.children ?? []), ...(d.children ?? [])]);
    hit.children = kids.length ? kids : undefined;
    if (kids.length) hit.type = 'group';
  }
  return out;
}
/** يبني مسودة القالب بالخيارات المحددة: الأبناء الثابتون ثم مهام كل خيار، مدموجة بالاسم ما لم يُلغَ الدمج */
export function buildTpl(t: Tpl, selected: string[], o: { maghribFirst?: boolean } = {}): Draft {
  const picked = (t.options ?? []).filter(x => selected.includes(x.id));
  const parts = [...(t.root.children ?? []), ...picked.flatMap(x => x.items)];
  let children = t.mergeSame === false ? parts : mergeDrafts(parts);
  if (o.maghribFirst && children.length && children.every(c => MAGHRIB_FIRST.includes(c.name)))
    children = [...children].sort((a, b) => MAGHRIB_FIRST.indexOf(a.name) - MAGHRIB_FIRST.indexOf(b.name));
  return { ...t.root, children: children.length ? children : undefined, type: children.length ? 'group' : t.root.type };
}
/** تطبيق دالة على كل أسماء المسودة ووصفها (لملء معادلات التاريخ) */
export function mapText(d: Draft, f: (t: string) => string): Draft {
  return { ...d, name: f(d.name), description: d.description ? f(d.description) : d.description, children: d.children?.map(c => mapText(c, f)) };
}
const isStr = (v: unknown): v is string => typeof v === 'string';
const TYPES = ['check', 'count', 'quantity', 'checklist', 'athkar', 'group'];
/** تحقق صارم من مسودة مستوردة (ملف مشترك) */
export function isDraft(d: any, depth = 0): d is Draft {
  return !!d && depth < 8 && isStr(d.name) && d.name.length < 300 && TYPES.includes(d.type) && (d.description === undefined || isStr(d.description))
    && (d.target === undefined || Number.isFinite(d.target)) && (d.min === undefined || Number.isFinite(d.min)) && (d.unit === undefined || isStr(d.unit))
    && (d.minMode === undefined || d.minMode === 'count' || d.minMode === 'percent') && (d.kLink === undefined || (isStr(d.kLink?.id) && typeof d.kLink?.ask === 'boolean'))
    && (d.weight === undefined || Number.isFinite(d.weight)) && (d.items === undefined || (Array.isArray(d.items) && d.items.every(isStr)))
    && (d.athkar === undefined || (isStr(d.athkar?.source) && isStr(d.athkar?.collection)))
    && (d.schedule === undefined || (!!d.schedule && isStr(d.schedule.kind) && ['daily', 'weekdays', 'monthdays', 'interval', 'yearly', 'once', 'none'].includes(d.schedule.kind)))
    && (d.links === undefined || (Array.isArray(d.links) && d.links.every((l: any) => l && ['link', 'file', 'app', 'athkar'].includes(l.kind) && isStr(l.label) && isStr(l.value))))
    && (d.children === undefined || (Array.isArray(d.children) && d.children.length < 200 && d.children.every((c: any) => isDraft(c, depth + 1))));
}
export function isTpl(t: any): t is Tpl {
  return !!t && isStr(t.id) && isStr(t.label) && t.label.length < 200 && ['habit', 'task'].includes(t.kind) && isDraft(t.root)
    && (t.description === undefined || isStr(t.description)) && (t.category === undefined || isStr(t.category)) && (t.date === undefined || isStr(t.date))
    && (t.mergeSame === undefined || typeof t.mergeSame === 'boolean')
    && (t.options === undefined || (Array.isArray(t.options) && t.options.length < 100 && t.options.every((o: any) => o && isStr(o.id) && isStr(o.label) && (o.default === undefined || typeof o.default === 'boolean') && Array.isArray(o.items) && o.items.every((x: any) => isDraft(x)))));
}
/** قالب مهمة قديم (قبل توحيد البنية) إلى البنية الموحدة */
export function fromLegacyTask(t: any): Tpl | null {
  if (!t || !isStr(t.id) || !isStr(t.label) || !isStr(t.name) || !TYPES.includes(t.type)) return null;
  const root: Draft = { name: t.name, description: t.description || undefined, type: t.type, target: Number(t.target) || 1, min: t.min, unit: t.unit || undefined, items: Array.isArray(t.items) ? t.items.filter(isStr) : undefined, links: Array.isArray(t.links) ? t.links.filter((l: any) => l && isStr(l.value)) : undefined };
  const options = Array.isArray(t.options) ? t.options.filter((o: any) => o && isStr(o.id) && isStr(o.label)).map((o: any) => ({ id: o.id, label: o.label, items: (Array.isArray(o.children) && o.children.length ? o.children.filter(isStr) : [o.label]).map((n: string) => ({ name: n, type: 'check' as const })) })) : undefined;
  const tpl: Tpl = { id: t.id, label: t.label, kind: 'task', root, date: isStr(t.date) ? t.date : '', options: options?.length ? options : undefined, mergeSame: typeof t.mergeSame === 'boolean' ? t.mergeSame : undefined };
  return isTpl(tpl) ? tpl : null;
}

export interface BuildCtx { today: string; categoryId?: string; uid: () => string; templateKey?: string; /** مهمة لمرة واحدة بهذا التاريخ لكل العقد */ once?: string }
/** يحوّل المسودة (مع أبنائها) إلى عادات جاهزة للحفظ، الأم أولًا */
let seq = 0;
export function instantiate(d: Draft, ctx: BuildCtx, parentId?: string, order?: number): Habit[] {
  // طابع زمني متزايد لكل عنصر ليبقى ترتيب الأبناء كما عُرّف (الفجر ثم الظهر…)
  const now = new Date(Date.now() + (seq++ % 1000)).toISOString(), id = ctx.uid();
  const type = d.type, numeric = type === 'count' || type === 'quantity', start = ctx.once ?? ctx.today;
  const h: Habit = {
    id, name: d.name, description: d.description ?? '', categoryId: parentId ? undefined : ctx.categoryId, type,
    target: numeric ? d.target ?? 1 : 1, min: numeric || ((type === 'group' || type === 'checklist') && d.min) ? d.min : undefined, minMode: (type === 'group' || type === 'checklist') && d.min ? d.minMode ?? 'count' : undefined, kLink: type === 'check' ? d.kLink : undefined, unit: numeric ? d.unit ?? '' : '', weight: d.weight && d.weight !== 1 ? d.weight : undefined,
    items: (d.items ?? []).map(text => ({ id: ctx.uid(), text })), athkar: d.athkar, parentId, links: d.links?.length ? d.links.map(l => ({ ...l, id: ctx.uid() })) : undefined,
    templateKey: parentId ? undefined : ctx.templateKey, order,
    schedules: [{ from: start, schedule: ctx.once ? { kind: 'once', date: ctx.once } : d.schedule ?? { kind: 'daily' } }], pauses: [], startDate: start, createdAt: now, updatedAt: now,
  };
  return [h, ...(d.children ?? []).flatMap((c, i) => instantiate(c, ctx, id, i))];
}
