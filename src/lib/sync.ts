// @ts-nocheck
// Synchronisation entre appareils via le Google Drive de l'utilisatrice (espace caché de l'application).
// Tout est chiffré avant l'envoi : une « clé de synchro » AES-GCM, elle-même protégée par le mot de passe de synchro.
import * as db from './db';
import * as g from './google';
import { faible } from './mdp';
import { NOM, nomFichier, estFichier } from './dossier';
import { merge, diff, same, type Snap } from './merge';
import { kek, rand, encBytes, decBytes, b64, unb64, enc, dec, gzip, gunzip, ITER } from './crypto';

const MAIN = 'gardienne-donnees.json', PHOTO = 'gardienne-fichier-', COPIE = 'gardienne-copie-';
export type Etat = { statut: 'off' | 'ok' | 'encours' | 'auth' | 'erreur' | 'horsligne' | 'lecture' | 'cle'; email?: string; derniere?: string; message?: string; attente?: boolean; progres?: string; suppressions?: { n: number; sur: number }; abimees?: number; dossier?: string };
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
// Clé de synchro actuelle, puis celles d'avant un changement (elles ouvrent les photos et copies plus anciennes)
const mesCles = async (cfg: any) => Promise.all([cfg.raw, ...db.all('cles').map(c => unb64(c.k))].map(importKey));
const essayer = async (ks: CryptoKey[], v: { iv: Uint8Array; ct: Uint8Array }) => { for (let i = 0; ; i++) { try { return { i, u: await decBytes(ks[i], v) }; } catch (e) { if (i >= ks.length - 1) throw e; } } };
export class CleChangee extends Error { constructor() { super('Le mot de passe de synchronisation a été changé sur un autre appareil. Entre le nouveau pour continuer.'); } }
async function openMain(ks: CryptoKey[], j: any): Promise<Snap & { vieille: boolean }> {
  if (j.schema > db.SCHEMA) throw new Error("Les données Google Drive viennent d'une version plus récente de l'application : mets cet appareil à jour (Plus › Mettre à jour).");
  const { i, u } = await essayer(ks, { iv: unb64(j.iv), ct: unb64(j.ct) }); const s = JSON.parse(dec.decode(await gunzip(u)));
  return { recs: s.recs || {}, tomb: s.tomb || {}, vieille: i > 0 };
}
const parse = (u: Uint8Array) => { const j = JSON.parse(dec.decode(u)); if (j.app !== 'la-gardienne-sync') throw new Error('Fichier de synchronisation inconnu.'); return j; };

// --- Premier raccordement de cet appareil ---
// À appeler depuis le toucher d'un bouton (la fenêtre Google s'ouvre aussitôt).
export async function connecter(motDePasse: string, onStep = (m: string) => {}) {
  if (motDePasse.length < 8) throw new Error('Mot de passe de synchronisation : 8 caractères au minimum.');
  if (db.readonly) throw new db.LectureSeule();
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
  } else { const r = faible(motDePasse); if (r) { await g.signOut(); throw new Error(r); } raw = rand(32); } // premier appareil : mot de passe solide exigé
  const avant = await db.getSync(); if (avant && b64(avant.raw) !== b64(raw)) await garderCle(avant.raw);
  const head = f ? undefined : await entete(motDePasse, raw); // gardé sur l'appareil : un premier envoi interrompu peut reprendre
  await db.setSync({ email, raw, head, remoteVersion: undefined, dirty: true });
  g.marquer(true);
  set({ statut: 'ok', email, message: '' });
  await db.noter('synchro-on'); await synchroniser({ force: true, onStep });
}
const garderCle = (raw: Uint8Array) => { const now = new Date().toISOString(); return db.putRaw('cles', { id: db.uid(), k: b64(raw), created: now, updated: now }); };
// Nouveau mot de passe de synchro (ou appareil perdu) : nouvelle clé. Les autres appareils, perdus ou non, ne lisent plus rien de nouveau sans ce mot de passe.
export async function changerCle(motDePasse: string, onStep = (m: string) => {}) {
  if (db.readonly) throw new db.LectureSeule(); const r = faible(motDePasse); if (r) throw new Error(r);
  await synchroniser({ force: true, interactif: true, onStep }); if (etat.statut !== 'ok') throw new Error(etat.message || 'La synchronisation doit d’abord aboutir. Réessaie.');
  const cfg = await db.getSync(); const raw = rand(32); const head = await entete(motDePasse, raw);
  await garderCle(cfg!.raw); await db.setSync({ raw, head, dirty: true }); await db.noter('cle-synchro');
  await synchroniser({ force: true, interactif: true, onStep }); // interrompu : repris tout seul à la prochaine synchro
}
async function entete(mdp: string, raw: Uint8Array) {
  const salt = rand(16); const kk = await kek(mdp, salt, ITER); const iv = rand(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kk, raw));
  return { app: 'la-gardienne-sync', v: 1, salt: b64(salt), iter: ITER, w: { iv: b64(iv), ct: b64(ct) } };
}

export async function deconnecter() { await db.noter('synchro-off'); g.marquer(false); await g.signOut(); await db.setSync(null); set({ statut: 'off', email: undefined, derniere: undefined, attente: false, message: '' }); }

// --- Synchronisation ---
let enCours: Promise<void> | null = null, encore = false;
export function synchroniser(o: { force?: boolean; interactif?: boolean; accepter?: boolean; onStep?: (m: string) => void } = {}): Promise<void> {
  if (enCours) { encore = true; return enCours; }
  enCours = (async () => {
    try { do { encore = false; await passe(o); o = { ...o, force: false, interactif: false, accepter: false }; } while (encore); }
    finally { enCours = null; }
  })();
  return enCours;
}

async function passe({ force = false, interactif = false, accepter = false, onStep = (m: string) => {} }) {
  if (!db.unlocked()) return;
  const cfg = await db.getSync(); if (!cfg) return set({ statut: 'off' });
  set({ email: cfg.email, derniere: cfg.last, attente: !!cfg.dirty });
  if (db.readonly) return set({ statut: 'lecture', progres: '', message: 'Cet appareil est en lecture seule : il ne reçoit et n’envoie plus rien.' });
  if (!navigator.onLine) return set({ statut: 'horsligne' });
  try {
    if (!g.hasToken()) { if (!interactif) return set({ statut: 'auth' }); onStep('Connexion à Google…'); await g.signIn(cfg.email); }
    set({ statut: 'encours', message: '' }); const gen0 = gen;
    const files = await g.list(); const main = files.find(x => x.name === MAIN);
    if (!force && !cfg.dirty && main && main.version === cfg.remoteVersion) { await db.setSync({ last: new Date().toISOString() }); return set({ statut: 'ok', derniere: new Date().toISOString(), progres: '' }); }

    const k = await importKey(cfg.raw);
    const local: Snap = { recs: JSON.parse(JSON.stringify(db.data)), tomb: { ...db.tomb } };
    let remote: Snap = { recs: {}, tomb: {} }, head: any, vieille = false;
    if (main) { onStep('Réception des modifications…'); const j = parse(await g.download(main.id)); 
      try { const o = await openMain(await mesCles(cfg), j); remote = { recs: o.recs, tomb: o.tomb }; vieille = o.vieille; } catch (e: any) { if (e?.name === 'OperationError' && j.w?.ct !== cfg.head?.w?.ct) throw new CleChangee(); throw e; }
      head = vieille ? cfg.head : { app: j.app, v: j.v, salt: j.salt, iter: j.iter, w: j.w }; if (!head) throw new CleChangee(); if (!cfg.head) await db.setSync({ head });
    }
    else {
      const { email } = await g.about(); // mauvais compte choisi dans la fenêtre Google : ne rien envoyer
      if (cfg.email && email && email.toLowerCase() !== cfg.email.toLowerCase()) { g.forgetToken(); throw new Error(`Ce n’est pas le bon compte Google. Choisis ${cfg.email}.`); }
      head = cfg.head; if (!head) throw new Error('Aucune donnée trouvée sur Google Drive. Tes fiches sont toujours sur cet appareil : déconnecte puis reconnecte la synchronisation pour les renvoyer.');
    }
    const m = merge(local, remote);
    // 1. Cet appareil
    const d = diff(local, m);
    // Un autre appareil demande d'effacer une grande partie des fiches : on n'applique rien sans l'accord de l'utilisatrice
    const perdues: any = {}; for (const [c, id] of d.del) (perdues[c] ||= {})[id] = 1; const np = db.nbFiches(perdues), nt = db.nbFiches(local.recs);
    if (!accepter && (np >= db.PERTE || (np >= 3 && np >= nt / 4))) { set({ statut: 'erreur', progres: '', suppressions: { n: np, sur: nt }, message: `Ton autre appareil demande de supprimer ${np} fiches sur ${nt} ici (${detail(perdues)}). Rien n’a été supprimé.` }); return; }
    set({ suppressions: undefined }); if (accepter && np) await db.noter('acceptees', Object.fromEntries(Object.keys(perdues).map(c => [c, Object.keys(perdues[c]).length]))); if (np) await db.copier('avant').catch(e => console.error(e));
    // Une fiche modifiée ici pendant la réception n'est pas écrasée : elle repassera au tour suivant
    const intacte = (c: string, id: string) => db.data[c]?.[id]?.updated === local.recs[c]?.[id]?.updated;
    for (const [c, r] of d.put) if (intacte(c, r.id) && db.tomb[`${c}/${r.id}`] === local.tomb[`${c}/${r.id}`]) await db.putRaw(c, r);
    for (const [c, id] of d.del) if (intacte(c, id)) await db.delRaw(c, id);
    const nouvelles = Object.fromEntries(Object.entries(db.tomb).filter(([x, v]) => local.tomb[x] !== v));
    await db.setTomb({ ...m.tomb, ...nouvelles });
    // Premier envoi : les fiches partent avant les photos, qui peuvent prendre du temps
    let premier: any = null; if (!main) { onStep('Envoi des fiches…'); premier = await g.create(MAIN, await sealMain(k, head, m)); }
    // 2. Fichiers (photos, PDF, signatures). Un souci ici ne retient jamais les fiches : elles partent, et les photos sont réessayées ensuite.
    const ph = await fichiers(await mesCles(cfg), files, m.tomb, onStep);
    // 3. Google Drive
    const cible = main || premier; let version = main?.version;
    if (premier || vieille || ph.envoyes || !same(remote, m)) { // photos envoyées : nouvelle version, pour que les autres appareils viennent les chercher
      onStep('Envoi des modifications…');
      const body = await sealMain(k, head, m);
      version = (await g.update(cible.id, body)).version;
    }
    try { await copieDuJour(k, head, m, files); await copieVisible(k, head, m); } catch (e) { if (e instanceof g.NeedAuth) throw e; console.error('copie Google Drive', e); }
    if (ph.erreur) { await db.setSync({ dirty: true }); throw new Error(`Les fiches sont envoyées, mais pas toutes les photos. ${ph.erreur.message || ''}`.trim()); }
    const now = new Date().toISOString();
    const reste = gen !== gen0; // modifié pendant la synchro : on repasse
    await db.setSync({ remoteVersion: version, last: now, dirty: reste }); if (reste) encore = true;
    set({ statut: 'ok', derniere: now, attente: reste, progres: '', message: '' });
  } catch (e: any) {
    if (e instanceof g.NeedAuth) set({ statut: 'auth', message: e.message, progres: '' });
    else if (e instanceof CleChangee) set({ statut: 'cle', message: e.message, progres: '' });
    else set({ statut: navigator.onLine ? 'erreur' : 'horsligne', message: e?.message || String(e), progres: '' });
    if (interactif || force) throw e;
  }
}

const LIB: Record<string, string> = { animaux: 'animaux', maitres: 'maîtres', resas: 'réservations', decomptes: 'décomptes', paiements: 'paiements', depenses: 'dépenses', journal: 'journal' };
const detail = (r: any) => Object.keys(LIB).filter(c => r[c]).map(c => `${LIB[c]} : ${Object.keys(r[c]).length}`).join(', ');

// Une copie datée par jour dans Google Drive, gardées comme sur l'appareil (db.enTrop). Suspendue si beaucoup de fiches viennent de disparaître.
async function copieDuJour(k: CryptoKey, head: any, m: Snap, files: g.DFile[]) {
  const total = db.nbFiches(m.recs); if (!total || db.chute?.grave) return;
  const l = files.filter(f => f.name.startsWith(COPIE)).sort((a, b) => b.name.localeCompare(a.name)); const nom = COPIE + db.jour() + '.json';
  if (l.some(f => f.name === nom)) return;
  const n = (c: string) => String(Object.keys(m.recs[c] || {}).length);
  await g.create(nom, await sealMain(k, head, m), { animaux: n('animaux'), maitres: n('maitres'), resas: n('resas') });
  for (const f of db.enTrop([{ id: '', name: nom }, ...l], x => x.name.slice(COPIE.length, COPIE.length + 10))) await g.remove(f.id);
}
// Même copie dans le dossier visible de Google Drive (si elle a accepté l'autorisation)
async function copieVisible(k: CryptoKey, head: any, m: Snap) {
  if (!g.dossierPermis()) return set({ dossier: undefined });
  const id = await g.dossier(NOM); set({ dossier: id }); if (!db.nbFiches(m.recs) || db.chute?.grave) return;
  const l = (await g.dansDossier(id)).filter(f => estFichier(f.name)).sort((a, b) => b.name.localeCompare(a.name)); const nom = nomFichier();
  if (l.some(f => f.name === nom)) return;
  await g.create(nom, await sealMain(k, head, m), undefined, id); for (const f of db.enTrop([{ id: '', name: nom }, ...l], x => x.name)) await g.remove(f.id);
}
export async function autoriserDossier() { const c = await db.getSync(); await g.signIn(c?.email, true); await synchroniser({ force: true }); if (!g.dossierPermis()) throw new Error('Autorisation non cochée : le dossier n’a pas été créé.'); }
// Refuser les suppressions demandées : les fiches gardées ici sont renvoyées partout
export async function garderMesFiches() { for (const c in db.data) for (const r of Object.values<any>(db.data[c])) await db.put(c, r); set({ suppressions: undefined }); await synchroniser({ force: true, interactif: true }); }
export type Ancienne = { id: string; rev?: string; date: string; n?: any; taille?: number };
// Copies datées + anciennes versions gardées par Google (la dernière de chaque jour)
export async function anciennes(): Promise<Ancienne[]> {
  const cfg = await db.getSync(); if (!cfg) throw new Error('Active d’abord la synchronisation.');
  if (!g.hasToken()) await g.signIn(cfg.email);
  const files = await g.list(); const out: Ancienne[] = files.filter(f => f.name.startsWith(COPIE)).map(f => ({ id: f.id, date: f.name.slice(COPIE.length, COPIE.length + 10), n: f.appProperties }));
  const main = files.find(f => f.name === MAIN);
  if (main) { // pour chaque jour : la dernière version et la plus grosse (celle d'avant une suppression)
    const j = new Map<string, any[]>(); for (const v of (await g.versions(main.id)).slice(0, -1)) { const x = db.jour(new Date(v.modifiedTime)); j.set(x, [...(j.get(x) || []), v]); }
    for (const l of j.values()) for (const v of new Set([l.reduce((a, b) => b.modifiedTime >= a.modifiedTime ? b : a), l.reduce((a, b) => +(b.size || 0) > +(a.size || 0) ? b : a)])) out.push({ id: main.id, rev: v.id, date: v.modifiedTime, taille: +(v.size || 0) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
export async function lireAncienne(a: Ancienne) {
  const cfg = await db.getSync(); const u = a.rev ? await g.downloadVersion(a.id, a.rev) : await g.download(a.id);
  return (await openMain(await mesCles(cfg), parse(u))).recs;
}

// Fichiers impossibles à déchiffrer : sautés et signalés, jamais effacés
const abimes = new Set<string>();
async function fichiers(ks: CryptoKey[], files: g.DFile[], tomb: Record<string, string>, onStep: (m: string) => void): Promise<{ envoyes: number; erreur?: any }> {
  const k = ks[0]; let envoyes = 0, ko = 0; try {
  const remote = new Map(files.filter(f => f.name.startsWith(PHOTO)).map(f => [f.name.slice(PHOTO.length), f]));
  const local = new Set(await db.blobIds());
  const morts = new Set(Object.keys(tomb).filter(x => x.startsWith('_blob/')).map(x => x.slice(6)));
  for (const id of morts) { if (local.has(id)) await db.delBlobRaw(id); const f = remote.get(id); if (f) await g.remove(f.id); }
  const aEnvoyer = [...local].filter(id => !remote.has(id) && !morts.has(id));
  const aRecevoir = [...remote.keys()].filter(id => !local.has(id) && !morts.has(id));
  let n = 0; const tot = aEnvoyer.length + aRecevoir.length;
  const step = () => { n++; set({ progres: `Photos et documents : ${n} / ${tot}` }); onStep(`Photos et documents : ${n} / ${tot}`); };
  for (const id of aEnvoyer) {
    let b; try { b = await db.getBlobBytes(id); } catch (e: any) { if (e?.name !== 'OperationError') throw e; ko++; step(); continue; } if (!b) continue;
    const e = await encBytes(k, b.bytes); const u = new Uint8Array(12 + e.ct.length); u.set(e.iv); u.set(e.ct, 12);
    await g.create(PHOTO + id, u, { type: b.type || 'application/octet-stream' }); envoyes++; step();
  }
  for (const id of aRecevoir) {
    const f = remote.get(id)!; const marque = f.id + '/' + ks.length; if (abimes.has(marque)) { ko++; step(); continue; }
    const u = await g.download(f.id); let clair: Uint8Array;
    try { clair = (await essayer(ks, { iv: u.subarray(0, 12), ct: u.subarray(12) })).u; } catch { abimes.add(marque); ko++; step(); continue; }
    await db.putBlobRaw(id, f.appProperties?.type || 'application/octet-stream', clair); step();
  }
  set({ abimees: ko }); return { envoyes };
  } catch (e) { if (e instanceof g.NeedAuth) throw e; console.error('photos', e); return { envoyes, erreur: e }; }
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
