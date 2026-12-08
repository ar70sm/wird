import { useMemo } from 'react';
import { useStore } from '../state/store';
import { makeCtx, type Ctx } from '../habits/engine';
import { dayProgress } from '../progress/engine';

/** سياق حالة العادات: يجمع العادات والسجلات وتقدم الختمات في دالة واحدة */
export function useCtx(): Ctx {
  const s = useStore();
  return useMemo(() => makeCtx(s.habits, s.entries, (h, date) => {
    const k = s.khatmahs.find(x => x.id === h.khatmahId);
    if (!k) return null;
    if (!s.dataset) return { done: false, ratio: 0 };
    const p = dayProgress(s.dataset, k, s.logs, date);
    return p ? { done: p.done, ratio: p.ratio } : null;
  }), [s.habits, s.entries, s.khatmahs, s.logs, s.dataset]);
}
