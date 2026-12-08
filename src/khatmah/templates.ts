import type { Dataset } from '../quran/types';
import { globalOf } from '../quran/query';
import { validateWirds } from './engine';
import type { Range } from './types';

/** حدّ: [سورة البداية، آية البداية، سورة النهاية، آية النهاية | 0 = آخر السورة] */
type Bound = [number, number, number, number];
const suras = (a: number, b = a): Bound => [a, 1, b, 0];

export interface Template { id: string; name: string; description: string; source: string; bounds: Bound[] | 'juz'; hadith?: { text: string; ref: string } }

export const TEMPLATES: Template[] = [
  {
    id: 'sahaba', name: 'تحزيب الصحابة',
    description: 'سبعة أحزاب مبنية على عدد السور (3، 5، 7، 9، 11، 13، ثم المفصّل)، ويُضم صدر المصحف (الفاتحة) إلى الأول. ليست متساوية في الصفحات أو الكلمات.',
    source: 'أصله حديث أوس بن حذيفة رضي الله عنه: مسند أحمد (15733)، وورد في سنن أبي داود (1393). تنبيه: ضعّف بعض المحدّثين إسناد روايته (كالألباني وزبير علي زئي)، فراجع التخريج.',
    hadith: {
      ref: 'مسند أحمد 15733',
      text: 'عن عثمان بن عبد الله بن أوس الثقفي عن جده أوس بن حذيفة قال: كنت في الوفد الذين أتوا النبي صلى الله عليه وسلم أسلموا من ثقيف من بني مالك، أنزلنا في قبة له، فكان يختلف إلينا بين بيوته وبين المسجد، فإذا صلى العشاء الآخرة انصرف إلينا ولا نبرح حتى يحدثنا ويشتكي قريشًا ويشتكي أهل مكة، ثم يقول: لا سواء، كنا بمكة مستذلين ومستضعفين، فلما خرجنا إلى المدينة كانت سجال الحرب علينا ولنا. فمكث عنا ليلة لم يأتنا حتى طال ذلك علينا بعد العشاء، قال: قلنا: ما أمكثك عنا يا رسول الله؟ قال: «طرأ علي حزب من القرآن، فأردت أن لا أخرج حتى أقضيه». قال: فسألنا أصحاب رسول الله صلى الله عليه وسلم حين أصبحنا، قال: قلنا: كيف تحزبون القرآن؟ قالوا: نحزبه ثلاث سور، وخمس سور، وسبع سور، وتسع سور، وإحدى عشرة سورة، وثلاث عشرة سورة، وحزب المفصل من قاف حتى يختم.',
    },
    bounds: [suras(1, 4), suras(5, 9), suras(10, 16), suras(17, 25), suras(26, 36), suras(37, 49), suras(50, 114)],
  },
  { id: 'juz', name: 'ختمة جزء يوميًا', description: 'ثلاثون وردًا، كل ورد جزء كامل.', source: 'حدود الأجزاء من بيانات Tanzil الوصفية.', bounds: 'juz' },
  {
    id: 'maani29', name: 'ختمة 29 يومًا حسب مقاطع المعاني', description: 'تسعة وعشرون وردًا تنتهي عند مقاطع المعاني.', source: 'تقسيم برنامج «آية».',
    bounds: [
      [1, 1, 2, 141], [2, 142, 2, 252], [2, 253, 3, 92], [3, 93, 4, 35], [4, 36, 4, 0], suras(5), suras(6), suras(7),
      [8, 1, 9, 72], [9, 73, 10, 0], [11, 1, 12, 57], [12, 58, 14, 0], suras(15, 16), suras(17, 18), suras(19, 20), suras(21, 22),
      suras(23, 24), suras(25, 26), suras(27, 28), suras(29, 32), suras(33, 35), suras(36, 38), suras(39, 40), suras(41, 44),
      suras(45, 49), suras(50, 57), suras(58, 66), suras(67, 77), suras(78, 114),
    ],
  },
  {
    id: 'manazil24', name: 'ختمة تقسيم المنازل', description: 'أربعة وعشرون وردًا.', source: 'التقسيم المحدد في وثيقة المشروع.',
    bounds: [
      [1, 1, 2, 177], [2, 178, 2, 0], suras(3), suras(4), suras(5), suras(6), suras(7), suras(8, 9), suras(10, 11), suras(12, 14),
      suras(15, 16), suras(17, 19), suras(20, 22), suras(23, 25), suras(26, 28), suras(29, 32), suras(33, 36), suras(37, 39),
      suras(40, 43), suras(44, 49), suras(50, 56), suras(57, 66), suras(67, 77), suras(78, 114),
    ],
  },
];

/** يحوّل القالب إلى معرفات آيات، ويعيد أخطاء التحقق؛ القالب ذو الأخطاء لا يُعرض للاستخدام */
export function resolveTemplate(ds: Dataset, t: Template): { wirds: Range[]; errors: string[] } {
  const total = ds.ayahs.length;
  let wirds: Range[];
  const errors: string[] = [];
  if (t.bounds === 'juz') {
    const j = ds.divisions.juz;
    wirds = j.map((s, i) => ({ start: s, end: i + 1 < j.length ? j[i + 1]! - 1 : total }));
  } else {
    wirds = t.bounds.map(([s1, a1, s2, a2]) => {
      const x = ds.surahs[s1 - 1], y = ds.surahs[s2 - 1];
      if (!x || !y || a1 > x.ayahCount || a2 > y.ayahCount) { errors.push(`حد خارج المصحف: ${s1}:${a1} - ${s2}:${a2}`); return { start: NaN, end: NaN }; }
      return { start: globalOf(ds, s1, a1), end: globalOf(ds, s2, a2 || y.ayahCount) };
    });
  }
  return { wirds, errors: [...errors, ...validateWirds(wirds, total)] };
}
