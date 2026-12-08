import { useEffect } from 'react';
import { clearError, useStore } from '../state/store';
import { useRoute } from './router';
import { Button, Icon, type IconName } from './kit';
import { Dashboard } from './Dashboard';
import { Habits } from './Habits';
import { QuranHome } from './Quran';
import { KhatmahPage } from './Khatmah';
import { Reader } from './Reader';
import { Help } from './Help';
import { Stats } from './Stats';
import { Settings } from './Settings';
import { DataSetup } from './DataSetup';
import { AthkarPage } from './Athkar';
import { Footer } from './Footer';
import { applyTheme } from './theme';

const NAV: [string, string, IconName][] = [['', 'الرئيسية', 'home'], ['quran', 'القرآن', 'book'], ['athkar', 'الأذكار', 'beads'], ['habits', 'العادات', 'list'], ['stats', 'الإحصائيات', 'chart'], ['settings', 'الإعدادات', 'gear']];

export function App() {
  const s = useStore();
  const { parts, query } = useRoute();
  const [section = '', sub, id] = parts;
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => applyTheme(s.settings, media.matches);
    apply(); media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [s.settings.theme, s.settings.accent, s.settings.colors]);
  useEffect(() => { scrollTo(0, 0); }, [section, sub, id]);

  let page;
  if (!s.ready) page = <p className="py-20 text-center text-muted" role="status">جارٍ فتح بياناتك المحلية…</p>;
  else if (section === 'habits') page = <Habits editing={query.get('edit')} parent={query.get('parent')} lib={query.has('lib')} />;
  else if (section === 'stats') page = <Stats />;
  else if (section === 'settings') page = sub === 'help' ? <Help /> : <Settings />;
  else if (section === 'athkar') page = <AthkarPage view={sub === 'view'} query={query} />;
  else if (section === 'quran') {
    if (!s.dataset) page = <DataSetup />;
    else if (sub === 'khatmah') page = <KhatmahPage ds={s.dataset} id={id ?? ''} />;
    else if (sub === 'read') page = <Reader ds={s.dataset} khatmahId={query.get('k')} ayah={Number(query.get('a')) || 0} page={Number(query.get('p')) || 0} wird={query.has('w') ? Number(query.get('w')) : -1} />;
    else page = <QuranHome ds={s.dataset} creating={sub === 'new'} />;
  } else page = <Dashboard />;
  const wide = section === 'quran' && sub === 'read';

  return (
    <div className="min-h-dvh md:flex">
      <nav aria-label="الأقسام" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-56 md:flex-none md:border-t-0 md:border-e md:p-4">
        <div className="mb-6 hidden px-3 text-3xl font-bold text-brand md:block">وِرد</div>
        <ul className="flex md:flex-col md:gap-1">
          {NAV.map(([to, name, icon]) => (
            <li key={to} className="min-w-0 flex-1 md:flex-none">
              <a href={`#/${to}`} aria-current={section === to ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] md:flex-row md:gap-3 md:rounded-xl md:px-3 md:text-base ${section === to ? 'font-bold text-brand md:bg-soft' : 'text-muted'}`}>
                <Icon name={icon} />{name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className={`mx-auto w-full min-w-0 space-y-4 p-4 pb-24 md:p-8 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
        {s.error && <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-danger p-3 text-danger">{s.error}<Button variant="ghost" onClick={clearError}>إخفاء</Button></div>}
        {page}
        <Footer />
      </main>
    </div>
  );
}
