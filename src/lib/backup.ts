// @ts-nocheck
import { noter, dumpAll, replaceAll, completer, copier, SCHEMA } from './db';
import { kek, rand, encBytes, decBytes, b64, unb64, enc, dec, gzip, gunzip, ITER } from './crypto';
import { lireFichier } from './dossier';
const MAGIC = enc.encode('GARDIENNE-SAUV1');
export async function exportBackup(pw: string): Promise<Blob> {
  const d = await dumpAll();
  const json = JSON.stringify({ app: 'la-gardienne', schema: SCHEMA, date: new Date().toISOString(), data: d.data, blobs: Object.fromEntries(Object.entries(d.blobs).map(([k, v]) => [k, { type: v.type, b64: b64(v.bytes) }])) });
  const salt = rand(16); const k = await kek(pw, salt, ITER); const e = await encBytes(k, await gzip(enc.encode(json)));
  await noter('export', {}, 'sauvegarde complète'); return new Blob([MAGIC, salt, e.iv, e.ct], { type: 'application/octet-stream' });
}
export async function readBackup(file: Blob, pw: string) {
  const u = new Uint8Array(await file.arrayBuffer());
  if (u[0] === 123) { // fichier du dossier « Sauvegardes La Gardienne »
    let j: any; try { j = JSON.parse(dec.decode(u)); } catch { /* */ } if (!['la-gardienne-copie', 'la-gardienne-sync'].includes(j?.app)) throw new Error("Ce fichier n'est pas une sauvegarde de La Gardienne.");
    if (j.schema > SCHEMA) throw new Error("Cette sauvegarde vient d'une version plus récente de l'application. Mettez l'application à jour d'abord."); return lireFichier(j, pw);
  }
  if (dec.decode(u.subarray(0, MAGIC.length)) !== 'GARDIENNE-SAUV1') throw new Error("Ce fichier n'est pas une sauvegarde de La Gardienne.");
  const o = MAGIC.length; const salt = u.subarray(o, o + 16), iv = u.subarray(o + 16, o + 28), ct = u.subarray(o + 28);
  let plain: Uint8Array; try { plain = await decBytes(await kek(pw, salt, ITER), { iv, ct }); } catch { throw new Error('Mot de passe du fichier incorrect.'); }
  const j = JSON.parse(dec.decode(await gunzip(plain)));
  if (j.schema > SCHEMA) throw new Error("Cette sauvegarde vient d'une version plus récente de l'application. Mettez l'application à jour d'abord.");
  return j;
}
export async function importBackup(j: any, remplacer = false) {
  const blobs: Record<string, { type: string; bytes: Uint8Array }> = {};
  for (const [k, v] of Object.entries<any>(j.blobs || {})) blobs[k] = { type: v.type, bytes: unb64(v.b64) };
  await copier('avant'); // retour en arrière possible
  if (remplacer) await replaceAll({ data: j.data, ...(j.blobs && Object.keys(j.blobs).length ? { blobs } : {}) }); else await completer({ data: j.data, blobs });
  const n: Record<string, number> = {}; for (const c of ['animaux', 'maitres', 'resas', 'decomptes', 'paiements']) { const t = Object.keys(j.data?.[c] || {}).length; if (t) n[c] = t; }
  await noter('import', n, remplacer ? 'tout remplacé' : 'ajout, rien de supprimé');
}
export const resume = (j: any) => ({ date: j.date, animaux: Object.keys(j.data?.animaux || {}).length, maitres: Object.keys(j.data?.maitres || {}).length, resas: Object.keys(j.data?.resas || {}).length, photos: Object.keys(j.blobs || {}).length });
