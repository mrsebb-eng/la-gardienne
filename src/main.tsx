import { createRoot } from 'react-dom/client';
import '@fontsource/nunito/latin-400.css'; import '@fontsource/nunito/latin-600.css'; import '@fontsource/nunito/latin-700.css'; import '@fontsource/nunito/latin-800.css'; import '@fontsource/yellowtail/latin-400.css';
import './styles.css';
import App from './App';
import { SPRITE } from './lib/sprite';
document.body.insertAdjacentHTML('afterbegin', SPRITE);
// Jamais affichée à l'intérieur d'un autre site (clics piégés), sauf l'aperçu Claude
const apercu = /(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(location.hostname);
if (window.top !== window && !apercu) document.getElementById('root')!.textContent = 'Ouvre La Gardienne directement, pas depuis un autre site.';
else createRoot(document.getElementById('root')!).render(<App />);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com')) {
  import('./lib/swupdate').then(m => m.initSW());
}
