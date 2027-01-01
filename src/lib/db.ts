// Base locale chiffrée : IndexedDB + AES-GCM. Tout est déchiffré en mémoire après le mot de passe.
import { kek, newDataKey, wrap, unwrap, encJSON, encBytes, decBytes, rand, ITER, enc, dec, b64, unb64 } from './crypto';
import { nouveauCode, normCode } from './mdp';
export const SCHEMA = 1;
type Enc = { iv: Uint8Array; ct: Uint8Array };
let idb: IDBDatabase | null = null;
export let memoire = false; // aperçu sans stockage (navigateur qui refuse IndexedDB)
let IDB: IDBFactory | null = null;
export class StockageIllisible extends Error { constructor() { super('Le stockage du téléphone ne répond pas. Tes données ne sont pas effacées : ferme l’application et rouvre-la.'); } }
const estApercu = () => typeof location !== 'undefined' && /(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(location.hostname);
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
async function factory(): Promise<IDBFactory> {
  if (IDB) return IDB;
  if (!estApercu()) { // appli réelle : jamais de repli en mémoire, sinon elle paraîtrait vide et tout ce qu'on y note serait perdu
    if (typeof indexedDB === 'undefined') throw new StockageIllisible();
    return IDB = indexedDB;
  }
  try { const t = indexedDB.open('gardienne-test'); await new Promise((ok, ko) => { t.onsuccess = ok; t.onerror = ko; }); IDB = indexedDB; }
  catch { const m: any = await import('fake-indexeddb'); IDB = m.indexedDB; memoire = true; }
  return IDB!;
}
async function open(): Promise<IDBDatabase> {
  if (idb) return idb; const f = await factory();
  for (let i = 0; ; i++) { try { return await ouvrir(f); } catch (e) { if (i >= 3) { console.error(e); throw new StockageIllisible(); } await pause(150 * (i + 1)); } }
}
function ouvrir(f: IDBFactory): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = f.open('gardienne', 1);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['meta', 'recs', 'blobs']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
    r.onsuccess = () => { const d = idb = r.result; const perdu = () => { if (idb === d) idb = null; }; d.onclose = perdu; d.onversionchange = () => { d.close(); perdu(); }; res(d); }; r.onerror = () => rej(r.error);
  });
}
function tx<T = any>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  return multi([store], mode, t => fn(t.objectStore(store)));
}
// Une seule transaction : tout est écrit, ou rien. Si Android a fermé la base en arrière-plan, on la rouvre une fois.
async function multi<T = any>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest | void): Promise<T> {
  let d = await open(), t: IDBTransaction;
  try { t = d.transaction(stores, mode); } catch { idb = null; d = await open(); t = d.transaction(stores, mode); }
  return new Promise((res, rej) => {
    let r: IDBRequest | undefined; try { r = fn(t) as IDBRequest | undefined; } catch (e) { try { t.abort(); } catch { /* */ } return rej(e); }
    t.oncomplete = () => res(r ? r.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
// Écriture ratée (mémoire pleine, stockage coupé) : signalée à l'écran jusqu'à la prochaine écriture réussie
export let ecritureRatee = false;
async function ecrire<T>(p: Promise<T>): Promise<T> {
  try { const r = await p; if (ecritureRatee) { ecritureRatee = false; notify(); } return r; }
  catch (e) { console.error(e); ecritureRatee = true; notify(); throw new Error('Enregistrement impossible : le téléphone n’a pas pu écrire les données. Libère de la place, puis réessaie.'); }
}
const metaGet = (k: string) => tx('meta', 'readonly', s => s.get(k));
const metaSet = (k: string, v: any) => tx('meta', 'readwrite', s => { s.put(v, k); });
async function allEntries(store: string): Promise<[string, any][]> {
  const d = await open();
  return new Promise((res, rej) => {
    const out: [string, any][] = []; const r = d.transaction(store).objectStore(store).openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key as string, c.value]); c.continue(); } else res(out); }; r.onerror = () => rej(r.error);
  });
}

let key: CryptoKey | null = null;
export const data: Record<string, Record<string, any>> = {};
const listeners = new Set<() => void>();
export let version = 0;
const notify = () => { version++; listeners.forEach(l => l()); };
// Synchronisation : suivi des modifications locales et des suppressions (pierres tombales)
const changeListeners = new Set<() => void>();
export const onLocalChange = (l: () => void) => { changeListeners.add(l); return () => { changeListeners.delete(l); }; };
const changed = () => changeListeners.forEach(l => l());
export let tomb: Record<string, string> = {};
async function addTomb(k: string) { tomb[k] = new Date().toISOString(); await metaSet('tomb', tomb); }
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

// Double de la clé chiffrée, dans une base à part : si l'original disparaît, les fiches restent lisibles avec le mot de passe
async function surCle<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const f = await factory();
  const d = await new Promise<IDBDatabase>((ok, ko) => { const r = f.open('gardienne-cle', 1); r.onupgradeneeded = () => { r.result.createObjectStore('cle'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  try { return await new Promise<T>((ok, ko) => { const t = d.transaction('cle', mode); const r = fn(t.objectStore('cle')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ko(t.error); }); } finally { d.close(); }
}
const doublerCle = async (a: any) => { try { await surCle('readwrite', s => s.put(a, 'auth')); } catch (e) { console.error('double de la clé', e); } };
export class CleManquante extends Error { constructor() { super('Des fiches existent sur cet appareil, mais la clé qui les ouvre a disparu.'); } }
export async function hasPassword() {
  if (await metaGet('auth')) return true;
  let a: any = null; try { a = await surCle('readonly', s => s.get('auth')); } catch (e) { console.error('double de la clé', e); }
  if (a) { await metaSet('auth', a); return true; }
  if (await tx<number>('recs', 'readonly', s => s.count())) throw new CleManquante(); // surtout pas « nouvelle appli »
  return false;
}
export const isReadonly = async () => !!(await metaGet('readonly'));
export let readonly = false;
export class LectureSeule extends Error { constructor() { super('Cet appareil est en lecture seule : rien n’a été modifié.'); } }
const modifiable = () => { if (readonly) throw new LectureSeule(); };
export async function setReadonly(v: boolean) { const avant = readonly; readonly = v; await metaSet('readonly', v); if (v !== avant) await noter(v ? 'lecture-on' : 'lecture-off'); notify(); }
// Demande au téléphone de ne jamais effacer ces données pour faire de la place. Redemandé à chaque ouverture : un refus au début peut devenir un accord.
export let persistant: boolean | null = null;
export async function demanderPersistance() {
  try { const s: any = navigator.storage; persistant = s?.persisted ? (await s.persisted()) || !!(await s.persist()) : null; } catch { persistant = null; }
  notify(); return persistant;
}
// --- Clé des fiches, mot de passe et code de récupération ---
// auth = { salt, iter, w : clé protégée par le mot de passe, rec : la même protégée par le code, anciennes : clés d'avant, protégées par la clé actuelle, refaire }
type Cle = { salt: Uint8Array; iter: number; w: Enc }; type Auth = Cle & { rec?: Cle & { code: Enc }; anciennes?: Enc[]; refaire?: boolean };
let anciennes: CryptoKey[] = [];
export let aCode = false; // un code de récupération existe
export const canal = typeof document !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('gardienne-cle') : null; // prévient les autres fenêtres ouvertes
async function lireOctets(v: Enc): Promise<Uint8Array> {
  try { return await decBytes(key!, v); } catch (e) { for (const k of anciennes) { try { return await decBytes(k, v); } catch { /* clé suivante */ } } throw e; }
}
const lireJSON = async (v: Enc) => JSON.parse(dec.decode(await lireOctets(v)));
const proteger = async (secret: string, dk: CryptoKey): Promise<Cle> => { const salt = rand(16); return { salt, iter: ITER, w: await wrap(dk, await kek(secret, salt)) }; };
const ecrireAuth = async (a: Auth) => { await ecrire(metaSet('auth', a)); await doublerCle(a); aCode = !!a.rec; };
async function installer(a: Auth, dk: CryptoKey) {
  const l: CryptoKey[] = []; for (const e of a.anciennes || []) { try { l.push(await crypto.subtle.importKey('raw', await decBytes(dk, e), 'AES-GCM', true, ['encrypt', 'decrypt'])); } catch { /* */ } }
  key = dk; anciennes = l; aCode = !!a.rec; await doublerCle(a); await loadAll(); await lireBrouillons(); if (a.refaire) rechiffrer().catch(e => console.error('rechiffrement', e));
}
export async function createPassword(pw: string) {
  if (await metaGet('auth')) throw new Error('Des données existent déjà sur cet appareil. Ferme l’application et rouvre-la pour entrer ton mot de passe.');
  const dk = await newDataKey(); const a = await proteger(pw, dk);
  await metaSet('auth', a); await metaSet('schema', SCHEMA); await installer(a, dk); await noter('creation');
}
export async function unlock(pw: string) {
  const a: Auth = await metaGet('auth'); const k = await kek(pw, a.salt, a.iter); let dk: CryptoKey;
  try { dk = await unwrap(a.w, k); } catch { throw new Error('Mot de passe incorrect'); }
  await installer(a, dk); return true;
}
export async function verifier(pw: string) { const a: Auth = await metaGet('auth'); try { await unwrap(a.w, await kek(pw, a.salt, a.iter)); return true; } catch { return false; } }
// Nouveau mot de passe = nouvelle clé : l'ancien mot de passe, même avec une vieille copie de la clé, n'ouvre plus les fiches.
async function tourner(a: Auth, pw: string) {
  const dk = await newDataKey(); const n: Auth = { ...await proteger(pw, dk), refaire: true };
  n.anciennes = await Promise.all([key!, ...anciennes].map(async k => encBytes(dk, await crypto.subtle.exportKey('raw', k))));
  if (a.rec) { const code = dec.decode(await lireOctets(a.rec.code)); n.rec = { ...await proteger(code, dk), code: await encBytes(dk, enc.encode(code)) }; }
  await ecrireAuth(n); anciennes = [key!, ...anciennes]; key = dk; canal?.postMessage(1);
  Promise.resolve(refaisant).then(rechiffrer).catch(e => console.error('rechiffrement', e)); // en arrière-plan, repris à la prochaine ouverture si interrompu
}
export async function changePassword(oldPw: string, pw: string) {
  if (!(await verifier(oldPw))) throw new Error('Ancien mot de passe incorrect');
  await tourner(await metaGet('auth'), pw); await noter('mdp');
}
export const codePossible = async () => !!(await metaGet('auth'))?.rec;
export async function creerCode() {
  const code = nouveauCode(), c = normCode(code); const a: Auth = await metaGet('auth');
  await ecrireAuth({ ...a, rec: { ...await proteger(c, key!), code: await encBytes(key!, enc.encode(c)) } }); await noter('code'); notify(); return code;
}
export async function ouvrirAvecCode(code: string, pw: string) {
  const a: Auth = await metaGet('auth'); if (!a?.rec) throw new Error('Aucun code de récupération n’a été créé sur cet appareil.'); let dk: CryptoKey;
  try { dk = await unwrap(a.rec.w, await kek(normCode(code), a.rec.salt, a.rec.iter)); } catch { throw new Error('Code de récupération incorrect.'); }
  await installer(a, dk); await tourner(a, pw); await noter('code-utilise');
}
// Repasse tout ce qui est encore sous une ancienne clé. Les anciennes clés restent gardées (protégées par la nouvelle) : une coupure ne fait rien perdre.
let refaisant: Promise<void> | null = null;
export const rechiffrer = (): Promise<void> => refaisant ||= (async () => {
  const k = key!; const meme = (x: any, y: any) => x?.iv && String(x.iv) === String(y.iv);
  const neuf = async (v: Enc) => { try { await decBytes(k, v); return null; } catch { /* ancienne clé */ } try { return await encBytes(k, await lireOctets(v)); } catch { return null; } }; // illisible : laissé tel quel
  for (const st of ['recs', 'blobs']) for (const id of await tx<IDBValidKey[]>(st, 'readonly', s => s.getAllKeys())) {
    if (key !== k) return; const v = await tx(st, 'readonly', s => s.get(id)); const e = v && await neuf(v); if (!e) continue;
    await tx(st, 'readwrite', s => { const r = s.get(id); r.onsuccess = () => { if (meme(r.result, v)) s.put({ ...r.result, ...e }, id); }; }); // modifié ou supprimé entre-temps : ne rien écraser
  }
  for (const c of await copies()) { const e = await neuf(c.e); if (e) await surCopies('readwrite', s => { const r = s.get(c.id); r.onsuccess = () => { if (r.result) s.put({ ...c, e }, c.id); }; }); }
  const sy = await metaGet('sync'); if (sy) for (const p of ['k', 'em']) { const e = sy[p] && await neuf(sy[p]); if (e) await tx('meta', 'readwrite', s => { const r = s.get('sync'); r.onsuccess = () => { if (meme(r.result?.[p], sy[p])) s.put({ ...r.result, [p]: e }, 'sync'); }; }); }
  if (key !== k) return; let fini: any = null; // lecture et écriture ensemble : un mot de passe ou un code changé à cet instant n'est jamais annulé
  const vu = await metaGet('auth'); await tx('meta', 'readwrite', s => { const r = s.get('auth'); r.onsuccess = () => { if (r.result?.refaire && String(r.result.salt) === String(vu?.salt) && key === k) s.put(fini = { ...r.result, refaire: false }, 'auth'); }; });
  if (fini) await doublerCle(await metaGet('auth'));
})().finally(() => { refaisant = null; });
// --- Journal des actions sensibles : date, appareil, action et nombre de fiches. Jamais de nom. Partagé par la synchro, gardé 12 mois. ---
export const APPAREILS = ['Téléphone', 'Tablette', 'Autre appareil'];
export let appareil = APPAREILS[0];
export async function nommerAppareil(n: string) { appareil = n; await metaSet('appareil', n); notify(); }
const devine = () => typeof screen !== 'undefined' && Math.min(screen.width, screen.height) >= 600 ? APPAREILS[1] : APPAREILS[0];
let derniere: { id: string; t: number } | null = null;
export async function noter(type: string, n: Record<string, number> = {}, texte = '') {
  if (!key) return;
  try {
    const d = derniere && type === 'suppression' && Date.now() - derniere.t < 5000 ? data.actions?.[derniere.id] : null; const now = new Date().toISOString(); // suppressions d'affilée : une seule ligne
    const som = { ...(d?.n || {}) }; for (const c in n) som[c] = (som[c] || 0) + n[c];
    const r = { id: d?.id || uid(), created: d?.created || now, updated: now, type, n: som, texte, appareil }; await putRaw('actions', r);
    derniere = type === 'suppression' ? { id: r.id, t: Date.now() } : null;
  } catch (e) { console.error('journal', e); }
}
export async function purgerJournal(jours = 365) { const lim = new Date(Date.now() - jours * 864e5).toISOString(); for (const a of all('actions')) if (a.updated < lim) { await delRaw('actions', a.id); await addTomb('actions/' + a.id); } }
const compter = (d: any) => Object.fromEntries(FICHES.map(c => [c, Object.keys(d?.[c] || {}).length]).filter(x => x[1]));
// --- Brouillons : survivent à un rechargement de la page (appareil photo), chiffrés ---
const brouillons: Record<string, any> = {}, BR = 'brouillon-'; let filBr: Promise<any> = Promise.resolve();
export const lireBrouillon = (k: string) => brouillons[k];
export function ecrireBrouillon(k: string, o: any) {
  brouillons[k] = o; const cle = key!; // dans l'ordre : la dernière saisie gagne
  return filBr = filBr.then(async () => { if (brouillons[k] !== o) return; const e = await encJSON(cle, o); if (brouillons[k] === o) sessionStorage.setItem(BR + k, JSON.stringify({ iv: b64(e.iv), ct: b64(e.ct) })); }).catch(() => { /* pas de place : brouillon en mémoire seulement */ });
}
export function oublierBrouillon(k: string) { delete brouillons[k]; try { sessionStorage.removeItem(BR + k); } catch { /* */ } }
async function lireBrouillons() {
  if (typeof sessionStorage === 'undefined') return;
  for (const c of Object.keys(sessionStorage).filter(x => x.startsWith(BR))) {
    try { const j = JSON.parse(sessionStorage.getItem(c)!); const k = c.slice(BR.length); if (j.ct) brouillons[k] = await lireJSON({ iv: unb64(j.iv), ct: unb64(j.ct) }); else await ecrireBrouillon(k, j); } catch { sessionStorage.removeItem(c); } // ancien brouillon en clair : chiffré
  }
}
export const lock = () => { key = null; for (const c in data) delete data[c]; };
export let illisibles = 0; // fiches abîmées, ignorées au chargement
async function loadAll() {
  readonly = !!(await metaGet('readonly'));
  tomb = (await metaGet('tomb')) || {}; appareil = (await metaGet('appareil')) || devine();
  const lu: typeof data = {}; let ko = 0;
  for (const [k, v] of await allEntries('recs')) {
    const i = k.indexOf('/'); const c = k.slice(0, i); const id = k.slice(i + 1);
    try { (lu[c] ||= {})[id] = await lireJSON(v as Enc); } catch { ko++; } // laissée en place, jamais effacée
  }
  illisibles = ko; for (const c in data) delete data[c]; Object.assign(data, lu);
  notify();
}
export const uid = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(rand(16), b => b.toString(16).padStart(2, '0')).join('');
export const all = <T = any>(c: string): T[] => Object.values(data[c] || {}) as T[];
export const get = <T = any>(c: string, id?: string): T | undefined => id ? (data[c]?.[id] as T) : undefined;
export async function put(c: string, o: any): Promise<any> {
  if (c !== 'notifState') modifiable();
  const now = new Date().toISOString(); const rec: any = { ...o, id: o.id || uid(), updated: now }; rec.created ||= now;
  const e = await encJSON(key!, rec); await ecrire(tx('recs', 'readwrite', s => { s.put(e, `${c}/${rec.id}`); }));
  (data[c] ||= {})[rec.id] = rec; notify(); // à l'écran seulement une fois écrit
  changed(); return rec;
}
// Enregistrement tel quel (horodatage conservé) : valeurs par défaut et synchronisation
export async function putRaw(c: string, rec: any, silent = true) {
  const e = await encJSON(key!, rec); await ecrire(tx('recs', 'readwrite', s => { s.put(e, `${c}/${rec.id}`); }));
  (data[c] ||= {})[rec.id] = rec; notify();
  if (!silent) changed();
}
export async function del(c: string, id: string) {
  modifiable();
  if (data[c]) delete data[c][id]; notify(); await tx('recs', 'readwrite', s => { s.delete(`${c}/${id}`); });
  await addTomb(`${c}/${id}`); if (FICHES.includes(c)) await noter('suppression', { [c]: 1 }); changed();
}
export async function delRaw(c: string, id: string) { if (data[c]) delete data[c][id]; notify(); await tx('recs', 'readwrite', s => { s.delete(`${c}/${id}`); }); }
export async function setTomb(t: Record<string, string>) { tomb = t; await metaSet('tomb', tomb); }
// Fichiers (photos, PDF, signatures)
const urlCache: Record<string, string> = {};
export async function putBlob(b: Blob, id = uid()) {
  modifiable();
  const e = await encBytes(key!, await b.arrayBuffer()); await ecrire(tx('blobs', 'readwrite', s => { s.put({ ...e, type: b.type }, id); }));
  urlCache[id] = URL.createObjectURL(b); changed(); return id;
}
export const blobIds = async () => (await allEntries('blobs')).map(([k]) => k);
export async function getBlobBytes(id: string) { const v = await tx('blobs', 'readonly', s => s.get(id)); return v ? { type: v.type as string, bytes: await lireOctets(v) } : null; }
export async function putBlobRaw(id: string, type: string, bytes: Uint8Array) { const e = await encBytes(key!, bytes); await tx('blobs', 'readwrite', s => { s.put({ ...e, type }, id); }); notify(); }
export async function delBlobRaw(id: string) { delete urlCache[id]; await tx('blobs', 'readwrite', s => { s.delete(id); }); }
export async function getBlob(id: string): Promise<Blob | null> {
  const v = await tx('blobs', 'readonly', s => s.get(id)); if (!v) return null;
  return new Blob([await lireOctets(v) as any], { type: v.type });
}
export async function blobURL(id?: string) { if (!id) return ''; if (urlCache[id]) return urlCache[id]; const b = await getBlob(id); return b ? (urlCache[id] = URL.createObjectURL(b)) : ''; }
export async function delBlob(id?: string) { if (!id) return; modifiable(); delete urlCache[id]; await tx('blobs', 'readwrite', s => { s.delete(id); }); await addTomb('_blob/' + id); changed(); }
// Réglages de synchronisation : la clé de synchro est stockée chiffrée par la clé de l'appareil
export async function getSync(): Promise<{ email: string; raw: Uint8Array; remoteVersion?: string; last?: string; dirty?: boolean; head?: any } | null> {
  const v = await metaGet('sync'); if (!v || !key) return null;
  return { ...v, email: v.em ? await lireJSON(v.em) : v.email || '', raw: await lireOctets(v.k) };
}
export async function setSync(p: { email?: string; raw?: Uint8Array; remoteVersion?: string; last?: string; dirty?: boolean; head?: any } | null) {
  if (!p) return metaSet('sync', null);
  const cur = (await metaGet('sync')) || {}; const { raw, email, ...rest } = p; const em = email ?? cur.email; delete cur.email; // adresse chiffrée, y compris celle notée en clair par les versions d'avant
  await metaSet('sync', { ...cur, ...rest, ...(em ? { em: await encJSON(key!, em) } : {}), ...(raw ? { k: await encBytes(key!, raw) } : {}) });
}
// Dossier visible du téléphone, et de quoi fabriquer un fichier lisible avec le mot de passe de l'appli
export const getDossier = () => metaGet('dossier'); export const setDossier = (d: any) => metaSet('dossier', d);
export async function pourFichier() { if (!key) throw new Error('Application verrouillée.'); return { cle: key, auth: await metaGet('auth') }; }
export const syncConfigured = async () => !!(await metaGet('sync'));
// Sauvegarde : tout en clair (déchiffré) pour réchiffrage par le mot de passe d'export
export async function dumpAll() {
  const blobs: Record<string, { type: string; bytes: Uint8Array }> = {};
  for (const [id, v] of await allEntries('blobs')) blobs[id] = { type: v.type, bytes: await lireOctets(v) };
  return { schema: SCHEMA, data: JSON.parse(JSON.stringify(data)), blobs };
}
export const PERTE = 5; // nombre de fiches disparues à partir duquel on demande confirmation
type Etat = { data: Record<string, Record<string, any>>; blobs?: Record<string, { type: string; bytes: Uint8Array }> };
const FICHES = ['animaux', 'maitres', 'resas', 'decomptes', 'paiements', 'depenses', 'journal'];
export const nbFiches = (d: Etat['data']) => FICHES.reduce((n, c) => n + Object.keys(d?.[c] || {}).length, 0);
// Remplace toutes les fiches d'un coup : chiffrement d'abord, puis une seule transaction. Une coupure laisse les données d'avant intactes.
// Sans « blobs » (copie automatique), les photos présentes sont gardées.
export async function replaceAll(d0: Etat) {
  modifiable();
  const d = renommerPhotos(d0); for (const c of ['cles', 'actions']) if (data[c]) d.data = { ...d.data, [c]: { ...d.data[c], ...data[c] } }; // anciennes clés de synchro et journal : jamais perdus
  if (!nbFiches(d.data) && nbFiches(data)) throw new Error('Cette sauvegarde est vide : tes données actuelles sont gardées.');
  const now = new Date().toISOString(); const t = { ...tomb };
  for (const c in data) for (const id in data[c]) if (!d.data[c]?.[id]) t[`${c}/${id}`] = now; // supprimé aussi sur les autres appareils
  const recs: [string, Enc][] = [], blobs: [string, any][] = [];
  // Horodatées maintenant : la restauration l'emporte sur les autres appareils et sur d'anciennes suppressions
  for (const c in d.data) for (const id in d.data[c]) { recs.push([`${c}/${id}`, await encJSON(key!, { ...d.data[c][id], updated: now })]); delete t[`${c}/${id}`]; }
  for (const id in d.blobs || {}) { blobs.push([id, { ...await encBytes(key!, d.blobs![id].bytes), type: d.blobs![id].type }]); }
  await ecrire(multi(['recs', 'blobs', 'meta'], 'readwrite', x => {
    const r = x.objectStore('recs'), b = x.objectStore('blobs'); r.clear(); if (d.blobs) b.clear();
    for (const [k, v] of recs) r.put(v, k); for (const [k, v] of blobs) b.put(v, k); x.objectStore('meta').put(t, 'tomb');
  }));
  for (const id in urlCache) delete urlCache[id];
  await loadAll(); changed();
}
// Une photo supprimée puis restaurée reçoit un nouvel identifiant : l'ancien reste marqué « supprimé » sur les autres appareils
function renommerPhotos(d: Etat): Etat {
  const morts = Object.keys(d.blobs || {}).filter(id => tomb['_blob/' + id]); if (!morts.length) return d;
  let t = JSON.stringify(d.data); const blobs = { ...d.blobs! }; for (const id of morts) { const n = uid(); t = t.split(JSON.stringify(id)).join(JSON.stringify(n)); blobs[n] = blobs[id]; delete blobs[id]; }
  return { data: JSON.parse(t), blobs };
}
// Ajoute une sauvegarde aux données actuelles sans rien enlever : les fiches absentes reviennent (même supprimées), sinon la version la plus récente gagne
export async function completer(d0: Etat) {
  modifiable();
  const d = renommerPhotos(d0); const now = new Date().toISOString(), t = { ...tomb }; const recs: [string, Enc][] = [], blobs: [string, any][] = []; const la = new Set(await blobIds());
  for (const c in d.data) for (const id in d.data[c]) {
    const ici = data[c]?.[id], r = d.data[c][id]; const k = `${c}/${id}`;
    if (!ici) { recs.push([k, await encJSON(key!, t[k] ? { ...r, updated: now } : r)]); delete t[k]; }
    else if ((r.updated || '') > (ici.updated || '')) recs.push([k, await encJSON(key!, r)]);
  }
  for (const id in d.blobs || {}) if (!la.has(id)) blobs.push([id, { ...await encBytes(key!, d.blobs![id].bytes), type: d.blobs![id].type }]);
  await ecrire(multi(['recs', 'blobs', 'meta'], 'readwrite', x => { for (const [k, v] of recs) x.objectStore('recs').put(v, k); for (const [k, v] of blobs) x.objectStore('blobs').put(v, k); x.objectStore('meta').put(t, 'tomb'); }));
  await loadAll(); changed(); return recs.length;
}
// --- Copies automatiques (une par jour, les 15 dernières gardées) : base séparée, chiffrées par la même clé, sans les photos ---
const JOURS = 15, AVANT = 3;
// Copies à effacer parmi une liste datée
export const enTrop = <T>(l: T[], date: (x: T) => string): T[] => [...l].sort((a, b) => date(b).localeCompare(date(a))).slice(JOURS);
async function baseCopies(): Promise<IDBDatabase> {
  const f = await factory();
  return new Promise((ok, ko) => { const r = f.open('gardienne-copies', 1); r.onupgradeneeded = () => { r.result.createObjectStore('copies'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
}
async function surCopies<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const d = await baseCopies();
  try { return await new Promise((ok, ko) => { const t = d.transaction('copies', mode); const r = fn(t.objectStore('copies')) as any; t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ko(t.error); }); } finally { d.close(); }
}
export type Copie = { id: string; date: string; motif: string; n: { animaux: number; maitres: number; resas: number }; total: number; e: Enc; alerte?: string };
export type Chute = { copie: Copie; avant: number; apres: number; grave: boolean } | null;
export let chute: Chute = null; // des fiches ont disparu depuis la copie de référence. Plus de la moitié (grave) : plus aucune nouvelle copie tant qu'elle n'a pas répondu
export const jour = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const copies = async () => (await surCopies<Copie[]>('readonly', s => s.getAll())).sort((a, b) => b.date.localeCompare(a.date));
export async function copier(motif = 'auto', accepter = false) {
  if (!key) return; let alerte: string | undefined; const l = await copies(); const date = new Date().toISOString(); const total = nbFiches(data);
  if (motif === 'auto') {
    const der = l.find(c => c.motif === 'auto');
    const ref = der?.alerte ? l.find(x => x.id === der.alerte) || der : der; // l'alerte reste jusqu'à sa réponse, même après de nouvelles copies
    const grave = !!ref && ref.total >= 4 && total < ref.total / 2;
    const c: Chute = !accepter && ref && (grave || ref.total - total >= PERTE) ? { copie: ref, avant: ref.total, apres: total, grave } : null; alerte = c?.copie.id;
    if (!!c !== !!chute || c?.apres !== chute?.apres) { chute = c; notify(); }
    if (c?.grave || (!accepter && der && jour(new Date(der.date)) === jour())) return;
  }
  if (!total) return; // jamais de copie vide à la place d'une bonne
  const n = (c: string) => Object.keys(data[c] || {}).length; const id = uid();
  const c: Copie = { id, date, motif, n: { animaux: n('animaux'), maitres: n('maitres'), resas: n('resas') }, total, e: await encJSON(key, data), ...(alerte ? { alerte } : {}) };
  const meme = [c, ...l.filter(x => x.motif === motif)]; const trop = (motif === 'auto' ? enTrop(meme, x => x.date) : meme.slice(AVANT)).map(x => x.id).filter(x => x !== alerte);
  await surCopies('readwrite', s => { s.put(c, id); for (const x of trop) s.delete(x); });
}
export async function lireCopie(id: string) {
  const c = (await copies()).find(x => x.id === id); if (!c) throw new Error('Copie introuvable.');
  try { return await lireJSON(c.e); } catch { throw new Error('Cette copie ne peut pas être lue avec ce mot de passe. Cherche plutôt dans Google Drive : Plus › Sauvegarde.'); }
}
// Ce qui a été supprimé, quand et comment. Aucun nom : peut être envoyé sans risque.
export function diagnostic() {
  const LIB: Record<string, string> = { animaux: 'animaux', maitres: 'maîtres', resas: 'réservations', decomptes: 'décomptes', paiements: 'paiements' };
  const o = [`Fiches présentes : ${Object.keys(LIB).map(c => `${Object.keys(data[c] || {}).length} ${LIB[c]}`).join(', ')}`];
  const orph = Object.values<any>(data.resas || {}).filter(r => (r.animaux || []).some((a: string) => !data.animaux?.[a])).length; o.push(`Réservations dont la fiche animal manque : ${orph}`);
  const g = new Map<string, Record<string, Set<string>>>(); let tot = 0;
  for (const [k, d] of Object.entries(tomb)) { const c = k.split('/')[0]; if (!LIB[c]) continue; tot++; const m = jour(new Date(d)) + ' ' + new Date(d).toTimeString().slice(0, 5); const x = g.get(m) || {}; (x[c] ||= new Set()).add(k + '|' + d); g.set(m, x); }
  o.push(tot ? 'Suppressions :' : 'Aucune suppression enregistrée.');
  for (const [m, x] of [...g].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12)) {
    const l = Object.values(x).flatMap(s => [...s]); const bloc = l.length > 2 && new Set(l.map(v => v.split('|')[1])).size === 1;
    o.push(`- ${m} : ${Object.entries(x).map(([c, s]) => `${s.size} ${LIB[c]}`).join(', ')}${bloc ? ' (d’un seul coup : import d’un fichier ou retour à une copie)' : ' (une par une)'}`);
  }
  const act = all('actions').sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 15); if (act.length) o.push('Dernières actions :', ...act.map(a => '- ' + ligneAction(a)));
  if (illisibles) o.push(`Éléments illisibles : ${illisibles}`);
  return o.join('\n');
}
// tout = revenir exactement à la copie ; sinon remettre seulement les fiches qui manquent, sans toucher aux autres
export async function restaurer(d: Etat['data'], tout = false) {
  modifiable(); await copier('avant'); let n = 0;
  if (tout) await replaceAll({ data: d });
  else {
    const now = new Date().toISOString(), t = { ...tomb }; const recs: [string, Enc][] = [];
    for (const c in d) for (const id in d[c]) if (!data[c]?.[id] || (data[c][id].anonyme && !d[c][id].anonyme)) { recs.push([`${c}/${id}`, await encJSON(key!, { ...d[c][id], updated: now })]); delete t[`${c}/${id}`]; n++; }
    await ecrire(multi(['recs', 'meta'], 'readwrite', x => { for (const [k, v] of recs) x.objectStore('recs').put(v, k); x.objectStore('meta').put(t, 'tomb'); }));
    await loadAll(); changed();
  }
  await noter('restauration', tout ? compter(d) : {}, tout ? 'tout remis' : `${n} éléments récupérés`); chute = null; notify(); return n;
}
export const unlocked = () => !!key;
const ACTIONS: Record<string, string> = { creation: 'Application créée', suppression: 'Suppression', import: 'Import d’un fichier', export: 'Export', restauration: 'Retour à une copie', mdp: 'Mot de passe changé', code: 'Code de récupération créé', 'code-utilise': 'Ouverture avec le code de récupération', 'synchro-on': 'Synchronisation activée', 'synchro-off': 'Synchronisation arrêtée', 'cle-synchro': 'Nouvelle clé de synchronisation', acceptees: 'Suppressions d’un autre appareil acceptées', 'lecture-on': 'Lecture seule activée', 'lecture-off': 'Lecture seule arrêtée' };
const NOMS: Record<string, string> = { animaux: 'animaux', maitres: 'maîtres', resas: 'réservations', decomptes: 'décomptes', paiements: 'paiements', depenses: 'dépenses', journal: 'entrées de journal' };
export const libelleAction = (a: any) => ({ titre: ACTIONS[a.type] || a.type, detail: [a.texte, Object.entries(a.n || {}).map(([c, n]) => `${NOMS[c] || c} : ${n}`).join(', ')].filter(Boolean).join(' · ') });
export const ligneAction = (a: any) => { const l = libelleAction(a), d = new Date(a.updated); return `${jour(d)} ${d.toTimeString().slice(0, 5)} · ${a.appareil} · ${l.titre}${l.detail ? ' · ' + l.detail : ''}`; };
