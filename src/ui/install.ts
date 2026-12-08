import { useSyncExternalStore } from 'react';
// يُلتقط حدث التثبيت مبكرًا لأن المتصفح يطلقه مرة واحدة
let deferred: any = null;
let installed = typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; installed = true; emit(); });
}
const snap = () => `${!!deferred}|${installed}`;
export function useInstall() {
  useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, snap);
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return {
    installed, canPrompt: !!deferred, ios,
    prompt: async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; emit(); },
  };
}
