// Pannes de stockage simulées : aucune ne doit faire perdre ou masquer des données.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
const reouvre = async () => { vi.resetModules(); return import('./db'); };
let usine: any;
beforeEach(() => { usine = new IDBFactory(); (globalThis as any).indexedDB = usine; });
const enPanne = () => { (globalThis as any).indexedDB = { open: () => { const r: any = {}; setTimeout(() => r.onerror?.(new Event('error')), 0); return r; } }; };
async function remplie() { const db = await reouvre(); await db.createPassword('motdepasse1'); await db.put('animaux', { id: 'rex', nom: 'Rex' }); return db; }

describe('protection des données', () => {
  it('stockage momentanément illisible : signale une panne, ne se présente pas comme une appli neuve', async () => {
    await remplie(); enPanne(); const db = await reouvre();
    await expect(db.hasPassword()).rejects.toThrow();
    expect(db.memoire).toBe(false);
  });
  it('créer un mot de passe ne remplace jamais une clé existante', async () => {
    await remplie(); const db = await reouvre();
    await expect(db.createPassword('unautremdp')).rejects.toThrow();
    const db2 = await reouvre(); await db2.unlock('motdepasse1'); expect(db2.get('animaux', 'rex').nom).toBe('Rex');
  });
  it('une écriture ratée ne s’affiche pas comme enregistrée', async () => {
    const db = await remplie(); const p = (await import('fake-indexeddb')).IDBObjectStore.prototype as any;
    const vrai = p.put; p.put = () => { throw new Error('disque plein'); };
    try { await expect(db.put('animaux', { id: 'mia', nom: 'Mia' })).rejects.toThrow(); } finally { p.put = vrai; }
    expect(db.get('animaux', 'mia')).toBeUndefined();
  });
  it('une seule fiche abîmée ne bloque pas toutes les autres', async () => {
    const db = await remplie(); await db.put('animaux', { id: 'mia', nom: 'Mia' });
    await new Promise<void>((ok, ko) => { const r = usine.open('gardienne', 1); r.onsuccess = () => { const t = r.result.transaction('recs', 'readwrite'); t.objectStore('recs').put({ iv: new Uint8Array(12), ct: new Uint8Array(40) }, 'animaux/mia'); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = ko; }; });
    const db2 = await reouvre(); await db2.unlock('motdepasse1'); expect(db2.get('animaux', 'rex').nom).toBe('Rex');
  });
  it('import interrompu : les données d’avant restent intactes', async () => {
    const db = await remplie(); const p = (await import('fake-indexeddb')).IDBObjectStore.prototype as any;
    const vrai = p.put; let n = 0; p.put = function (...a: any[]) { if (this.name === 'recs' && ++n > 1) throw new Error('coupure'); return vrai.apply(this, a); };
    try { await expect(db.replaceAll({ data: { animaux: { a: { id: 'a' }, b: { id: 'b' } } }, blobs: {} })).rejects.toThrow(); } finally { p.put = vrai; }
    const db2 = await reouvre(); await db2.unlock('motdepasse1'); expect(db2.get('animaux', 'rex')?.nom).toBe('Rex');
  });
  it('un fichier de sauvegarde vide ne peut pas écraser des fiches', async () => {
    const db = await remplie(); await expect(db.replaceAll({ data: { settings: { main: { id: 'main' } } }, blobs: {} })).rejects.toThrow(/vide/);
    expect(db.get('animaux', 'rex').nom).toBe('Rex');
  });
  it('import « compléter » : ajoute les fiches manquantes, garde les plus récentes', async () => {
    const db = await remplie(); const vieux = '2020-01-01T00:00:00.000Z';
    await db.completer({ data: { animaux: { rex: { id: 'rex', nom: 'Ancien Rex', updated: vieux }, mia: { id: 'mia', nom: 'Mia', updated: vieux } } } });
    expect(db.get('animaux', 'rex').nom).toBe('Rex'); expect(db.get('animaux', 'mia').nom).toBe('Mia');
  });
  it('copie automatique : une par jour, restaurable après une suppression, photos gardées', async () => {
    const db = await remplie(); const p = await db.putBlob(new Blob([new Uint8Array([7])], { type: 'image/jpeg' }));
    await db.copier(); await db.copier(); expect((await db.copies()).length).toBe(1);
    await db.del('animaux', 'rex'); await db.put('animaux', { id: 'mia', nom: 'Mia' });
    await db.restaurer(await db.lireCopie((await db.copies())[0].id), true);
    expect(db.get('animaux', 'rex').nom).toBe('Rex'); expect(db.get('animaux', 'mia')).toBeUndefined();
    expect(db.tomb['animaux/rex']).toBeUndefined(); expect(await db.getBlob(p)).not.toBeNull();
    expect((await db.copies()).map(c => c.motif).sort()).toEqual(['auto', 'avant']);
  });
  it('base fermée par Android en arrière-plan : l’écriture suivante aboutit', async () => {
    const db = await remplie(); const p = (await import('fake-indexeddb')).IDBDatabase.prototype as any; const vrai = p.transaction; let n = 0;
    p.transaction = function (...a: any[]) { if (n++ === 0) throw new Error('InvalidStateError'); return vrai.apply(this, a); };
    try { await db.put('animaux', { id: 'mia', nom: 'Mia' }); } finally { p.transaction = vrai; }
    const db2 = await reouvre(); await db2.unlock('motdepasse1'); expect(db2.get('animaux', 'mia').nom).toBe('Mia');
  });
  it('rotation sur 3 jours : le jour 4 remplace le jour 1 ; une chute brutale garde les bonnes copies', async () => {
    const db = await remplie(); for (let i = 0; i < 5; i++) await db.put('animaux', { id: 'a' + i, nom: 'A' + i });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (let j = 1; j <= 5; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await db.copier(); }
      const jours = async () => (await db.copies()).filter(c => c.motif === 'auto').map(c => db.jour(new Date(c.date)).slice(-2));
      expect(await jours()).toEqual(['05', '04', '03']);
      for (let i = 0; i < 5; i++) await db.del('animaux', 'a' + i);
      for (let j = 6; j <= 9; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await db.copier(); }
      expect(await jours()).toEqual(['05', '04', '03']); expect(db.chute).toMatchObject({ avant: 6, apres: 1 });
      expect(await db.restaurer(await db.lireCopie(db.chute!.copie.id))).toBe(5); expect(db.all('animaux').length).toBe(6); expect(db.chute).toBeNull();
    } finally { vi.useRealTimers(); }
  });
});
