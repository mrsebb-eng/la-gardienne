// @ts-nocheck
// Dossier visible « Sauvegardes La Gardienne » sur le téléphone : un fichier par jour, les 15 derniers gardés.
import * as db from './db';
import { encBytes, decBytes, kek, gzip, gunzip, b64, unb64, enc, dec } from './crypto';
export const NOM = 'Sauvegardes La Gardienne';
export const nomFichier = (jour = db.jour()) => `Sauvegarde La Gardienne ${jour}.gardienne`;
export const estFichier = (n: string) => /^Sauvegarde La Gardienne \d{4}-\d\d-\d\d\.gardienne/.test(n);
// Fichier lisible avec le mot de passe de l'application au moment de la copie
export async function contenu() {
  const { cle, auth } = await db.pourFichier(); const e = await encBytes(cle, await gzip(enc.encode(JSON.stringify({ recs: db.data, tomb: {} }))));
  return JSON.stringify({ app: 'la-gardienne-copie', schema: db.SCHEMA, date: new Date().toISOString(), salt: b64(auth.salt), iter: auth.iter, w: { iv: b64(auth.w.iv), ct: b64(auth.w.ct) }, iv: b64(e.iv), ct: b64(e.ct) });
}
// Lit un fichier du dossier (téléphone : mot de passe de l'appli ; Google Drive : mot de passe de synchronisation)
export async function lireFichier(j: any, mdp: string) {
  let raw: ArrayBuffer;
  try { raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.w.iv) }, await kek(mdp, unb64(j.salt), j.iter), unb64(j.w.ct)); }
  catch { throw new Error(j.app === 'la-gardienne-sync' ? 'Mot de passe incorrect. Ce fichier s’ouvre avec le mot de passe de synchronisation.' : 'Mot de passe incorrect. Ce fichier s’ouvre avec le mot de passe de l’application utilisé ce jour-là.'); }
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const s = JSON.parse(dec.decode(await gunzip(await decBytes(k, { iv: unb64(j.iv), ct: unb64(j.ct) }))));
  return { date: j.date, schema: j.schema, data: s.recs || {}, blobs: {} };
}
export const possible = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
export type EtatDossier = { statut: 'aucun' | 'ok' | 'permission' | 'erreur'; fichiers: string[] };
let etat: EtatDossier = { statut: 'aucun', fichiers: [] }; const subs = new Set<() => void>();
export const getEtat = () => etat; export const subscribe = (l: () => void) => { subs.add(l); return () => { subs.delete(l); }; };
const set = (e: EtatDossier) => { etat = e; subs.forEach(l => l()); };
const lister = async (d: any) => { const o: string[] = []; for await (const n of d.keys()) if (estFichier(n)) o.push(n); return o.sort().reverse(); };
// À appeler depuis un toucher : Android demande où créer le dossier
export async function choisir() {
  const p = await (window as any).showDirectoryPicker({ id: 'gardienne', mode: 'readwrite', startIn: 'documents' });
  const d = p.name === NOM ? p : await p.getDirectoryHandle(NOM, { create: true });
  await db.setDossier(d); await copier();
}
export async function autoriser() { const d = await db.getDossier(); if (d && (await d.requestPermission({ mode: 'readwrite' })) === 'granted') await copier(); }
export async function copier() {
  const d = await db.getDossier(); if (!d || !db.unlocked()) return set({ statut: 'aucun', fichiers: [] });
  try {
    if ((await d.queryPermission({ mode: 'readwrite' })) !== 'granted') return set({ statut: 'permission', fichiers: [] });
    let l = await lister(d); const nom = nomFichier();
    if (!l.includes(nom) && !db.chute && db.nbFiches(db.data)) { // jamais de copie vide ou très réduite à la place d'une bonne
      const w = await (await d.getFileHandle(nom, { create: true })).createWritable(); await w.write(await contenu()); await w.close();
      l = await lister(d); const trop = db.enTrop(l, x => x); for (const n of trop) await d.removeEntry(n); l = l.filter(x => !trop.includes(x));
    }
    set({ statut: 'ok', fichiers: l });
  } catch (e) { console.error('dossier', e); set({ statut: 'erreur', fichiers: [] }); }
}
export async function ouvrir(nom: string): Promise<File> { const d = await db.getDossier(); return (await d.getFileHandle(nom)).getFile(); }
