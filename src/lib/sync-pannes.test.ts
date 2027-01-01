import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
const drive = new Map<string, any>(); let hist: any[] = [], permis = false; const visible = new Map<string, any>(); let n = 0, appels = 0, coupe = Infinity, expire = Infinity, apres: any = null;
const bytes = (b: any) => typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b);
class NeedAuth extends Error {}
const pas = () => { appels++; if (appels >= expire) throw new NeedAuth('expiré'); if (appels >= coupe) throw new Error('réseau coupé'); };
const g = () => ({ NeedAuth, hasToken: () => appels < expire, signIn: async () => 'tok', signOut: async () => {}, forgetToken: () => {}, dossierPermis: () => permis, dossier: async () => 'D', dansDossier: async () => [...visible.values()], versions: async (id: string) => hist.map(({ body, ...v }) => v), downloadVersion: async (_: string, r: string) => hist.find(v => v.id === r)!.body, marquer: () => {}, preload: () => {},
  about: async () => { pas(); return { email: 'c@x', nom: 'C' }; }, list: async () => { pas(); return [...drive.values()].map(({ body, ...f }) => f); },
  download: async (id: string) => { pas(); const b = drive.get(id)!.body; if (apres) { const f = apres; apres = null; await f(); } return b; },
  create: async (name: string, body: any, p?: any, parent?: string) => { pas(); if (parent) { const f = { id: 'v' + ++n, name, body: bytes(body) }; visible.set(f.id, f); return f; } const id = 'f' + ++n; const f = { id, name, version: '1', body: bytes(body), appProperties: p }; drive.set(id, f); return f; },
  update: async (id: string, body: any) => { pas(); const f = drive.get(id)!; f.body = bytes(body); hist.push({ id: 'r' + hist.length, modifiedTime: new Date().toISOString(), size: String(f.body.length), body: f.body }); f.version = String(+f.version + 1); return f; }, remove: async (id: string) => { drive.delete(id); visible.delete(id); } });
async function app(usine = new IDBFactory()) { vi.resetModules(); vi.doMock('./google', g); (globalThis as any).indexedDB = usine; const db = await import('./db'); const sync = await import('./sync'); const store = await import('./store'); return { db, sync, store, usine }; }
const raz = () => { appels = 0; coupe = expire = Infinity; };
describe('synchro : pannes et suppressions', () => {
  it('connexion Google expirée à chaque étape possible : aucune fiche ne disparaît', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.store.ensureDefaults();
    for (let i = 0; i < 5; i++) await a.db.put('animaux', { id: 'a' + i, nom: 'A' + i }); await a.sync.connecter('brouette-violette-42');
    for (let k = 1; k <= 5; k++) for (const mode of ['expire', 'coupe']) { raz(); if (mode === 'expire') expire = k; else coupe = k; await a.db.put('animaux', { id: 'a0', nom: 'v' + k }); await a.sync.synchroniser({ force: true }).catch(() => {}); expect(a.db.all('animaux').length).toBe(5); }
    raz(); const b = await app(a.usine); await b.db.unlock('motdepasse1'); expect(b.db.all('animaux').length).toBe(5); await b.sync.synchroniser({ force: true }); expect(b.db.all('animaux').length).toBe(5);
  }, 60000);
  it('premier envoi interrompu : réessayer plus tard finit par envoyer', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.db.putBlob(new Blob([new Uint8Array([1])])); await a.db.put('animaux', { id: 'rex', nom: 'Rex' });
    coupe = 4; await a.sync.connecter('brouette-violette-42').catch(() => {}); raz();
    const b = await app(a.usine); await b.db.unlock('motdepasse1'); await b.sync.synchroniser({ force: true });
    expect([...drive.values()].some(f => f.name === 'gardienne-donnees.json')).toBe(true);
  }, 60000);
  it('modification faite pendant une synchro : pas écrasée', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); await a.sync.connecter('brouette-violette-42');
    const b = await app(); await b.db.createPassword('motdepasse2'); await b.sync.connecter('brouette-violette-42'); await new Promise(r => setTimeout(r, 5)); await b.db.put('animaux', { id: 'rex', nom: 'Rex tablette' }); await b.sync.synchroniser({ force: true });
    apres = async () => { await new Promise(r => setTimeout(r, 5)); await a.db.put('animaux', { id: 'rex', nom: 'Rex dernier' }); };
    await a.sync.synchroniser({ force: true }); expect(a.db.get('animaux', 'rex').nom).toBe('Rex dernier');
  }, 60000);
  it('la tablette supprime tout, puis synchro : le téléphone garde ses animaux', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); for (const i of ['rex', 'mia', 'neo']) await a.db.put('animaux', { id: i, nom: i }); await a.sync.connecter('brouette-violette-42');
    const b = await app(); await b.db.createPassword('motdepasse2'); await b.sync.connecter('brouette-violette-42'); for (const i of ['rex', 'mia', 'neo']) await b.db.del('animaux', i); await b.sync.synchroniser({ force: true });
    await a.sync.synchroniser({ force: true }); expect(a.db.all('animaux').length).toBe(3); expect(a.sync.getEtat().suppressions).toEqual({ n: 3, sur: 3 });
    await a.sync.garderMesFiches(); await b.sync.synchroniser({ force: true }); expect(b.db.all('animaux').length).toBe(3);
  }, 60000);
  it('copies datées dans Google Drive : gardées et récupérables après suppression', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.db.put('animaux', { id: 'rex', nom: 'Rex' });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (let j = 1; j <= 4; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); if (j === 1) await a.sync.connecter('brouette-violette-42'); else await a.sync.synchroniser({ force: true }); }
      const l = (await a.sync.anciennes()).filter(x => !x.rev); expect(l.map(x => x.date)).toEqual(['2027-01-04', '2027-01-03', '2027-01-02', '2027-01-01']);
      await a.db.del('animaux', 'rex'); await a.db.restaurer(await a.sync.lireAncienne(l[2])); expect(a.db.get('animaux', 'rex').nom).toBe('Rex');
    } finally { vi.useRealTimers(); }
  }, 60000);
  it('les deux appareils vidés par un ancien import : tout revient depuis une ancienne version Google Drive', async () => {
    drive.clear(); hist = []; raz(); const a = await app(); await a.db.createPassword('motdepasse1');
    for (const i of ['rex', 'mia', 'neo']) { await a.db.put('animaux', { id: i, nom: i }); await a.db.put('resas', { id: 'r' + i, animaux: [i], debut: '2027-01-02', fin: '2027-01-03' }); } await a.sync.connecter('brouette-violette-42');
    const b = await app(); await b.db.createPassword('motdepasse2'); await b.sync.connecter('brouette-violette-42'); hist = hist.filter((_, i) => i === 0);
    await b.db.replaceAll({ data: { resas: b.db.data.resas } }); await b.sync.synchroniser({ force: true }); await a.sync.synchroniser({ force: true, accepter: true });
    expect([a.db.all('animaux').length, b.db.all('animaux').length, a.db.all('resas').length]).toEqual([0, 0, 3]);
    expect(a.db.diagnostic()).toMatch(/manque : 3/); expect(a.db.diagnostic()).toMatch(/3 animaux \(d’un seul coup/);
    const l = await a.sync.anciennes(); const v = l.find(x => x.rev === 'r0')!;
    expect(await a.db.restaurer(await a.sync.lireAncienne(v))).toBe(3); await a.sync.synchroniser({ force: true }); await b.sync.synchroniser({ force: true });
    expect([a.db.all('animaux').length, b.db.all('animaux').length]).toEqual([3, 3]);
  }, 60000);
  it('import d’un fichier : une fiche supprimée et sa photo reviennent, et restent après synchro', async () => {
    drive.clear(); hist = []; raz(); const a = await app(); await a.db.createPassword('motdepasse1'); const bk = await import('./backup');
    const p = await a.db.putBlob(new Blob([new Uint8Array([7])], { type: 'image/jpeg' })); await a.db.put('animaux', { id: 'rex', nom: 'Rex', photo: p }); await a.sync.connecter('brouette-violette-42');
    const f = await bk.exportBackup('fichier1'); await a.store.effacerAnimal('rex'); await a.sync.synchroniser({ force: true });
    await bk.importBackup(await bk.readBackup(f, 'fichier1')); await a.sync.synchroniser({ force: true });
    const r = a.db.get('animaux', 'rex'); expect(r.nom).toBe('Rex'); expect((await a.db.getBlobBytes(r.photo))!.bytes).toEqual(new Uint8Array([7]));
  }, 60000);
  it('une photo illisible sur Google Drive : signalée, les fiches et les autres photos passent', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); await a.sync.connecter('brouette-violette-42');
    drive.set('bad', { id: 'bad', name: 'gardienne-fichier-abimee', version: '1', body: new Uint8Array(40) });
    const p = await a.db.putBlob(new Blob([new Uint8Array([5])])); await a.db.put('animaux', { id: 'mia', nom: 'Mia', photo: p }); await a.sync.synchroniser({ force: true });
    expect(a.sync.getEtat()).toMatchObject({ statut: 'ok', abimees: 1 }); expect(drive.has('bad')).toBe(true);
    const b = await app(); await b.db.createPassword('motdepasse2'); await b.sync.connecter('brouette-violette-42'); expect(b.db.get('animaux', 'mia').nom).toBe('Mia'); expect(await b.db.getBlob(p)).not.toBeNull();
  }, 60000);
  it('envoi d’une photo en échec : les fiches partent, la photo est réessayée et l’autre appareil la reçoit', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.sync.connecter('brouette-violette-42'); const b = await app(); await b.db.createPassword('motdepasse2'); await b.sync.connecter('brouette-violette-42'); await a.sync.synchroniser({ force: true });
    const vrai = drive.set; drive.set = function (k: string, f: any) { if (f.name.startsWith('gardienne-fichier-')) throw new Error('plus de place'); return vrai.call(this, k, f); } as any; let p = '';
    try { p = await a.db.putBlob(new Blob([new Uint8Array([5])])); await a.db.put('animaux', { id: 'mia', nom: 'Mia', photo: p }); await a.sync.synchroniser({ force: true }).catch(() => {}); expect(a.sync.getEtat().statut).toBe('erreur'); } finally { drive.set = vrai; }
    await b.sync.synchroniser(); expect(b.db.get('animaux', 'mia').nom).toBe('Mia'); expect(await b.db.getBlob(p)).toBeNull();
    await a.sync.synchroniser(); expect(a.sync.getEtat().statut).toBe('ok'); await b.sync.synchroniser(); expect(await b.db.getBlob(p)).not.toBeNull();
  }, 60000);
  it('suppression partielle sur un autre appareil : 4 passent, 5 demandent confirmation', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); for (let i = 0; i < 100; i++) await a.db.put('animaux', { id: 'a' + i, nom: 'A' }); await a.sync.connecter('brouette-violette-42');
    const b = await app(); await b.db.createPassword('motdepasse2'); await b.sync.connecter('brouette-violette-42');
    for (let i = 0; i < 4; i++) await b.db.del('animaux', 'a' + i); await b.sync.synchroniser({ force: true }); await a.sync.synchroniser({ force: true }); expect(a.db.all('animaux').length).toBe(96);
    for (let i = 4; i < 9; i++) await b.db.del('animaux', 'a' + i); await b.sync.synchroniser({ force: true }); await a.sync.synchroniser({ force: true }); expect(a.db.all('animaux').length).toBe(96); expect(a.sync.getEtat().suppressions).toEqual({ n: 5, sur: 96 }); expect(a.sync.getEtat().message).toContain('animaux : 5');
    await a.sync.synchroniser({ force: true, accepter: true }); expect(a.db.all('animaux').length).toBe(91);
  }, 60000);
  it('lecture seule : rien n’est envoyé ni reçu', async () => {
    drive.clear(); raz(); const a = await app(); await a.db.createPassword('motdepasse1'); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); await a.sync.connecter('brouette-violette-42'); await a.db.setReadonly(true); appels = 0;
    await a.sync.synchroniser({ force: true }); expect(appels).toBe(0); expect(a.sync.getEtat().statut).toBe('lecture');
  }, 60000);
  it('dossier visible Google Drive : 15 fichiers datés, relus avec le mot de passe de synchro', async () => {
    drive.clear(); raz(); permis = true; const a = await app(); await a.db.createPassword('motdepasse1'); await a.db.put('animaux', { id: 'rex', nom: 'Rex' }); vi.useFakeTimers({ toFake: ['Date'] });
    try { for (let j = 1; j <= 17; j++) { vi.setSystemTime(new Date(2027, 0, j, 10)); if (j === 1) await a.sync.connecter('brouette-violette-42'); else await a.sync.synchroniser({ force: true }); } } finally { vi.useRealTimers(); permis = false; }
    expect([...visible.values()].map(f => f.name)).toEqual(Array.from({ length: 15 }, (_, i) => `Sauvegarde La Gardienne 2027-01-${String(i + 3).padStart(2, '0')}.gardienne`));
    const f = new Blob([[...visible.values()][0].body]); const bk = await import('./backup'); await expect(bk.readBackup(f, 'faux-mdp')).rejects.toThrow(/synchronisation/);
    expect((await bk.readBackup(f, 'brouette-violette-42')).data.animaux.rex.nom).toBe('Rex');
  }, 60000);
});
