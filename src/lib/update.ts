import { igConnected, igRefresh } from './instagram';
import { saveSettings } from './store';
export async function mettreAJour(onProgress: (p: number, t: string) => void): Promise<string> {
  if (!navigator.onLine) throw new Error('Pas de connexion, réessayez plus tard.');
  onProgress(.1, 'Recherche d’une nouvelle version de l’application…');
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch { /* */ }
  let msg = '';
  if (igConnected()) { onProgress(.25, 'Vidéos Instagram…'); const n = await igRefresh(p => onProgress(.25 + p * .65, 'Vidéos Instagram…')); msg = n ? `${n} nouvelle${n > 1 ? 's' : ''} vidéo${n > 1 ? 's' : ''}` : 'Aucune nouvelle vidéo'; }
  else msg = 'Instagram non connecté';
  onProgress(1, 'Terminé'); await saveSettings({ derniereMAJ: new Date().toISOString() });
  return msg;
}
