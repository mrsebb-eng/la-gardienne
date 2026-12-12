// Base locale chiffrée : IndexedDB + AES-GCM. Tout est déchiffré en mémoire après le mot de passe.
import { kek, newDataKey, wrap, unwrap, encJSON, decJSON, encBytes, decBytes, rand, ITER } from './crypto';
export const SCHEMA = 1;
type Enc = { iv: Uint8Array; ct: Uint8Array };
let idb: IDBDatabase | null = null;
export let memoire = false; // aperçu sans stockage (navigateur qui refuse IndexedDB)
let IDB: IDBFactory | null = null;
async function factory(): Promise<IDBFactory> {
  if (IDB) return IDB;
  try { const t = indexedDB.open('gardienne-test'); await new Promise((ok, ko) => { t.onsuccess = ok; t.onerror = ko; }); IDB = indexedDB; }
  catch { const m: any = await import('fake-indexeddb'); IDB = m.indexedDB; memoire = true; }
  return IDB!;
}
async function open(): Promise<IDBDatabase> {
  if (idb) return idb; const f = await factory();
  return new Promise((res, rej) => {
    const r = f.open('gardienne', 1);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['meta', 'recs', 'blobs']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
    r.onsuccess = () => { idb = r.result; res(idb); }; r.onerror = () => rej(r.error);
  });
}
function tx<T = any>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  return open().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode); const s = t.objectStore(store); const r = fn(s) as IDBRequest | undefined;
    t.oncomplete = () => res(r ? r.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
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

export const hasPassword = async () => !!(await metaGet('auth'));
export const isReadonly = async () => !!(await metaGet('readonly'));
export let readonly = false;
export async function setReadonly(v: boolean) { readonly = v; await metaSet('readonly', v); notify(); }
export async function createPassword(pw: string) {
  const salt = rand(16); const k = await kek(pw, salt); const dk = await newDataKey();
  await metaSet('auth', { salt, iter: ITER, w: await wrap(dk, k) }); await metaSet('schema', SCHEMA);
  key = dk; try { await (navigator.storage as any)?.persist?.(); } catch { /* */ }
  await loadAll();
}
export async function unlock(pw: string) {
  const a = await metaGet('auth'); const k = await kek(pw, a.salt, a.iter);
  try { key = await unwrap(a.w, k); } catch { throw new Error('Mot de passe incorrect'); }
  await loadAll(); return true;
}
export async function changePassword(oldPw: string, pw: string) {
  const a = await metaGet('auth'); const k = await kek(oldPw, a.salt, a.iter);
  try { await unwrap(a.w, k); } catch { throw new Error('Ancien mot de passe incorrect'); }
  const salt = rand(16); await metaSet('auth', { salt, iter: ITER, w: await wrap(key!, await kek(pw, salt)) });
}
export const lock = () => { key = null; for (const c in data) delete data[c]; };
async function loadAll() {
  readonly = !!(await metaGet('readonly'));
  tomb = (await metaGet('tomb')) || {};
  for (const c in data) delete data[c];
  for (const [k, v] of await allEntries('recs')) {
    const i = k.indexOf('/'); const c = k.slice(0, i); const id = k.slice(i + 1);
    (data[c] ||= {})[id] = await decJSON(key!, v as Enc);
  }
  notify();
}
export const uid = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(rand(16), b => b.toString(16).padStart(2, '0')).join('');
export const all = <T = any>(c: string): T[] => Object.values(data[c] || {}) as T[];
export const get = <T = any>(c: string, id?: string): T | undefined => id ? (data[c]?.[id] as T) : undefined;
export async function put(c: string, o: any): Promise<any> {
  if (readonly && c !== 'notifState') throw new Error('Appareil en lecture seule');
  const now = new Date().toISOString(); const rec: any = { ...o, id: o.id || uid(), updated: now }; rec.created ||= now;
  (data[c] ||= {})[rec.id] = rec; notify();
  const e = await encJSON(key!, rec); await tx('recs', 'readwrite', s => { s.put(e, `${c}/${rec.id}`); });
  changed(); return rec;
}
// Enregistrement tel quel (horodatage conservé) : valeurs par défaut et synchronisation
export async function putRaw(c: string, rec: any, silent = true) {
  (data[c] ||= {})[rec.id] = rec; notify();
  const e = await encJSON(key!, rec); await tx('recs', 'readwrite', s => { s.put(e, `${c}/${rec.id}`); });
  if (!silent) changed();
}
export async function del(c: string, id: string) {
  if (data[c]) delete data[c][id]; notify(); await tx('recs', 'readwrite', s => { s.delete(`${c}/${id}`); });
  await addTomb(`${c}/${id}`); changed();
}
export async function delRaw(c: string, id: string) { if (data[c]) delete data[c][id]; notify(); await tx('recs', 'readwrite', s => { s.delete(`${c}/${id}`); }); }
export async function setTomb(t: Record<string, string>) { tomb = t; await metaSet('tomb', tomb); }
// Fichiers (photos, PDF, signatures)
const urlCache: Record<string, string> = {};
export async function putBlob(b: Blob, id = uid()) {
  const e = await encBytes(key!, await b.arrayBuffer()); await tx('blobs', 'readwrite', s => { s.put({ ...e, type: b.type }, id); });
  urlCache[id] = URL.createObjectURL(b); changed(); return id;
}
export const blobIds = async () => (await allEntries('blobs')).map(([k]) => k);
export async function getBlobBytes(id: string) { const v = await tx('blobs', 'readonly', s => s.get(id)); return v ? { type: v.type as string, bytes: await decBytes(key!, v) } : null; }
export async function putBlobRaw(id: string, type: string, bytes: Uint8Array) { const e = await encBytes(key!, bytes); await tx('blobs', 'readwrite', s => { s.put({ ...e, type }, id); }); notify(); }
export async function delBlobRaw(id: string) { delete urlCache[id]; await tx('blobs', 'readwrite', s => { s.delete(id); }); }
export async function getBlob(id: string): Promise<Blob | null> {
  const v = await tx('blobs', 'readonly', s => s.get(id)); if (!v) return null;
  return new Blob([await decBytes(key!, v)], { type: v.type });
}
export async function blobURL(id?: string) { if (!id) return ''; if (urlCache[id]) return urlCache[id]; const b = await getBlob(id); return b ? (urlCache[id] = URL.createObjectURL(b)) : ''; }
export async function delBlob(id?: string) { if (!id) return; delete urlCache[id]; await tx('blobs', 'readwrite', s => { s.delete(id); }); await addTomb('_blob/' + id); changed(); }
// Réglages de synchronisation : la clé de synchro est stockée chiffrée par la clé de l'appareil
export async function getSync(): Promise<{ email: string; raw: Uint8Array; remoteVersion?: string; last?: string; dirty?: boolean } | null> {
  const v = await metaGet('sync'); if (!v || !key) return null;
  return { ...v, raw: await decBytes(key, v.k) };
}
export async function setSync(p: { email?: string; raw?: Uint8Array; remoteVersion?: string; last?: string; dirty?: boolean } | null) {
  if (!p) return metaSet('sync', null);
  const cur = (await metaGet('sync')) || {}; const { raw, ...rest } = p;
  await metaSet('sync', { ...cur, ...rest, ...(raw ? { k: await encBytes(key!, raw) } : {}) });
}
export const syncConfigured = async () => !!(await metaGet('sync'));
// Sauvegarde : tout en clair (déchiffré) pour réchiffrage par le mot de passe d'export
export async function dumpAll() {
  const blobs: Record<string, { type: string; bytes: Uint8Array }> = {};
  for (const [id, v] of await allEntries('blobs')) blobs[id] = { type: v.type, bytes: await decBytes(key!, v) };
  return { schema: SCHEMA, data: JSON.parse(JSON.stringify(data)), blobs };
}
export async function replaceAll(d: { data: Record<string, Record<string, any>>; blobs: Record<string, { type: string; bytes: Uint8Array }> }) {
  await tx('recs', 'readwrite', s => { s.clear(); }); await tx('blobs', 'readwrite', s => { s.clear(); });
  const now = new Date().toISOString(); // ce qui n'est pas dans la sauvegarde est supprimé aussi sur les autres appareils
  for (const c in data) for (const id in data[c]) if (!d.data[c]?.[id]) tomb[`${c}/${id}`] = now;
  await metaSet('tomb', tomb);
  for (const id in urlCache) delete urlCache[id];
  for (const c in d.data) for (const id in d.data[c]) { const e = await encJSON(key!, d.data[c][id]); await tx('recs', 'readwrite', s => { s.put(e, `${c}/${id}`); }); }
  for (const id in d.blobs) { const e = await encBytes(key!, d.blobs[id].bytes); await tx('blobs', 'readwrite', s => { s.put({ ...e, type: d.blobs[id].type }, id); }); }
  await loadAll(); changed();
}
export const unlocked = () => !!key;
