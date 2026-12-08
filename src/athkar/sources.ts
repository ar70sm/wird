import type { Collection } from './data';
import type { Pack } from './data';
import type { AthkarFile } from '../storage/repo';
export interface Source { id: string; title: string; collection: Collection }
export const BUILTIN_TITLE = 'الأذكار والأدعية';
export function sourcesOf(athkar: AthkarFile | undefined, packs: Pack[]): Source[] {
  return [...(athkar ? [{ id: 'builtin', title: BUILTIN_TITLE, collection: athkar.collection }] : []), ...packs.map(p => ({ id: p.id, title: p.name, collection: p.collections }))];
}
export const itemKey = (source: string, id: string) => `${source}|${id}`;

const plain = (t: string) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();
/** يجد المجموعة بالاسم الحرفي أو بما يطابقه دون التشكيل (لتوافق العادات المحفوظة بأسماء أقدم) */
export function findCollection(c: Collection | undefined, name: string): { name: string; list: Collection[string] } | undefined {
  if (!c) return undefined;
  if (c[name]) return { name, list: c[name]! };
  const p = plain(name), k = Object.keys(c).find(x => plain(x) === p);
  return k ? { name: k, list: c[k]! } : undefined;
}
