const LETTER = /[ء-يٱ-ۓ]/;
export const skeleton = (t: string) => t.replace(/[\p{M}ـۖ-ۭ]/gu, '');
/** تقسيم الآية إلى كلمات؛ علامات الوقف والأرباع المنفصلة تلحق بالكلمة المجاورة */
export function splitWords(text: string): string[] {
  const out: string[] = [];
  let pending = '';
  for (const tok of text.split(' ').filter(Boolean)) {
    if (LETTER.test(tok)) { out.push(pending + tok); pending = ''; }
    else if (out.length) out[out.length - 1] += ' ' + tok;
    else pending += tok + ' ';
  }
  return out;
}
