import { useEffect, useRef, useState, type ReactNode } from 'react';

const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', book: 'M12 6c-2-2-5-2-9-1v14c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zm0 0v14',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gear: 'M4 7h10m4 0h2M4 17h4m4 0h8M16 5v4M10 15v4', plus: 'M12 5v14M5 12h14', check: 'M5 12l5 5 9-10',
  next: 'M15 6l-6 6 6 6', prev: 'M9 6l6 6-6 6', trash: 'M4 7h16M9 7V4h6v3m-9 0l1 13h10l1-13', edit: 'M4 20h4L20 8l-4-4L4 16v4z',
  beads: 'M12 3a2 2 0 100 4 2 2 0 000-4zM6 9a2 2 0 100 4 2 2 0 000-4zM18 9a2 2 0 100 4 2 2 0 000-4zM8 16a2 2 0 100 4 2 2 0 000-4zM16 16a2 2 0 100 4 2 2 0 000-4z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01', down: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6',
  x: 'M6 6l12 12M18 6L6 18', download: 'M12 4v11m-4-4l4 4 4-4M5 20h14', upload: 'M12 15V4m-4 4l4-4 4 4M5 20h14', reset: 'M4 12a8 8 0 108-8M4 4v5h5',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, className = 'size-5' }: { name: IconName; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
const VARIANT = {
  primary: 'bg-brand text-on-brand', soft: 'bg-soft text-ink', ghost: 'text-muted hover:bg-soft', danger: 'border border-danger text-danger',
};
export function Button({ variant = 'primary', className = '', ...p }: any) {
  return <button type="button" className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 min-h-10 font-medium ${VARIANT[variant as keyof typeof VARIANT]} ${className}`} {...p} />;
}
export const LinkButton = ({ href, variant = 'primary', children }: { href: string; variant?: keyof typeof VARIANT; children: ReactNode }) => (
  <a href={href} className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 min-h-10 font-medium ${VARIANT[variant]}`}>{children}</a>
);
export const CatIcon = ({ icon, className = 'size-6' }: { icon?: string; className?: string }) =>
  !icon ? null : icon.startsWith('data:') ? <img src={icon} alt="" className={`${className} rounded object-cover`} /> : <span aria-hidden="true" className="text-lg leading-none">{icon}</span>;
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-soft p-1">
    {options.map(([v, t]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
      className={`min-h-9 flex-1 rounded-lg px-3 text-sm font-medium ${value === v ? 'bg-brand text-on-brand' : 'text-ink'}`}>{t}</button>)}
  </div>;
}
/** علامة نهاية الآية المتعارفة ۝ (U+06DD) يرسمها الخط القرآني، ويوضع رقم الآية في وسطها */
export const AyahNo = ({ n }: { n: number }) => {
  const t = n.toLocaleString('ar-EG', { useGrouping: false });
  return <span className="ayah-no" role="text" aria-label={`الآية ${n}`}><span className="ayah-ring" aria-hidden="true">{'\u06DD'}</span><span className="ayah-num" data-len={t.length >= 3 ? 3 : t.length} aria-hidden="true">{t}</span></span>;
};
export const Card = ({ children, className = '', color, style }: { children: ReactNode; className?: string; color?: string; style?: any }) =>
  <section className={`rounded-2xl border border-line bg-card p-4 ${className}`} style={color ? { borderInlineStartColor: color, borderInlineStartWidth: 5, ...style } : style}>{children}</section>;
export const Title = ({ children, action }: { children: ReactNode; action?: ReactNode }) =>
  <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{children}</h1>{action}</header>;
export const Bar = ({ value, label, partial }: { value: number; label: string; partial?: boolean }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} className="h-2 overflow-hidden rounded-full bg-soft">
    <div className="h-full rounded-full transition-[width]" style={{ width: `${value * 100}%`, background: partial ? 'var(--partial)' : 'var(--brand)' }} />
  </div>
);
/** لا تُقرَّب النسبة إلى 100 قبل الاكتمال */
export const pct = (v: number) => `${v >= 1 ? 100 : Math.floor(v * 1000) / 10}٪`;
/** زر «!» يُظهر الشرح عند الضغط بدل كتابته أسفل الحقل */
export function Tip({ children, label = 'شرح', end }: { children: ReactNode; label?: string; end?: boolean }) {
  const [open, setOpen] = useState(false);
  return <span className="relative inline-block align-middle">
    <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}
      className="grid size-5 place-items-center rounded-full border border-line bg-soft text-xs font-bold text-brand">!</button>
    {open && <span role="note" className={`absolute ${end ? 'end-0' : 'start-0'} top-6 z-30 block w-64 max-w-[80vw] rounded-xl border border-line bg-card p-3 text-sm font-normal leading-7 text-ink shadow-lg`} onClick={() => setOpen(false)}>{children}</span>}
  </span>;
}
export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) =>
  <div className="relative"><label className="block space-y-1"><span className="block text-sm text-muted">{label}{hint ? <span className="inline-block w-7" /> : null}</span>{children}</label>
    {hint && <span className="absolute end-0 top-0"><Tip end>{hint}</Tip></span>}</div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) =>
  <Card className="space-y-3 py-10 text-center"><h2 className="text-lg font-bold">{title}</h2>{children}</Card>;
export const ErrorList = ({ errors }: { errors: string[] }) => errors.length ? (
  <ul role="alert" className="space-y-1 rounded-xl border border-danger p-3 text-sm text-danger">{errors.slice(0, 8).map(e => <li key={e}>{e}</li>)}{errors.length > 8 && <li>و{errors.length - 8} أخطاء أخرى…</li>}</ul>
) : null;

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} onCancel={(e: any) => { e.preventDefault(); onClose(); }} onMouseDown={(e: any) => { if (e.target === ref.current) onClose(); }} aria-label={title}>
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">{title}</h2><Button variant="ghost" onClick={onClose} aria-label="إغلاق">✕</Button></div>
        {children}
      </div>
    </dialog>
  );
}
export function ConfirmButton({ label, title, message, confirmLabel, onConfirm, extra, variant = 'danger' }:
  { label: ReactNode; title: string; message: ReactNode; confirmLabel: string; onConfirm: () => unknown; extra?: ReactNode; variant?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant={variant} onClick={() => setOpen(true)}>{label}</Button>
    {open && <Modal title={title} onClose={() => setOpen(false)}>
      <div>{message}</div>
      <div className="flex flex-wrap justify-end gap-2">
        {extra}
        <Button variant="soft" onClick={() => setOpen(false)}>إلغاء</Button>
        <Button variant="danger" onClick={async () => { await onConfirm(); setOpen(false); }}>{confirmLabel}</Button>
      </div>
    </Modal>}
  </>;
}
