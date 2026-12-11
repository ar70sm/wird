export interface Range { start: number; end: number }
export type KhatmahType = 'template' | 'days' | 'amount' | 'custom';
export interface Khatmah {
  id: string; name: string; type: KhatmahType; templateId?: string; startDate: string;
  wirds: Range[];
  /** آخر آية مقروءة (0 = لم تبدأ) */
  position: number;
  farthest: number;
  createdAt: string; updatedAt: string; completedAt?: string;
  /** أيام تم تجاوزها عند «البدء من جديد»: في التاريخ date تجاوز المستخدم days يومًا */
  skips?: { date: string; days: number }[];
}
export interface ReadingLog {
  id: string; khatmahId: string; at: string; date: string;
  prev: number; next: number; kind: 'complete' | 'stop' | 'rewind'; wirds: number[];
}
export const TOTAL_AYAHS = 6236;
