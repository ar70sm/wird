import type { Dataset } from '../quran/types';
import { ayahAt, globalOf } from '../quran/query';

export function AyahPicker({ ds, value, onChange, label }: { ds: Dataset; value: number; onChange: (g: number) => void; label: string }) {
  const a = ayahAt(ds, value), su = ds.surahs[a.surah - 1]!;
  return <fieldset className="grid grid-cols-[1fr_6rem] gap-2"><legend className="mb-1 text-sm text-muted">{label}</legend>
    <select aria-label={`${label}: السورة`} value={a.surah} onChange={(e: any) => onChange(globalOf(ds, Number(e.target.value), 1))}>
      {ds.surahs.map(s => <option key={s.id} value={s.id}>{s.id}. {s.name}</option>)}
    </select>
    <select aria-label={`${label}: الآية`} value={a.number} onChange={(e: any) => onChange(globalOf(ds, a.surah, Number(e.target.value)))}>
      {Array.from({ length: su.ayahCount }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
    </select>
  </fieldset>;
}
