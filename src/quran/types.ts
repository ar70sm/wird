export interface Surah { id: number; name: string; ayahCount: number; revelation: 'مكية' | 'مدنية'; first: number }
export interface Ayah {
  surah: number; number: number; global: number;
  /** النص كما ورد في ملف Tanzil دون أي تعديل */
  text: string;
  /** عدد رموز البسملة المتصدرة في السطر الأصلي (0 أو 4)، لا تُحتسب ضمن كلمات الآية */
  basmala: number;
  firstWord: number; lastWord: number; page: number;
}
export type DivisionKind = 'juz' | 'quarter' | 'manzil' | 'page';
export interface Dataset {
  version: 2; surahs: Surah[]; ayahs: Ayah[];
  /** المعرّف العالمي لآيات السجدات الخمس عشرة */
  sajdas: number[];
  /** المعرّف العالمي لأول آية في كل قسم */
  divisions: Record<DivisionKind, number[]>;
  totalWords: number; notice: string; sha256: { text: string; metadata: string }; importedAt: string;
}
/** لكل آية: [صفحة، سطر] لكل كلمة بالترتيب */
export interface Layout { source: string; ayahs: ([number, number][] | null)[]; goodPages: number[]; importedAt: string }
