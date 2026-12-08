import { GREGORIAN_MONTHS, HIJRI_MONTHS } from './dates';
import type { Schedule } from './types';
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const WEEKDAYS = DAYS;
export function describeSchedule(s: Schedule): string {
  switch (s.kind) {
    case 'daily': return 'يوميًا';
    case 'weekdays': return s.days.map(d => DAYS[d]).join('، ');
    case 'monthdays': return `أيام ${s.days.join('، ')} من الشهر${s.calendar === 'hijri' ? ' الهجري' : ''}`;
    case 'interval': return `كل ${s.every} أيام`;
    case 'yearly': return `سنويًا ${s.day} ${(s.calendar === 'hijri' ? HIJRI_MONTHS : GREGORIAN_MONTHS)[s.month - 1]}${s.calendar === 'hijri' ? ' (هجري)' : ''}`;
    case 'once': return `مرة واحدة في ${s.date}`;
    case 'none': return 'بلا موعد ثابت';
  }
}
