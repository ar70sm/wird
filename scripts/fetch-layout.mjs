#!/usr/bin/env node
// يجلب صفحة وسطر كل كلمة من Quran Foundation مرة واحدة، ويكتب ملفًا محليًا يُستورد من الإعدادات.
// QF_CLIENT_ID=... QF_AUTH_TOKEN=... node scripts/fetch-layout.mjs [out.json]
import { writeFile } from 'node:fs/promises';
const { QF_CLIENT_ID, QF_AUTH_TOKEN, QF_BASE = 'https://apis.quran.foundation/content/api/v4', QF_MUSHAF = '2' } = process.env;
if (!QF_CLIENT_ID || !QF_AUTH_TOKEN) { console.error('اضبط QF_CLIENT_ID و QF_AUTH_TOKEN (من https://api-docs.quran.foundation/).'); process.exit(1); }
const words = [];
for (let page = 1; page <= 604; page++) {
  for (let n = 1; n; ) {
    const url = `${QF_BASE}/verses/by_page/${page}?words=true&word_fields=page_number,line_number&mushaf=${QF_MUSHAF}&per_page=50&page=${n}`;
    const r = await fetch(url, { headers: { 'x-client-id': QF_CLIENT_ID, 'x-auth-token': QF_AUTH_TOKEN } });
    if (!r.ok) { console.error(`الصفحة ${page}: HTTP ${r.status}`); process.exit(1); }
    const body = await r.json();
    for (const v of body.verses) {
      const [s, a] = v.verse_key.split(':').map(Number);
      for (const w of v.words) if (w.char_type_name === 'word') words.push([s, a, w.position, w.page_number, w.line_number]);
    }
    n = body.pagination?.next_page ?? 0;
  }
  process.stdout.write(`\r${page}/604`);
}
const out = process.argv[2] ?? 'madinah-layout.json';
await writeFile(out, JSON.stringify({ format: 'wird-layout-v1', source: `Quran Foundation API, mushaf=${QF_MUSHAF}, ${new Date().toISOString()}`, words }));
console.log(`\nكُتب ${words.length} كلمة في ${out}`);
