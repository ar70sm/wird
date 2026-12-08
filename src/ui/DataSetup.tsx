import { useState } from 'react';
import { parseLayout } from '../quran/parse';
import { buildDataset } from '../quran/bundled';
import { removeFont, removeLayout, saveDataset, saveFont, saveLayout, useStore } from '../state/store';
import { Button, Card, ErrorList, Field, Title } from './kit';

export function DataImport() {
  const [text, setText] = useState<File | null>(null);
  const [meta, setMeta] = useState<File | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true); setErrors([]);
    try {
      const [t, m] = await Promise.all([text!.text(), meta!.text()]);
      await saveDataset(await buildDataset(t, m));
    } catch (e) { setErrors([(e as Error).message]); }
    setBusy(false);
  }
  return <div className="space-y-3">
    <Field label="1) ملف النص العثماني (quran-uthmani.txt)"><input type="file" accept=".txt,text/plain" onChange={(e: any) => setText(e.target.files[0] ?? null)} /></Field>
    <Field label="2) ملف البيانات الوصفية (quran-data.xml)"><input type="file" accept=".xml,text/xml" onChange={(e: any) => setMeta(e.target.files[0] ?? null)} /></Field>
    <ErrorList errors={errors} />
    <Button disabled={!text || !meta || busy} onClick={run}>{busy ? 'جارٍ التحقق…' : 'تحقق واستيراد'}</Button>
  </div>;
}

export function DataSetup() {
  return <>
    <Title>تجهيز المصحف</Title>
    <Card className="space-y-3">
      <p className="font-bold">تعذر تحميل بيانات القرآن المضمّنة أو التحقق منها.</p>
      <p>لا يعرض التطبيق أي نص بديل. نزّل الملفين من مشروع Tanzil مرة واحدة ثم استوردهما؛ يُحفظان على جهازك ويعمل المصحف بعدها دون إنترنت.</p>
      <ol className="list-decimal space-y-1 ps-5">
        <li>من <a className="underline" href="https://tanzil.net/download" target="_blank" rel="noreferrer">tanzil.net/download</a>: اختر النص <b>Uthmani</b> والصيغة <b>Text (with aya numbers)</b>.</li>
        <li><a className="underline" href="https://tanzil.net/res/text/metadata/quran-data.xml" target="_blank" rel="noreferrer">quran-data.xml</a> (السور والصفحات والأجزاء والأرباع والمنازل).</li>
      </ol>
      <p className="text-sm text-muted">الاستخدام خاضع <a className="underline" href="https://tanzil.net/terms" target="_blank" rel="noreferrer">لشروط Tanzil</a>: لا يُغيَّر النص، ويُشار إلى المصدر. يتحقق التطبيق من العدد والترتيب والرسم، ولا يغني ذلك عن تنزيل الملف من مصدره الرسمي.</p>
      <DataImport />
    </Card>
  </>;
}

export function QuranExtras() {
  const s = useStore();
  const [errors, setErrors] = useState<string[]>([]);
  const load = (f: (file: File) => Promise<void>) => async (e: any) => {
    const input = e.target, file = input.files[0];
    if (!file) return;
    setErrors([]);
    try { await f(file); } catch (err) { setErrors([(err as Error).message || 'تعذر قراءة الملف.']); }
    input.value = '';
  };
  return <div className="space-y-4">
    <div className="space-y-2">
      <Field label="خط قرآني (ttf / otf / woff2)"><input type="file" accept=".ttf,.otf,.woff,.woff2" onChange={load(saveFont)} /></Field>
      <p className="text-sm text-muted">{s.fontName ? `الخط المستخدم: ${s.fontName}` : 'لم يُضف خط قرآني؛ قد لا تظهر بعض العلامات بدقة. المقترح: Amiri Quran (رخصة OFL). وإن استخدمت خطوط مجمع الملك فهد فراجع ترخيصها وتوافقها مع ترميز Tanzil.'}</p>
      {s.fontName && <Button variant="soft" onClick={removeFont}>إزالة الخط</Button>}
    </div>
    {s.dataset && <div className="space-y-2">
      <Field label="تخطيط أسطر مصحف المدينة (اختياري)"><input type="file" accept=".json" onChange={load(async f => saveLayout(parseLayout(await f.text(), s.dataset!)))} /></Field>
      <p className="text-sm text-muted">{s.layout ? `${s.layout.goodPages.length} صفحة مطابقة من 604 · ${s.layout.source}` : 'يُنتج الملف بالسكربت scripts/fetch-layout.mjs من Quran Foundation. دونه يُعرض النص مقسمًا بالصفحات فقط.'}</p>
      {s.layout && <Button variant="soft" onClick={removeLayout}>إزالة ملف التخطيط</Button>}
    </div>}
    <ErrorList errors={errors} />
  </div>;
}
