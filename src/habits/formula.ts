import { addDays, formatGregorian, formatHijri, isDateKey } from './dates';
/**
 * معادلات التاريخ في قوالب المهام (دون تنفيذ شيفرة): Date() أو Date()+3 أو Date()-2 أو Date(2026-12-31)+10.
 * وفي النصوص تُكتب بين قوسين معقوفين: {Date()+3} أو {Date()+3:هجري} لإدراج التاريخ بجوار النص.
 */
const RE = /^\s*Date\(\s*(\d{4}-\d{2}-\d{2})?\s*\)\s*(?:([+-])\s*(\d{1,5}))?\s*$/i;
export function evalDate(expr: string, today: string): string | null {
  const t = expr.trim();
  if (isDateKey(t)) return t;
  const m = RE.exec(t);
  if (!m) return null;
  const base = m[1] ?? today;
  if (!isDateKey(base)) return null;
  return m[3] ? addDays(base, (m[2] === '-' ? -1 : 1) * Number(m[3])) : base;
}
export const isFormula = (s: string) => /^\s*Date\(/i.test(s);
/** يستبدل {Date()+N} و{Date()+N:هجري} في النص بالتاريخ المحسوب؛ ما لا يُفهم يبقى كما هو */
export function fillText(text: string, today: string): string {
  return text.replace(/\{\s*(Date\([^}:]*)(?::\s*(هجري|ميلادي))?\s*\}/gi, (all, expr: string, cal?: string) => {
    const k = evalDate(expr, today);
    return k ? (cal === 'هجري' ? formatHijri(k) : formatGregorian(k)) : all;
  });
}
