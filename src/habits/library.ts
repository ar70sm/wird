import type { AthkarRef, Habit, HabitType, Schedule } from './types';

export interface Draft {
  name: string; type: HabitType; description?: string; target?: number; min?: number; unit?: string;
  items?: string[]; athkar?: AthkarRef; schedule?: Schedule; children?: Draft[];
}
export interface Template {
  key: string; section: 'sharia' | 'general'; category: { name: string; color: string; icon: string };
  name: string; description: string; options?: { id: string; label: string; default: boolean }[];
  build: (selected: string[]) => Draft;
}
const SHARIA = { name: 'أوراد شرعية', color: '#3f5b35', icon: '🕌' };
const HEALTH = { name: 'صحة', color: '#0f766e', icon: '💧' };
const GROWTH = { name: 'تطوير الذات', color: '#1d4ed8', icon: '📚' };
const GENERAL = { name: 'عام', color: '#92400e', icon: '✨' };
/** عناوين مجموعات ملف حصن المسلم المضمّن (حرفيًا بالتشكيل) */
export const ATHKAR = { morning: 'أَذْكَارُ الصَّبَاحِ', evening: 'أَذْكَارُ المَسَاءِ', sleep: 'أَذْكَارُ النَّوْمِ', afterPrayer: 'الأَذْكَارُ بَعْدَ السَّلَامِ مِنَ الصَّلَاةِ' } as const;
const athkar = (collection: string): AthkarRef => ({ source: 'builtin', collection });
const daily: Schedule = { kind: 'daily' };
const sharia = (key: string, name: string, description: string, draft: Omit<Draft, 'name'>): Template =>
  ({ key, section: 'sharia', category: SHARIA, name, description, build: () => ({ name, ...draft }) });
const general = (key: string, category: Template['category'], name: string, description: string, draft: Omit<Draft, 'name'>): Template =>
  ({ key, section: 'general', category, name, description, build: () => ({ name, ...draft }) });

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

export const TEMPLATES: Template[] = [
  sharia('athkar-morning', 'أذكار الصباح', 'تُفتح صفحة الأذكار بعدّاد، وتُتمّ بزر «تم».', { type: 'athkar', athkar: athkar(ATHKAR.morning), schedule: daily }),
  sharia('athkar-evening', 'أذكار المساء', 'تُفتح صفحة الأذكار بعدّاد، وتُتمّ بزر «تم».', { type: 'athkar', athkar: athkar(ATHKAR.evening), schedule: daily }),
  sharia('athkar-sleep', 'أذكار النوم', 'تُفتح صفحة الأذكار بعدّاد، وتُتمّ بزر «تم».', { type: 'athkar', athkar: athkar(ATHKAR.sleep), schedule: daily }),
  sharia('fast-mon-thu', 'صيام الاثنين والخميس', 'كل اثنين وخميس.', { type: 'check', schedule: { kind: 'weekdays', days: [1, 4] } }),
  sharia('fast-white', 'صيام الأيام البيض', '13 و14 و15 من كل شهر هجري (وفق تقويم أم القرى، وقد يختلف يومًا عن الرؤية).', { type: 'check', schedule: { kind: 'monthdays', days: [13, 14, 15], calendar: 'hijri' } }),
  sharia('fast-tasua', 'صيام تاسوعاء', '9 محرم.', { type: 'check', schedule: { kind: 'yearly', month: 1, day: 9, calendar: 'hijri' } }),
  sharia('fast-ashura', 'صيام عاشوراء', '10 محرم.', { type: 'check', schedule: { kind: 'yearly', month: 1, day: 10, calendar: 'hijri' } }),
  sharia('fast-arafah', 'صيام يوم عرفة', '9 ذو الحجة (لغير الحاج).', { type: 'check', schedule: { kind: 'yearly', month: 12, day: 9, calendar: 'hijri' } }),
  sharia('qiyam', 'القيام', 'قيام الليل.', { type: 'check', schedule: daily }),
  sharia('witr', 'الوتر', '', { type: 'check', schedule: daily }),
  sharia('duha', 'الضحى', '', { type: 'check', schedule: daily }),
  sharia('kahf', 'سورة الكهف يوم الجمعة', '', { type: 'check', schedule: { kind: 'weekdays', days: [5] } }),
  {
    key: 'prayer', section: 'sharia', category: SHARIA, name: 'الصلاة',
    description: 'مهمة تضم الصلوات الخمس، وداخل كل صلاة المهام التي تختارها فقط.',
    options: PRAYER_PARTS,
    build: sel => ({
      name: 'الصلاة', type: 'group', schedule: daily,
      children: PRAYER_NAMES.map(n => ({ name: n, type: 'group' as const, schedule: daily, children: sel.length ? sel.map(partDraft) : [{ name: `صلاة ${n}`, type: 'check' as const, schedule: daily }] })),
    }),
  },
  general('water', HEALTH, 'شرب الماء', 'ثمانية أكواب، والحد الأدنى ستة.', { type: 'count', target: 8, min: 6, unit: 'كوب', schedule: daily }),
  general('exercise', HEALTH, 'الرياضة', '30 دقيقة، والحد الأدنى 15.', { type: 'quantity', target: 30, min: 15, unit: 'دقيقة', schedule: daily }),
  general('walk', HEALTH, 'المشي', '', { type: 'quantity', target: 6000, min: 3000, unit: 'خطوة', schedule: daily }),
  general('sleep-early', HEALTH, 'النوم المبكر', '', { type: 'check', schedule: daily }),
  general('reading', GROWTH, 'قراءة كتاب', '10 صفحات، والحد الأدنى 5.', { type: 'quantity', target: 10, min: 5, unit: 'صفحة', schedule: daily }),
  general('learning', GROWTH, 'تعلّم مهارة', '', { type: 'quantity', target: 30, unit: 'دقيقة', schedule: daily }),
  general('plan', GROWTH, 'تخطيط الغد', '', { type: 'check', schedule: daily }),
  general('sadaqa', GENERAL, 'صدقة', '', { type: 'check', schedule: daily }),
  general('parents', GENERAL, 'برّ الوالدين', '', { type: 'check', schedule: daily }),
  general('kin', GENERAL, 'صلة الرحم', 'مرة في الأسبوع.', { type: 'check', schedule: { kind: 'weekdays', days: [5] } }),
  general('tidy', GENERAL, 'ترتيب البيت', '', { type: 'check', schedule: daily }),
];

export interface BuildCtx { today: string; categoryId?: string; uid: () => string; templateKey?: string }
/** يحوّل المسودة (مع أبنائها) إلى عادات جاهزة للحفظ، الأم أولًا */
let seq = 0;
export function instantiate(d: Draft, ctx: BuildCtx, parentId?: string, order?: number): Habit[] {
  // طابع زمني متزايد لكل عنصر ليبقى ترتيب الأبناء كما عُرّف (الفجر ثم الظهر…)
  const now = new Date(Date.now() + (seq++ % 1000)).toISOString(), id = ctx.uid();
  const type = d.type, numeric = type === 'count' || type === 'quantity';
  const h: Habit = {
    id, name: d.name, description: d.description ?? '', categoryId: parentId ? undefined : ctx.categoryId, type,
    target: numeric ? d.target ?? 1 : 1, min: numeric ? d.min : undefined, unit: numeric ? d.unit ?? '' : '',
    items: (d.items ?? []).map(text => ({ id: ctx.uid(), text })), athkar: d.athkar, parentId,
    templateKey: parentId ? undefined : ctx.templateKey, order,
    schedules: [{ from: ctx.today, schedule: d.schedule ?? { kind: 'daily' } }], pauses: [], startDate: ctx.today, createdAt: now, updatedAt: now,
  };
  return [h, ...(d.children ?? []).flatMap((c, i) => instantiate(c, ctx, id, i))];
}
