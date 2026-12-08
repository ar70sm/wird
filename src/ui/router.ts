import { useSyncExternalStore } from 'react';
// توجيه بالـ hash يعمل دون خادم ومن أي مسار
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(query) };
}
export const go = (to: string) => { location.hash = to; };
