export type Cal = 'gregorian' | 'hijri';
export type HabitType = 'check' | 'count' | 'quantity' | 'checklist' | 'quran' | 'athkar' | 'group';
export type Schedule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] }                       // 0 = الأحد
  | { kind: 'monthdays'; days: number[]; calendar?: Cal }      // 1..31 (أو 1..30 هجريًا)
  | { kind: 'interval'; every: number }
  | { kind: 'yearly'; month: number; day: number; calendar: Cal }
  | { kind: 'once'; date: string }
  | { kind: 'none' };
export interface TaskLink { id: string; kind: 'link' | 'file' | 'app'; label: string; value: string }
/** قالب مهمة لمرة واحدة: بعض بياناته قد تُترك فارغة لتُملأ عند الاستدعاء، وتقبل معادلات التاريخ Date()+3 */
export interface TaskTemplate {
  id: string; label: string; name: string; description: string; categoryId?: string;
  type: 'check' | 'count' | 'quantity' | 'checklist' | 'athkar'; target: number; min?: number; unit: string; items: string[];
  /** تاريخ الاستحقاق: فارغ، أو YYYY-MM-DD، أو معادلة مثل Date()+3 */
  date: string; links: Omit<TaskLink, 'id'>[];
}
export interface ChecklistItem { id: string; text: string }
export interface Category { id: string; name: string; color?: string; /** رمز تعبيري أو صورة مصغرة (data URL) */ icon?: string; createdAt: string; updatedAt: string }
/** مصدر مجموعة الأذكار: 'builtin' أو معرّف حزمة */
export interface AthkarRef { source: string; collection: string }
export interface Habit {
  id: string; name: string; description: string; categoryId?: string; type: HabitType;
  /** الهدف، ولعدد/مقدار: الحد الأدنى اختياريًا */
  target: number; min?: number; unit: string;
  /** معامل أثر المهمة في نسبة إنجاز أمها (الافتراضي 1) */
  weight?: number;
  /** للمجموعة والقائمة: هل الحد الأدنى عدد عناصر أم نسبة إنجاز (مرجّحة بالمعامل للمجموعة) */
  minMode?: 'count' | 'percent'; items: ChecklistItem[];
  athkar?: AthkarRef; parentId?: string; templateKey?: string;
  /** ترتيب المهمة بين إخوتها (إن وُجد)؛ وإلا يُرتَّب بوقت الإنشاء */
  order?: number;
  /** روابط وملفات وتطبيقات مرتبطة بالمهمة (تُحفظ المسارات فقط ولا تُرفع الملفات) */
  links?: TaskLink[];
  /** سجل تغيّرات الجدول: تعديل الجدول لا يغيّر الأيام السابقة */
  schedules: { from: string; schedule: Schedule }[];
  pauses: { from: string; to?: string }[];
  startDate: string; endDate?: string; khatmahId?: string; createdAt: string; updatedAt: string;
}
/** سجل إنجاز يوم واحد، منفصل عن تعريف العادة ويحفظ الهدف والحد الأدنى وقت التسجيل */
export interface Entry {
  id: string; habitId: string; date: string;
  value: number; target: number; min?: number; checked: string[]; done: boolean; updatedAt: string;
  /** للمجموعة: أُنجزت يدويًا بنسبة 100% دون تغيير تفاصيلها، وتُلغى عند أي تعديل في مهامها الفرعية */
  forced?: boolean;
}
