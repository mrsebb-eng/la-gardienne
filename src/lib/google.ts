// @ts-nocheck
// Connexion Google (Google Identity Services, jeton d'accès) et appels à l'API Drive, espace caché appDataFolder.
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FICHIERS = 'https://www.googleapis.com/auth/drive.file'; // seulement les fichiers créés par l'appli : dossier visible (facultatif)
const LS_CLIENT = 'gardienne-google-client', LS_TOKEN = 'gardienne-google-token';
const ID_CLIENT_DEFAUT = '722830059030-4r9gsetfko0a7hgp10uki1koqv7hhcm9.apps.googleusercontent.com';
export const clientId = () => (localStorage.getItem(LS_CLIENT) || import.meta.env.VITE_GOOGLE_CLIENT_ID || ID_CLIENT_DEFAUT).trim();
export const setClientId = (v: string) => { if (v.trim()) localStorage.setItem(LS_CLIENT, v.trim()); else localStorage.removeItem(LS_CLIENT); tc = null; };

export class NeedAuth extends Error { constructor(m = 'Connexion Google à renouveler') { super(m); } }
let gis: Promise<void> | null = null;
function loadGIS() {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  return gis ||= new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { gis = null; ko(new Error('Impossible de joindre Google. Vérifie la connexion Internet.')); };
    document.head.appendChild(s);
  });
}
export const preload = () => { if (clientId() && navigator.onLine && localStorage.getItem('gardienne-sync-on')) loadGIS().catch(() => {}); };
export const marquer = (on: boolean) => on ? localStorage.setItem('gardienne-sync-on', '1') : localStorage.removeItem('gardienne-sync-on');

type Tok = { t: string; exp: number; fichiers?: boolean };
let tok: Tok | null = (() => { try { return JSON.parse(localStorage.getItem(LS_TOKEN) || 'null'); } catch { return null; } })();
export const hasToken = () => !!tok && tok.exp > Date.now() + 60e3;
export const dossierPermis = () => !!tok?.fichiers;
export const token = () => { if (!hasToken()) throw new NeedAuth(); return tok!.t; };
export const forgetToken = () => { tok = null; localStorage.removeItem(LS_TOKEN); };

let tc: any = null; let pending: { ok: (t: string) => void; ko: (e: Error) => void } | null = null;
// Ouvre la fenêtre Google : à appeler depuis un geste (toucher un bouton), sinon le navigateur bloque la fenêtre.
export async function signIn(hint?: string, consent = false): Promise<string> {
  if (!clientId()) throw new Error("L'identifiant Google de l'application n'est pas encore réglé.");
  if (!navigator.onLine) throw new Error('Pas de connexion Internet.');
  await loadGIS();
  const g = (window as any).google.accounts.oauth2;
  if (!tc) tc = g.initTokenClient({
    client_id: clientId(), scope: SCOPE + ' ' + FICHIERS,
    callback: (r: any) => {
      const p = pending; pending = null; if (!p) return;
      if (r.error || !r.access_token) return p.ko(new Error(r.error === 'access_denied' ? 'Accès refusé dans la fenêtre Google.' : 'Connexion Google impossible (' + (r.error_description || r.error) + ').'));
      if (!g.hasGrantedAllScopes(r, SCOPE)) return p.ko(new Error("Coche l'autorisation Google Drive dans la fenêtre Google pour que la synchronisation fonctionne."));
      tok = { t: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000, fichiers: !!g.hasGrantedAllScopes(r, FICHIERS) }; localStorage.setItem(LS_TOKEN, JSON.stringify(tok)); p.ok(tok.t);
    },
    error_callback: (e: any) => {
      const p = pending; pending = null; if (!p) return;
      p.ko(new NeedAuth(e?.type === 'popup_failed_to_open' ? 'Fenêtre Google bloquée : touche « Synchroniser » pour te reconnecter.' : e?.type === 'popup_closed' ? 'Fenêtre Google fermée avant la fin.' : 'Connexion Google interrompue.'));
    },
  });
  return new Promise((ok, ko) => { pending?.ko(new Error('Annulé')); pending = { ok, ko }; tc.requestAccessToken({ prompt: consent ? 'consent' : '', login_hint: hint || undefined }); });
}
export async function signOut() {
  const t = tok?.t; forgetToken();
  try { if (t) { await loadGIS(); (window as any).google.accounts.oauth2.revoke(t, () => {}); } } catch { /* */ }
}

// --- Drive ---
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
async function call(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + token() } });
  if (r.status === 401) { forgetToken(); throw new NeedAuth(); }
  if (r.status === 403 || r.status === 429 || r.status >= 500) {
    let m = ''; try { m = (await r.json()).error?.message || ''; } catch { /* */ }
    if (/has not been used|is disabled/i.test(m)) throw new Error("L'API Google Drive n'est pas activée dans le projet Google Cloud.");
    throw new Error('Google Drive indisponible pour le moment (' + r.status + '). Nouvel essai plus tard.');
  }
  if (!r.ok) throw new Error('Erreur Google Drive (' + r.status + ').');
  return r;
}
export type DFile = { id: string; name: string; version?: string; appProperties?: Record<string, string> };
export async function list(): Promise<DFile[]> {
  const out: DFile[] = []; let page = '';
  do {
    const u = `${API}/files?spaces=appDataFolder&pageSize=1000&fields=${encodeURIComponent('nextPageToken,files(id,name,version,appProperties)')}${page ? '&pageToken=' + page : ''}`;
    const j = await (await call(u)).json(); out.push(...(j.files || [])); page = j.nextPageToken || '';
  } while (page);
  return out;
}
export const about = async (): Promise<{ email: string; nom: string }> => { const j = await (await call(`${API}/about?fields=user(emailAddress,displayName)`)).json(); return { email: j.user?.emailAddress || '', nom: j.user?.displayName || '' }; };
// Dossier visible dans « Mon Drive »
const chercher = async (q: string): Promise<DFile[]> => (await (await call(`${API}/files?spaces=drive&pageSize=100&fields=${encodeURIComponent('files(id,name)')}&q=${encodeURIComponent(q + ' and trashed=false')}`)).json()).files || [];
export async function dossier(nom: string): Promise<string> {
  const type = 'application/vnd.google-apps.folder'; const [d] = await chercher(`mimeType='${type}' and name='${nom}'`); if (d) return d.id;
  return (await (await call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nom, mimeType: type }) })).json()).id;
}
export const dansDossier = (id: string) => chercher(`'${id}' in parents`);
// Anciennes versions d'un fichier, gardées environ 30 jours par Google Drive
export async function versions(id: string): Promise<{ id: string; modifiedTime: string; size?: string }[]> {
  const out: any[] = []; let page = '';
  do { const j = await (await call(`${API}/files/${id}/revisions?pageSize=200&fields=${encodeURIComponent('nextPageToken,revisions(id,modifiedTime,size)')}${page ? '&pageToken=' + page : ''}`)).json(); out.push(...(j.revisions || [])); page = j.nextPageToken || ''; } while (page);
  return out;
}
export async function downloadVersion(id: string, rev: string) {
  const u = `${API}/files/${id}/revisions/${rev}`; const lire = async () => new Uint8Array(await (await call(u + '?alt=media')).arrayBuffer());
  try { return await lire(); } catch (e) { if (e instanceof NeedAuth) throw e; await call(u, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"keepForever":true}' }); return lire(); }
}
export const download = async (id: string) => new Uint8Array(await (await call(`${API}/files/${id}?alt=media`)).arrayBuffer());
export async function create(name: string, body: Uint8Array | string, props?: Record<string, string>, parent = 'appDataFolder'): Promise<DFile> {
  const b = 'gardienne' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: [parent], ...(props ? { appProperties: props } : {}) });
  const blob = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/octet-stream\r\n\r\n`, body, `\r\n--${b}--`]);
  return (await call(`${UP}/files?uploadType=multipart&fields=id,name,version`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: blob })).json();
}
export const update = async (id: string, body: Uint8Array | string): Promise<DFile> =>
  (await call(`${UP}/files/${id}?uploadType=media&fields=id,name,version`, { method: 'PATCH', headers: { 'Content-Type': 'application/octet-stream' }, body })).json();
export const remove = async (id: string) => { try { await call(`${API}/files/${id}`, { method: 'DELETE' }); } catch (e: any) { if (!/\(404\)/.test(e.message)) throw e; } };
