// Deux appareils simulés (deux bases IndexedDB distinctes) et un faux Google Drive en mémoire.
import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
const drive = new Map<string, { id: string; name: string; version: string; body: Uint8Array; appProperties?: any }>(); let n = 0;
const bytes = (b: any) => typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b);
const fakeGoogle = () => ({
  NeedAuth: class extends Error {}, hasToken: () => true, signIn: async () => 'tok', signOut: async () => {}, forgetToken: () => {}, dossierPermis: () => false, marquer: () => {}, preload: () => {},
  about: async () => ({ email: 'cliente@gmail.com', nom: 'Cliente' }),
  list: async () => [...drive.values()].map(({ body, ...f }) => f),
  download: async (id: string) => drive.get(id)!.body,
  create: async (name: string, body: any, appProperties?: any) => { const id = 'f' + ++n; const f = { id, name, version: '1', body: bytes(body), appProperties }; drive.set(id, f); return f; },
  update: async (id: string, body: any) => { const f = drive.get(id)!; f.body = bytes(body); f.version = String(+f.version + 1); return f; },
  remove: async (id: string) => { drive.delete(id); },
});
async function appareil() {
  vi.resetModules(); vi.doMock('./google', fakeGoogle);
  (globalThis as any).indexedDB = new IDBFactory();
  const db = await import('./db'); const sync = await import('./sync'); const store = await import('./store');
  return { db, sync, store };
}
describe('synchronisation entre deux appareils', () => {
  it('téléphone existant puis tablette neuve : tout est conservé, envoyé et récupéré, dans les deux sens', async () => {
    const tel = await appareil();
    await tel.db.createPassword('motdepasse1'); await tel.store.ensureDefaults();
    await tel.store.saveSettings({ nom: 'Martine' });
    const photo = await tel.db.putBlob(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }));
    const rex = await tel.db.put('animaux', { nom: 'Rex', photo });
    await tel.sync.connecter('brouette-violette-42');
    expect([...drive.values()].map(f => f.name).sort()).toEqual(['gardienne-copie-' + tel.db.jour() + '.json', 'gardienne-donnees.json', 'gardienne-fichier-' + photo]);
    expect(new TextDecoder().decode([...drive.values()].find(f => f.name.endsWith('.json'))!.body)).not.toContain('Rex'); // chiffré

    const tab = await appareil();
    await tab.db.createPassword('autre-mdp-tablette'); await tab.store.ensureDefaults();
    await expect(tab.sync.connecter('mauvais12')).rejects.toThrow(/ne correspond pas/);
    await tab.sync.connecter('brouette-violette-42');
    expect(tab.db.get('animaux', rex.id).nom).toBe('Rex');
    expect(tab.store.settings().nom).toBe('Martine');
    expect((await tab.db.getBlobBytes(photo))!.bytes).toEqual(new Uint8Array([1, 2, 3]));

    // modification sur la tablette, suppression d'une fiche, retour sur le téléphone
    await tab.db.put('animaux', { ...tab.db.get('animaux', rex.id), nom: 'Rex le grand' });
    const mia = await tab.db.put('animaux', { nom: 'Mia' });
    await tab.sync.synchroniser({ force: true });
    await tel.sync.synchroniser({ force: true });
    // (le téléphone utilise son module : les deux modules partagent le faux Drive)
    expect(tel.db.get('animaux', rex.id).nom).toBe('Rex le grand'); expect(tel.db.get('animaux', mia.id).nom).toBe('Mia');
    await tel.db.del('animaux', mia.id); await tel.db.delBlob(photo);
    await tel.sync.synchroniser({ force: true }); await tab.sync.synchroniser({ force: true });
    expect(tab.db.get('animaux', mia.id)).toBeUndefined(); expect(await tab.db.getBlobBytes(photo)).toBeNull();
    expect([...drive.values()].some(f => f.name.includes(photo))).toBe(false);
  }, 60000);
  it('téléphone vidé puis reconnecté : Google Drive n’est pas écrasé et tout revient', async () => {
    drive.clear(); const a = await appareil(); await a.db.createPassword('motdepasse1'); await a.store.ensureDefaults();
    const rex = await a.db.put('animaux', { nom: 'Rex' }); await a.sync.connecter('brouette-violette-42');
    const b = await appareil(); await b.db.createPassword('nouveau-mdp'); await b.store.ensureDefaults(); await b.sync.connecter('brouette-violette-42');
    expect(b.db.get('animaux', rex.id).nom).toBe('Rex');
    await a.sync.synchroniser({ force: true }); expect(a.db.get('animaux', rex.id).nom).toBe('Rex');
  }, 60000);
});
