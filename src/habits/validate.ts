import { isDateKey } from './dates';
const int = (v: any, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
export const isSchedule = (s: any): boolean => !!s && (
  s.kind === 'daily' || s.kind === 'none' ||
  (s.kind === 'weekdays' && Array.isArray(s.days) && s.days.length > 0 && s.days.every((d: any) => int(d, 0, 6))) ||
  (s.kind === 'monthdays' && Array.isArray(s.days) && s.days.length > 0 && s.days.every((d: any) => int(d, 1, 31)) && (s.calendar === undefined || s.calendar === 'gregorian' || s.calendar === 'hijri')) ||
  (s.kind === 'interval' && int(s.every, 1, 3650)) ||
  (s.kind === 'yearly' && int(s.month, 1, 12) && int(s.day, 1, 31) && (s.calendar === 'gregorian' || s.calendar === 'hijri')) ||
  (s.kind === 'once' && isDateKey(s.date)));
