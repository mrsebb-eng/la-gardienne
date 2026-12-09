// Lien avec le petit service en ligne (worker/instagram.js) qui garde le jeton Instagram. Aucune donnée d'animal ou de maître n'y est envoyée.
import { all, put, del } from './db';
import { settings, saveSettings } from './store';
export const igConfigured = () => !!settings().instagram.service;
export const igConnected = () => !!settings().instagram.connecte && !!(settings().instagram as any).session;
export function igConnect() {
  const s = settings().instagram.service.replace(/\/$/, ''); const ret = location.href.split('#')[0] + '#/instagram';
  location.href = `${s}/auth/start?return=${encodeURIComponent(ret)}`;
}
export async function igDisconnect() {
  const ig: any = settings().instagram;
  try { await fetch(`${ig.service.replace(/\/$/, '')}/auth/logout`, { method: 'POST', headers: { Authorization: 'Bearer ' + ig.session } }); } catch { /* */ }
  for (const v of all('videos').filter(v => v.source === 'instagram')) await del('videos', v.id);
  await saveSettings({ instagram: { ...ig, connecte: false, session: '', compte: '' } });
}
async function thumbData(url: string) { try { const b = await (await fetch(url)).blob(); return await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b); }); } catch { return ''; } }
export async function igRefresh(onStep?: (p: number) => void) {
  const ig: any = settings().instagram; const base = ig.service.replace(/\/$/, '');
  const r = await fetch(`${base}/media`, { headers: { Authorization: 'Bearer ' + ig.session } });
  if (r.status === 401) { await saveSettings({ instagram: { ...ig, connecte: false } }); throw new Error('Autorisation Instagram expirée : reconnecte le compte.'); }
  if (!r.ok) throw new Error('Instagram ne répond pas, réessaie plus tard.');
  const list: any[] = (await r.json()).data || []; const existing = all('videos').filter(v => v.source === 'instagram'); let nouv = 0;
  const vids = list.filter(m => m.media_type === 'VIDEO' || m.media_product_type === 'REELS');
  for (const [i, m] of vids.entries()) {
    onStep?.((i + 1) / Math.max(1, vids.length));
    const old = existing.find(v => v.igId === m.id);
    const rec = { ...(old || {}), igId: m.id, source: 'instagram', type: m.media_product_type === 'REELS' ? 'Reel' : 'Vidéo', legende: m.caption || '', date: (m.timestamp || '').slice(0, 10), lien: m.permalink, media: m.media_url || '', thumbUrl: m.thumbnail_url || '', supprimee: false, tags: old?.tags || [] };
    if (!old) nouv++; if (!old?.thumb || old.thumbUrl !== rec.thumbUrl) (rec as any).thumb = rec.thumbUrl ? await thumbData(rec.thumbUrl) : '';
    await put('videos', rec);
  }
  for (const v of existing) if (!vids.find(m => m.id === v.igId) && !v.supprimee) await put('videos', { ...v, supprimee: true, media: '' });
  return nouv;
}
