// @ts-nocheck
// Synchronisation entre appareils via le Google Drive de l'utilisatrice (espace caché de l'application).
// Tout est chiffré avant l'envoi : une « clé de synchro » AES-GCM, elle-même protégée par le mot de passe de synchro.
import * as db from './db';
import * as g from './google';
import { merge, diff, same, type Snap } from './merge';
import { kek, rand, encBytes, decBytes, b64, unb64, enc, dec, gzip, gunzip, ITER } from './crypto';

const MAIN = 'gardienne-donnees.json', PHOTO = 'gardienne-fichier-';
export type Etat = { statut: 'off' | 'ok' | 'encours' | 'auth' | 'erreur' | 'horsligne'; email?: string; derniere?: string; message?: string; attente?: boolean; progres?: string };
let etat: Etat = { statut: 'off' };
const subs = new Set<() => void>();
export const getEtat = () => etat;
export const subscribe = (l: () => void) => { subs.add(l); return () => { subs.delete(l); }; };
const set = (p: Partial<Etat>) => { etat = { ...etat, ...p }; subs.forEach(l => l()); };

const importKey = (raw: Uint8Array) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function sealMain(k: CryptoKey, head: any, s: Snap) {
  const e = await encBytes(k, await gzip(enc.encode(JSON.stringify(s))));
  return JSON.stringify({ ...head, date: new Date().toISOString(), schema: db.SCHEMA, iv: b64(e.iv), ct: b64(e.ct) });
}
async function openMain(k: CryptoKey, j: any): Promise<Snap> {
  if (j.schema > db.SCHEMA) throw new Error("Les données Google Drive viennent d'une version plus récente de l'application : mets cet appareil à jour (Plus › Mettre à jour).");
  const s = JSON.parse(dec.decode(await gunzip(await decBytes(k, { iv: unb64(j.iv), ct: unb64(j.ct) }))));
  return { recs: s.recs || {}, tomb: s.tomb || {} };
}
const parse = (u: Uint8Array) => { const j = JSON.parse(dec.decode(u)); if (j.app !== 'la-gardienne-sync') throw new Error('Fichier de synchronisation inconnu.'); return j; };

// --- Premier raccordement de cet appareil ---
// À appeler depuis le toucher d'un bouton (la fenêtre Google s'ouvre aussitôt).
export async function connecter(motDePasse: string, onStep = (m: string) => {}) {
  if (motDePasse.length < 8) throw new Error('Mot de passe de synchronisation : 8 caractères au minimum.');
  onStep('Connexion à Google…');
  await g.signIn(undefined, true);
  onStep('Recherche de tes données sur Google Drive…');
  const { email } = await g.about();
  const f = (await g.list()).find(x => x.name === MAIN);
  let raw: Uint8Array;
  if (f) {
    const j = parse(await g.download(f.id));
    try { const kk = await kek(motDePasse, unb64(j.salt), j.iter); raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.w.iv) }, kk, unb64(j.w.ct))); }
    catch { await g.signOut(); throw new Error("Ce mot de passe ne correspond pas à celui choisi sur ton autre appareil lors de la première synchronisation."); }
  } else raw = rand(32);
  await db.setSync({ email, raw, remoteVersion: undefined, dirty: true });
  g.marquer(true);
  if (!f) pwPremier = motDePasse; // sert à protéger la clé dans le tout premier fichier envoyé
  set({ statut: 'ok', email, message: '' });
  await synchroniser({ force: true, onStep });
}
let pwPremier = '';

export async function deconnecter() { g.marquer(false); await g.signOut(); await db.setSync(null); set({ statut: 'off', email: undefined, derniere: undefined, attente: false, message: '' }); }

// --- Synchronisation ---
let enCours: Promise<void> | null = null, encore = false;
export function synchroniser(o: { force?: boolean; interactif?: boolean; onStep?: (m: string) => void } = {}): Promise<void> {
  if (enCours) { encore = true; return enCours; }
  enCours = (async () => {
    try { do { encore = false; await passe(o); o = { ...o, force: false, interactif: false }; } while (encore); }
    finally { enCours = null; }
  })();
  return enCours;
}

async function passe({ force = false, interactif = false, onStep = (m: string) => {} }) {
  if (!db.unlocked()) return;
  const cfg = await db.getSync(); if (!cfg) return set({ statut: 'off' });
  set({ email: cfg.email, derniere: cfg.last, attente: !!cfg.dirty });
  if (!navigator.onLine) return set({ statut: 'horsligne' });
  try {
    if (!g.hasToken()) { if (!interactif) return set({ statut: 'auth' }); onStep('Connexion à Google…'); await g.signIn(cfg.email); }
    set({ statut: 'encours', message: '' }); const gen0 = gen;
    const files = await g.list(); const main = files.find(x => x.name === MAIN);
    if (!force && !cfg.dirty && main && main.version === cfg.remoteVersion) { await db.setSync({ last: new Date().toISOString() }); return set({ statut: 'ok', derniere: new Date().toISOString(), progres: '' }); }

    const k = await importKey(cfg.raw);
    const local: Snap = { recs: JSON.parse(JSON.stringify(db.data)), tomb: { ...db.tomb } };
    let remote: Snap = { recs: {}, tomb: {} }, head: any;
    if (main) { onStep('Réception des modifications…'); const j = parse(await g.download(main.id)); remote = await openMain(k, j); head = { app: j.app, v: j.v, salt: j.salt, iter: j.iter, w: j.w }; }
    else {
      if (!pwPremier) throw new Error('Les données ont disparu de Google Drive. Déconnecte puis reconnecte la synchronisation pour les renvoyer.');
      const salt = rand(16); const kk = await kek(pwPremier, salt, ITER); const iv = rand(12);
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kk, cfg.raw));
      head = { app: 'la-gardienne-sync', v: 1, salt: b64(salt), iter: ITER, w: { iv: b64(iv), ct: b64(ct) } };
    }
    const m = merge(local, remote);
    // 1. Cet appareil
    const d = diff(local, m);
    for (const [c, r] of d.put) await db.putRaw(c, r);
    for (const [c, id] of d.del) await db.delRaw(c, id);
    await db.setTomb(m.tomb);
    // 2. Fichiers (photos, PDF, signatures)
    await fichiers(k, files, m.tomb, onStep);
    // 3. Google Drive
    let version = main?.version;
    if (!main || !same(remote, m)) {
      onStep('Envoi des modifications…');
      const body = await sealMain(k, head, m);
      version = (main ? await g.update(main.id, body) : await g.create(MAIN, body)).version;
      pwPremier = '';
    }
    const now = new Date().toISOString();
    const reste = gen !== gen0; // modifié pendant la synchro : on repasse
    await db.setSync({ remoteVersion: version, last: now, dirty: reste }); if (reste) encore = true;
    set({ statut: 'ok', derniere: now, attente: reste, progres: '', message: '' });
  } catch (e: any) {
    if (e instanceof g.NeedAuth) set({ statut: 'auth', message: e.message, progres: '' });
    else set({ statut: navigator.onLine ? 'erreur' : 'horsligne', message: e?.message || String(e), progres: '' });
    if (interactif || force) throw e;
  }
}

async function fichiers(k: CryptoKey, files: g.DFile[], tomb: Record<string, string>, onStep: (m: string) => void) {
  const remote = new Map(files.filter(f => f.name.startsWith(PHOTO)).map(f => [f.name.slice(PHOTO.length), f]));
  const local = new Set(await db.blobIds());
  const morts = new Set(Object.keys(tomb).filter(x => x.startsWith('_blob/')).map(x => x.slice(6)));
  for (const id of morts) { if (local.has(id)) await db.delBlobRaw(id); const f = remote.get(id); if (f) await g.remove(f.id); }
  const aEnvoyer = [...local].filter(id => !remote.has(id) && !morts.has(id));
  const aRecevoir = [...remote.keys()].filter(id => !local.has(id) && !morts.has(id));
  let n = 0; const tot = aEnvoyer.length + aRecevoir.length;
  const step = () => { n++; set({ progres: `Photos et documents : ${n} / ${tot}` }); onStep(`Photos et documents : ${n} / ${tot}`); };
  for (const id of aEnvoyer) {
    const b = await db.getBlobBytes(id); if (!b) continue;
    const e = await encBytes(k, b.bytes); const u = new Uint8Array(12 + e.ct.length); u.set(e.iv); u.set(e.ct, 12);
    await g.create(PHOTO + id, u, { type: b.type || 'application/octet-stream' }); step();
  }
  for (const id of aRecevoir) {
    const f = remote.get(id)!; const u = await g.download(f.id);
    await db.putBlobRaw(id, f.appProperties?.type || 'application/octet-stream', await decBytes(k, { iv: u.subarray(0, 12), ct: u.subarray(12) })); step();
  }
}

// --- Déclencheurs automatiques ---
let tempo: any = null, demarre = false, gen = 0;
export function demarrer() {
  if (demarre) return; demarre = true; g.preload();
  db.onLocalChange(async () => {
    gen++; const cfg = await db.syncConfigured(); if (!cfg) return;
    await db.setSync({ dirty: true }); set({ attente: true });
    clearTimeout(tempo); tempo = setTimeout(() => synchroniser().catch(() => {}), 4000);
  });
  const auto = () => { if (document.visibilityState === 'visible') synchroniser().catch(() => {}); };
  document.addEventListener('visibilitychange', auto);
  addEventListener('online', auto);
  addEventListener('offline', () => etat.statut !== 'off' && set({ statut: 'horsligne' }));
  setInterval(auto, 120000);
  // À l'ouverture : on profite du toucher sur « Ouvrir » pour renouveler la connexion Google si besoin
  db.syncConfigured().then(c => c ? synchroniser({ interactif: !g.hasToken() }).catch(() => {}) : set({ statut: 'off' }));
}
