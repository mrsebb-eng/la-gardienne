// Suppression définitive d'un animal archivé.
import { describe, it, expect } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
(globalThis as any).indexedDB = new IDBFactory();
const db = await import('./db'); const store = await import('./store');
describe('effacerAnimal', () => {
  it('supprime la fiche, les photos, le journal et nettoie liens, ententes, réservations et attentes', async () => {
    await db.createPassword('motdepasse1');
    const photo = await db.putBlob(new Blob([new Uint8Array([1])], { type: 'image/jpeg' }));
    const rex = await db.put('animaux', { nom: 'Rex', photo, galerie: [photo], archive: true });
    const max = await db.put('animaux', { nom: 'Max', liens: [{ id: rex.id, type: 'famille' }], ententes: { [rex.id]: { n: 'mal' } } });
    await db.put('journal', { animalId: rex.id, photos: [] });
    const r1 = await db.put('resas', { animaux: [rex.id, max.id], debut: '2026-01-01', fin: '2026-01-02' });
    const r2 = await db.put('resas', { animaux: [rex.id], debut: '2026-02-01', fin: '2026-02-02' });
    const w = await db.put('attente', { animaux: [rex.id], debut: '2027-01-01' });
    const d = await db.put('decomptes', { animaux: [rex.id], animauxNoms: ['Rex'], numero: '1' });
    await store.effacerAnimal(rex.id);
    expect(db.get('animaux', rex.id)).toBeFalsy();
    expect(await db.getBlob(photo)).toBeNull();
    expect(db.all('journal').length).toBe(0);
    const m = db.get('animaux', max.id); expect(m.liens).toEqual([]); expect(m.ententes).toEqual({});
    expect(db.get('resas', r1.id).animaux).toEqual([max.id]);
    expect(db.get('resas', r2.id)).toMatchObject({ animaux: [], anonyme: true });
    expect(db.get('attente', w.id)).toBeFalsy();
    expect(db.get('decomptes', d.id).animauxNoms).toEqual(['Rex']);
  });
});
