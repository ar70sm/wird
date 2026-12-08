// طبقة تخزين خفيفة فوق IndexedDB
export type Op = { store: string; put?: unknown; del?: IDBValidKey; clear?: true };

export function openDb(name: string, version: number, stores: Record<string, string>): () => Promise<IDBDatabase> {
  let p: Promise<IDBDatabase> | null = null;
  return () => (p ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(name, version);
    r.onupgradeneeded = () => {
      for (const [s, keyPath] of Object.entries(stores))
        if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath });
    };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); p = null; }; resolve(r.result); };
    r.onerror = () => { p = null; reject(r.error); };
  }));
}
export async function getAll<T>(db: () => Promise<IDBDatabase>, store: string): Promise<T[]> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = d.transaction(store).objectStore(store).getAll();
    r.onsuccess = () => resolve(r.result as T[]);
    r.onerror = () => reject(r.error);
  });
}
/** كل العمليات في معاملة واحدة: تنجح كلها أو لا يتغير شيء */
export async function write(db: () => Promise<IDBDatabase>, ops: Op[]): Promise<void> {
  if (!ops.length) return;
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction([...new Set(ops.map(o => o.store))], 'readwrite');
    t.oncomplete = () => resolve();
    t.onabort = t.onerror = () => reject(t.error ?? new Error('تعذر الحفظ'));
    try {
      for (const o of ops) {
        const s = t.objectStore(o.store);
        if (o.clear) s.clear(); else if (o.del !== undefined) s.delete(o.del); else s.put(o.put);
      }
    } catch (e) { t.abort(); reject(e); }
  });
}
