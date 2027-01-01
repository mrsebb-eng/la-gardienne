// Mot de passe, code de récupération, rechiffrement, brouillons, journal, notifications et clé de synchro changée.
import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { faible, nouveauCode, normCode } from './mdp';
Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
const drive = new Map<string, any>(); let n = 0; const bytes = (b: any) => typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b); let coupe = Infinity, appels = 0;
const pas = () => { if (++appels >= coupe) throw new Error('réseau coupé'); };
class NeedAuth extends Error {}
const g = () => ({ NeedAuth, hasToken: () => true, signIn: async () => 't', signOut: async () => {}, forgetToken: () => {}, dossierPermis: () => false, versions: async () => [], marquer: () => {}, preload: () => {}, about: async () => ({ email: 'cliente@exemple.be' }),
  list: async () => { pas(); return [...drive.values()].map(({ body, ...f }) => f); }, download: async (id: string) => { pas(); return drive.get(id)!.body; }, create: async (name: string, body: any, p?: any) => { pas(); const id = 'f' + ++n; const f = { id, name, version: '1', body: bytes(body), appProperties: p }; drive.set(id, f); return f; },
  update: async (id: string, body: any) => { pas(); const f = drive.get(id)!; f.body = bytes(body); f.version = String(+f.version + 1); return f; }, remove: async (id: string) => { drive.delete(id); } });
async function app(usine = new IDBFactory()) { vi.resetModules(); vi.doMock('./google', g); (globalThis as any).indexedDB = usine; return { db: await import('./db'), sync: await import('./sync'), usine }; }
const brut = (usine: IDBFactory, base: string, st: string) => new Promise<any[]>(ok => { const r = usine.open(base); r.onsuccess = () => { const q = r.result.transaction(st).objectStore(st).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; });
const A = 'brouette-violette-42', B = 'parapluie-orange-77';
describe('sécurité', () => {
  it('mots de passe faciles refusés, bons acceptés', () => {
    for (const p of ['court', '123456789012', 'motdepasse2026', 'azertyuiop12', 'aaaaaaaaaaaa', 'Gardienne2027!', 'abcdefghijklmn', 'Bonjour12345']) expect(faible(p), p).not.toBe('');
    for (const p of ['tasse girafe velours pluie', A, B, 'Kx7#pQ2!vLm9']) expect(faible(p), p).toBe('');
    const c = nouveauCode(); expect(c).toMatch(/^([0-9A-Z]{5}-){4}[0-9A-Z]{5}$/); expect(normCode(c.toLowerCase().replace(/-/g, ' '))).toBe(c.replace(/-/g, ''));
  });
  it('changer le mot de passe rechiffre tout ; l’ancien n’ouvre plus rien, même avec l’ancienne clé', async () => {
    const a = await app(); await a.db.createPassword(A); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); const p = await a.db.putBlob(new Blob([new Uint8Array([7, 8])])); await a.db.copier(); await a.db.setSync({ email: 'x@y.be', raw: new Uint8Array(32).fill(3) });
    const { cle } = await a.db.pourFichier(); const { decBytes } = await import('./crypto');
    await expect(a.db.changePassword('faux', B)).rejects.toThrow('incorrect'); await a.db.changePassword(A, B); await a.db.rechiffrer(); await a.db.put('animaux', { id: 'mia', nom: 'Mia' });
    for (const [base, st] of [['gardienne', 'recs'], ['gardienne', 'blobs'], ['gardienne-copies', 'copies']]) for (const v of await brut(a.usine, base, st)) await expect(decBytes(cle, v.e || v)).rejects.toThrow();
    const b = await app(a.usine); await expect(b.db.unlock(A)).rejects.toThrow('incorrect'); await b.db.unlock(B); expect(b.db.illisibles).toBe(0); expect(b.db.all('animaux').length).toBe(2); expect((await b.db.getBlobBytes(p))!.bytes[1]).toBe(8);
    expect((await b.db.getSync())!.raw[0]).toBe(3); expect((await b.db.lireCopie((await b.db.copies())[0].id)).animaux.rex.nom).toBe('Rex');
  }, 60000);
  it('rechiffrement interrompu : tout reste lisible et reprend à l’ouverture ; une fiche supprimée ne revient pas', async () => {
    const a = await app(); await a.db.createPassword(A); for (let i = 0; i < 20; i++) await a.db.put('animaux', { id: 'a' + i, nom: 'A' + i }); await a.db.changePassword(A, B); await a.db.del('animaux', 'a19');
    const b = await app(a.usine); await b.db.unlock(B); await b.db.rechiffrer(); expect(b.db.all('animaux').length).toBe(19); const c = await app(a.usine); await c.db.unlock(B); expect(c.db.illisibles).toBe(0); expect(c.db.get('animaux', 'a19')).toBeFalsy();
    await c.db.changePassword(B, A); await c.db.changePassword(A, B); const d = await app(a.usine); await d.db.unlock(B); expect(d.db.illisibles).toBe(0); expect(d.db.all('animaux').length).toBe(19);
  }, 60000);
  it('code de récupération : ouvre, change le mot de passe, survit à un changement, l’ancien code est annulé', async () => {
    const a = await app(); await a.db.createPassword(A); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); expect(a.db.aCode).toBe(false); const c1 = await a.db.creerCode(), c2 = await a.db.creerCode(); await a.db.changePassword(A, B); await a.db.rechiffrer();
    const b = await app(a.usine); expect(await b.db.codePossible()).toBe(true); await expect(b.db.ouvrirAvecCode(c1, A)).rejects.toThrow('incorrect'); await b.db.ouvrirAvecCode(c2.toLowerCase(), A); expect(b.db.get('animaux', 'rex').nom).toBe('Rex');
    const c = await app(a.usine); await expect(c.db.unlock(B)).rejects.toThrow('incorrect'); await c.db.unlock(A); expect(c.db.aCode).toBe(true); expect(JSON.stringify(await brut(a.usine, 'gardienne', 'meta'))).not.toContain(c2.replace(/-/g, ''));
  }, 60000);
  it('brouillon et adresse e-mail : jamais en clair', async () => {
    const m = new Map<string, string>(); const ss: any = new Proxy({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
    vi.stubGlobal('sessionStorage', ss); try {
      m.set('brouillon-animal-vieux', JSON.stringify({ nom: 'Ancien' })); const a = await app(); await a.db.createPassword(A); await a.db.ecrireBrouillon('animal-new', { nom: 'Secret' }); await a.db.setSync({ email: 'cliente@exemple.be', raw: new Uint8Array(32) });
      expect([...m.values()].join()).not.toMatch(/Secret|Ancien/); expect(JSON.stringify(await brut(a.usine, 'gardienne', 'meta'))).not.toContain('exemple.be');
      const b = await app(a.usine); await b.db.unlock(A); expect(b.db.lireBrouillon('animal-new').nom).toBe('Secret'); expect(b.db.lireBrouillon('animal-vieux').nom).toBe('Ancien'); expect((await b.db.getSync())!.email).toBe('cliente@exemple.be');
      b.db.oublierBrouillon('animal-new'); await b.db.ecrireBrouillon('animal-z', 1); expect(m.has('brouillon-animal-new')).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  }, 60000);
  it('journal : suppressions regroupées, aucun nom, gardé après un import qui remplace, purgé après 12 mois', async () => {
    const a = await app(); await a.db.createPassword(A); for (const i of ['Rex', 'Mia', 'Neo']) await a.db.put('animaux', { id: i, nom: i }); await a.db.del('animaux', 'Rex'); await a.db.del('animaux', 'Mia');
    const s = a.db.all('actions').filter(x => x.type === 'suppression'); expect(s.length).toBe(1); expect(s[0].n).toEqual({ animaux: 2 }); expect(a.db.ligneAction(s[0])).toMatch(/Suppression · animaux : 2$/);
    const { importBackup } = await import('./backup'); await importBackup({ data: { animaux: { z: { id: 'z', nom: 'Zoé', updated: '2026-01-01' } } } }, true); const t = a.db.all('actions'); expect(t.map(x => x.type)).toEqual(expect.arrayContaining(['creation', 'suppression', 'import'])); expect(a.db.diagnostic()).toContain('tout remplacé'); expect(JSON.stringify(t)).not.toMatch(/Mia|Zoé/);
    await a.db.purgerJournal(-1); expect(a.db.all('actions').length).toBe(0);
  }, 60000);
  it('notification discrète : aucun nom', async () => {
    await app(); const { texteNotif } = await import('./notifs'); expect(texteNotif({ texte: 'Arrivée de Rex chez Dupont', ev: 'arrivee' } as any)).toBe('Arrivée à préparer. Ouvre l’application pour le détail.');
  });
  it('appareil perdu : nouvelle clé, l’autre appareil attend le nouveau mot de passe et n’écrase rien', async () => {
    drive.clear(); coupe = Infinity; const a = await app(); await a.db.createPassword(A); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); const p = await a.db.putBlob(new Blob([new Uint8Array([5])])); await expect(a.sync.connecter('motdepasse123')).rejects.toThrow('deviner'); await a.sync.connecter(A);
    const b = await app(); await b.db.createPassword(B); await b.sync.connecter(A); expect(b.db.get('animaux', 'rex').nom).toBe('Rex');
    await a.sync.changerCle(B); expect(a.sync.getEtat().statut).toBe('ok'); await a.db.put('animaux', { id: 'mia', nom: 'Mia' }); await a.sync.synchroniser({ force: true });
    const main = () => [...drive.values()].find(f => f.name === 'gardienne-donnees.json'); const v = main().version; await b.db.put('animaux', { id: 'neo', nom: 'Neo' }); await b.sync.synchroniser({ force: true }).catch(() => {}); expect(b.sync.getEtat().statut).toBe('cle'); expect(main().version).toBe(v); expect(b.db.get('animaux', 'mia')).toBeFalsy();
    await expect(b.sync.connecter(A)).rejects.toThrow('ne correspond pas'); await b.sync.connecter(B); expect(b.sync.getEtat().statut).toBe('ok'); expect(b.db.get('animaux', 'mia').nom).toBe('Mia'); await a.sync.synchroniser({ force: true }); expect(a.db.get('animaux', 'neo').nom).toBe('Neo');
    const c = await app(); await c.db.createPassword(A); await c.sync.connecter(B); expect(c.db.all('animaux').length).toBe(3); expect((await c.db.getBlobBytes(p))!.bytes[0]).toBe(5); // ancienne photo lisible par un nouvel appareil
  }, 60000);
  it('changement de clé coupé à chaque étape : la synchro suivante le termine, rien n’est perdu', async () => {
    for (let k = 1; k <= 6; k++) { drive.clear(); coupe = Infinity; const a = await app(); await a.db.createPassword(A); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); await a.sync.connecter(A); appels = 0; coupe = k; await a.sync.changerCle(B).catch(() => {}); coupe = Infinity;
      const b = await app(a.usine); await b.db.unlock(A); await b.sync.synchroniser({ force: true }); expect(b.sync.getEtat().statut, 'étape ' + k).toBe('ok'); const c = await app(); await c.db.createPassword(A); await c.sync.connecter(B).catch(() => c.sync.connecter(A)); expect(c.db.get('animaux', 'rex').nom).toBe('Rex'); }
  }, 120000);
});
