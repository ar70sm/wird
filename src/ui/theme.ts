import type { ColorKey, Colors, Settings } from '../storage/repo';
type Pal = Record<'bg' | 'card' | 'ink' | 'muted' | 'line' | 'brand', string>;
const hsl = (h: number, s: number, l: number) => {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
};
/** ثيم كامل يتحكم في ألوان التطبيق كلها (الخلفية والبطاقات والنص والحدود واللون الرئيسي) لا اللون الرئيسي وحده */
const mk = (name: string, h: number, s: number, brandL: string, brandD: string) => ({
  name, light: { bg: hsl(h, s * .6, 95), card: hsl(h, s * .7, 99), ink: hsl(h, s * .5, 13), muted: hsl(h, s * .2, 38), line: hsl(h, s * .4, 86), brand: brandL } as Pal,
  dark: { bg: hsl(h, s * .45, 8), card: hsl(h, s * .4, 12), ink: hsl(h, s * .3, 92), muted: hsl(h, s * .2, 67), line: hsl(h, s * .3, 22), brand: brandD } as Pal,
});
export const PALETTES: Record<string, { name: string; light: Pal; dark: Pal }> = {
  green: mk('أخضر', 100, 22, '#3f5b35', '#9dbf7e'), teal: mk('فيروزي', 175, 30, '#0f766e', '#5eead4'),
  blue: mk('أزرق', 218, 45, '#1d4ed8', '#93c5fd'), purple: mk('بنفسجي', 262, 40, '#6d28d9', '#c4b5fd'),
  brown: mk('بني', 28, 40, '#92400e', '#fbbf24'), rose: mk('وردي', 345, 40, '#be123c', '#fda4af'),
  slate: mk('رمادي', 215, 14, '#334155', '#cbd5e1'),
  sand: { name: 'ورقي', light: { bg: '#f3ecd9', card: '#fbf6e8', ink: '#2b2418', muted: '#6b5f48', line: '#e0d5b8', brand: '#8a5a12' }, dark: { bg: '#1c1710', card: '#251f15', ink: '#efe6d0', muted: '#b7a98a', line: '#3a3122', brand: '#e0b34a' } },
  amoled: { name: 'أسود نقي', light: { bg: '#ffffff', card: '#ffffff', ink: '#000000', muted: '#555555', line: '#dddddd', brand: '#111111' }, dark: { bg: '#000000', card: '#0b0b0b', ink: '#f2f2f2', muted: '#9a9a9a', line: '#262626', brand: '#e5e5e5' } },
};
export const ACCENTS = PALETTES;
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => { const [r, g, b] = rgb(h).map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
export const onColor = (h: string) => (lum(h) > 0.4 ? '#11180e' : '#ffffff');
/** اللوحة الفعلية لوضع معيّن بعد تطبيق الاختيار والتخصيص (accent قديم بلون مخصص يُعامل كلون رئيسي) */
export function resolvePalette(s: Pick<Settings, 'accent' | 'colors'>, dark: boolean): Pal {
  const base = PALETTES[s.accent] ?? PALETTES.green!, p = { ...(dark ? base.dark : base.light) };
  if (s.accent.startsWith('#')) p.brand = dark ? '#' + rgb(s.accent).map(v => Math.round(v + (255 - v) * .45).toString(16).padStart(2, '0')).join('') : s.accent;
  const o = (dark ? s.colors.dark : s.colors.light) as Partial<Colors>;
  (['bg', 'card', 'ink', 'brand'] as ColorKey[]).forEach(k => { if (o[k]) p[k] = o[k]!; });
  return p;
}
export const resolveAccent = (accent: string, dark: boolean) => resolvePalette({ accent, colors: { light: {}, dark: {} } }, dark).brand;
export function applyTheme(s: Pick<Settings, 'theme' | 'accent' | 'colors'>, systemDark: boolean) {
  const dark = s.theme === 'dark' || (s.theme === 'system' && systemDark), p = resolvePalette(s, dark), root = document.documentElement;
  root.classList.toggle('dark', dark);
  for (const [k, v] of Object.entries(p)) root.style.setProperty(`--${k}`, v);
  root.style.setProperty('--on-brand', onColor(p.brand));
  root.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', p.bg);
}
