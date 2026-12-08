import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { init } from './state/store';

createRoot(document.getElementById('root')!).render(<App />);
void init();
if ('serviceWorker' in navigator) window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
