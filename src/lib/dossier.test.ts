// Dossier du téléphone simulé : création, rotation, relecture sur une appli neuve, accès retiré.
import { it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
const fichiers = new Map<string, string>(); let permission = 'granted';
const faux: any = { keys: async function* () { yield* [...fichiers.keys()]; }, queryPermission: async () => permission, removeEntry: async (n: string) => { fichiers.delete(n); },
  getFileHandle: async (n: string) => ({ createWritable: async () => ({ write: async (t: string) => { fichiers.set(n, t); }, close: async () => {} }), getFile: async () => new Blob([fichiers.get(n)!]) }) };
async function app() { vi.doUnmock('./db'); vi.resetModules(); (globalThis as any).indexedDB = new IDBFactory(); const db = await import('./db'); vi.doMock('./db', () => ({ ...db, get data() { return db.data; }, get chute() { return db.chute; }, getDossier: async () => faux })); return { db, dossier: await import('./dossier'), backup: await import('./backup') }; }
it('15 jours gardés, lisible avec le mot de passe de l’appli, suspendu si vide ou sans accès', async () => {
  const a = await app(); await a.db.createPassword('motdepasse1'); await a.dossier.copier(); expect(fichiers.size).toBe(0);
  await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); fichiers.set('photo.jpg', 'à elle');
  vi.useFakeTimers({ toFake: ['Date'] }); try { for (let j = 1; j <= 17; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); await a.dossier.copier(); } } finally { vi.useRealTimers(); }
  expect([...fichiers.keys()].sort()).toEqual([...Array.from({ length: 15 }, (_, i) => `Sauvegarde La Gardienne 2027-01-${String(i + 3).padStart(2, '0')}.gardienne`), 'photo.jpg']);
  const f = new Blob([fichiers.get('Sauvegarde La Gardienne 2027-01-17.gardienne')!]); expect(await f.text()).not.toContain('Rex');
  permission = 'prompt'; await a.dossier.copier(); expect(a.dossier.getEtat().statut).toBe('permission');
  const b = await app(); await b.db.createPassword('tout-autre-mdp'); await b.backup.importBackup(await b.backup.readBackup(f, 'motdepasse1')); expect(b.db.get('animaux', 'rex').nom).toBe('Rex');
}, 30000);
