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
  it('rotation : 7 jours puis une copie par semaine ; une chute brutale garde les bonnes copies', async () => {
    const db = await remplie(); for (let i = 0; i < 5; i++) await db.put('animaux', { id: 'a' + i, nom: 'A' + i });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (let j = 1; j <= 5; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await db.copier(); }
      const jours = async () => (await db.copies()).filter(c => c.motif === 'auto').map(c => db.jour(new Date(c.date)).slice(-2));
      expect(await jours()).toEqual(['05', '04', '03', '02', '01']);
      for (let i = 0; i < 5; i++) await db.del('animaux', 'a' + i);
      for (let j = 6; j <= 9; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await db.copier(); }
      expect(await jours()).toEqual(['05', '04', '03', '02', '01']); expect(db.chute).toMatchObject({ avant: 6, apres: 1 });
      expect(await db.restaurer(await db.lireCopie(db.chute!.copie.id))).toBe(5); expect(db.all('animaux').length).toBe(6); expect(db.chute).toBeNull();
    } finally { vi.useRealTimers(); }
  });
  it('60 jours d’ouverture : 7 copies quotidiennes et 4 hebdomadaires, environ un mois en arrière', async () => {
    const db = await remplie(); vi.useFakeTimers({ toFake: ['Date'] });
    try { for (let j = 1; j <= 60; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await db.copier(); }
      const l = await db.copies(); expect(l.length).toBe(11); const age = (Date.now() - Date.parse(l[10].date)) / 864e5; expect(age).toBeGreaterThan(25); expect(age).toBeLessThan(36);
    } finally { vi.useRealTimers(); }
  }, 60000);
  it('perte partielle (5 fiches sur 41) : alerte gardée jusqu’à la réponse, les copies continuent', async () => {
    const db = await remplie(); for (let i = 0; i < 40; i++) await db.put('animaux', { id: 'a' + i, nom: 'A' + i }); vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2027, 0, 1, 10)); await db.copier(); for (let i = 0; i < 4; i++) await db.del('animaux', 'a' + i); await db.copier(); expect(db.chute).toBeNull();
      await db.del('animaux', 'a4'); await db.copier(); expect(db.chute).toMatchObject({ avant: 41, apres: 36, grave: false });
      for (let j = 2; j <= 20; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await db.copier(); expect(db.chute?.avant).toBe(41); }
      expect(db.jour(new Date((await db.copies())[0].date))).toBe('2027-01-20');
      expect(await db.restaurer(await db.lireCopie(db.chute!.copie.id))).toBe(5); expect(db.chute).toBeNull();
      for (let i = 0; i < 5; i++) await db.del('animaux', 'a' + i); vi.setSystemTime(new Date(2027, 0, 21, 10)); await db.copier(); expect(db.chute).not.toBeNull();
      await db.copier('auto', true); expect(db.chute).toBeNull(); vi.setSystemTime(new Date(2027, 0, 22, 10)); await db.copier(); expect(db.chute).toBeNull();
    } finally { vi.useRealTimers(); }
  }, 60000);
  it('lecture seule : aucune suppression, photo, restauration ni import', async () => {
    const db = await remplie(); const p = await db.putBlob(new Blob([new Uint8Array([7])])); await db.copier(); const c = await db.lireCopie((await db.copies())[0].id); await db.setReadonly(true);
    const avant = JSON.stringify(db.data); const store = await import('./store');
    for (const f of [() => db.del('animaux', 'rex'), () => db.delBlob(p), () => db.putBlob(new Blob([new Uint8Array([1])])), () => db.restaurer(c), () => db.restaurer(c, true), () => db.replaceAll({ data: c }), () => db.completer({ data: c }), () => store.effacerAnimal('rex')]) await expect(f()).rejects.toThrow('lecture seule');
    expect(JSON.stringify(db.data)).toBe(avant); expect(db.tomb).toEqual({}); expect(await db.getBlob(p)).not.toBeNull();
    await expect(store.archiveAttentes()).resolves.toBeUndefined();
  });
  const sansCle = async (avecDouble: boolean) => {
    const ouvre = (n: string) => new Promise<IDBDatabase>(ok => { const r = indexedDB.open(n, 1); r.onsuccess = () => ok(r.result); });
    for (const [n, s] of [['gardienne', 'meta'], ...(avecDouble ? [] : [['gardienne-cle', 'cle']])]) { const d = await ouvre(n); await new Promise<void>(ok => { const t = d.transaction(s, 'readwrite'); t.objectStore(s).delete('auth'); t.oncomplete = () => ok(); }); d.close(); }
  };
  it('clé disparue : reprise depuis son double, avec le dernier mot de passe', async () => {
    const db = await remplie(); await db.changePassword('motdepasse1', 'nouveaupass2'); await sansCle(true);
    const b = await reouvre(); expect(await b.hasPassword()).toBe(true); await b.unlock('nouveaupass2'); expect(b.get('animaux', 'rex').nom).toBe('Rex');
  });
  it('clé et double disparus : jamais « nouvelle appli », et repartir d’une sauvegarde reste possible', async () => {
    const db = await remplie(); const s = { data: JSON.parse(JSON.stringify(db.data)) }; await sansCle(false);
    const b = await reouvre(); await expect(b.hasPassword()).rejects.toBeInstanceOf(b.CleManquante);
    await b.createPassword('autrepasse3'); expect(b.illisibles).toBe(1); await b.completer(s); expect(b.get('animaux', 'rex').nom).toBe('Rex'); expect(b.illisibles).toBe(0);
  });
});
