import { describe, it, expect } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { calcGarde, total, partFor, prixFusion, texteTarifs, DEFAULT_TRANCHES as T } from './pricing';
import { holidays, easter } from './dates';
(globalThis as any).indexedDB = new IDBFactory();
const db = await import('./db'); const store = await import('./store');
const chien = { semaine: 15, weekend: 20, ferie: 20 };
describe('décomptes', () => {
  it('Néo 130 €', () => expect(total(calcGarde('2026-10-21', '18:30', '2026-10-29', '18:30', chien))).toBe(130));
  it('Vany 180 €', () => expect(total(calcGarde('2026-08-22', '20:00', '2026-09-02', '20:00', chien))).toBe(180));
  it('Tango 110 €', () => expect(total(calcGarde('2026-12-21', '09:30', '2026-12-27', '14:00', chien))).toBe(110));
  it('bornes', () => {
    expect(partFor(T.arrivee, '11:59')).toBe(1); expect(partFor(T.arrivee, '12:00')).toBe(.5);
    expect(partFor(T.arrivee, '18:59')).toBeCloseTo(1 / 3); expect(partFor(T.arrivee, '19:00')).toBe(0);
    expect(partFor(T.depart, '11:59')).toBeCloseTo(1 / 3); expect(partFor(T.depart, '19:00')).toBe(1);
  });
});
describe('fériés', () => {
  it('Pâques', () => { expect(easter(2027)).toBe('2027-03-28'); expect(easter(2026)).toBe('2026-04-05'); expect(easter(2028)).toBe('2028-04-16'); });
  it('2027', () => { const h = holidays(2027); expect(h['2027-03-29']).toBe('Lundi de Pâques'); expect(h['2027-05-06']).toBe('Ascension'); expect(h['2027-05-17']).toBe('Lundi de Pentecôte'); expect(Object.keys(h).length).toBe(10); });
  it('2026/2028', () => { expect(holidays(2026)['2026-05-14']).toBe('Ascension'); expect(holidays(2028)['2028-06-05']).toBe('Lundi de Pentecôte'); });
});
describe('prix par animal', () => {
  it('une case vide garde le tarif général, 0 est un vrai prix', () => {
    expect(prixFusion(undefined, chien)).toEqual(chien);
    expect(prixFusion({ semaine: 12, weekend: null }, chien)).toEqual({ semaine: 12, weekend: 20, ferie: 20 });
    expect(prixFusion({ semaine: 0 }, chien).semaine).toBe(0);
  });
  it('texte du décompte : noms seulement si les prix diffèrent', () => {
    const l = (nom: string, prix: any, typeId = 'garde-chien') => ({ typeId, label: typeId === 'garde-chien' ? 'Garde de chien' : 'Garde de chat', chien: typeId === 'garde-chien', unite: 'jour', nom, prix });
    const general = [{ t: '15euros/jour en semaine' }, { t: '20euros les samedis, dimanches et jours fériés', hl: true }];
    expect(texteTarifs([l('Rex', chien)])).toEqual(general);
    expect(texteTarifs([l('Rex', chien), l('Max', chien)])).toEqual(general);
    const p12 = { semaine: 12, weekend: 12, ferie: 12 };
    expect(texteTarifs([l('Rex', p12)])).toEqual([{ t: '12€/jour' }]);
    expect(texteTarifs([l('Rex', p12), l('Max', chien)]).map(x => x.t)).toEqual(['Rex : 12€/jour', 'Max : 15euros/jour en semaine', 'Max : 20euros les samedis, dimanches et jours fériés']);
    expect(texteTarifs([l('Rex', p12), l('Mia', { semaine: 6, weekend: 6, ferie: 6 }, 'garde-chat')]).map(x => x.t)).toEqual(['Garde de chien : 12€/jour', 'Garde de chat : 6€/jour']);
    expect(texteTarifs([l('Rex', { semaine: null, weekend: null, ferie: null })])).toEqual([]);
  });
  it('appliqué aux séjours, sans toucher aux anciennes fiches ni aux prix déjà figés', async () => {
    await db.createPassword('motdepasse-long-1'); await store.ensureDefaults();
    const rex = await db.put('animaux', { nom: 'Rex', espece: 'chien', maitres: [], couleur: '#123456' });
    const max = await db.put('animaux', { nom: 'Max', espece: 'chien', maitres: [] });
    const mia = await db.put('animaux', { nom: 'Mia', espece: 'chat', maitres: [] });
    const sejour = (animaux: string[], typeId = 'garde-chien') => ({ typeId, animaux, debut: '2026-10-21', hDebut: '18:30', fin: '2026-10-29', hFin: '18:30', statut: 'confirmee' });
    const ancien = await store.saveResa(sejour([rex.id])); expect(ancien.montant).toBe(130);
    await store.saveTarifsAnimal(rex.id, { 'garde-chien': { semaine: 12, weekend: null, ferie: null }, promenade: { semaine: 8 }, rencontre: { semaine: null } });
    expect(store.animal(rex.id)).toMatchObject({ nom: 'Rex', couleur: '#123456', tarifs: { 'garde-chien': { semaine: 12, weekend: null, ferie: null }, promenade: { semaine: 8, weekend: null, ferie: null } } });
    expect(store.animal(rex.id).tarifs.rencontre).toBeUndefined();
    const neuf = await store.saveResa(sejour([rex.id, max.id]));
    expect(neuf.prixFiges[rex.id]).toEqual({ semaine: 12, weekend: 20, ferie: 20 }); expect(neuf.prixFiges[max.id]).toEqual(chien);
    expect(total(store.lignesResa(neuf, rex.id))).toBe(112); expect(neuf.montant).toBe(242);
    expect(store.montantResa(db.get('resas', ancien.id))).toBe(130);
    expect(store.montantResa({ typeId: 'promenade', animaux: [rex.id], debut: '2026-10-21', hDebut: '10:00', hFin: '11:00' })).toBe(8);
    // un chat dans une garde de chien suit le tarif chat, y compris son prix propre
    await store.saveTarifsAnimal(mia.id, { 'garde-chat': { semaine: 9 } });
    expect(store.prixPour(sejour([mia.id]), mia.id)).toEqual({ semaine: 9, weekend: 6, ferie: 6 });
    expect(store.typesTarifAnimal(mia.id).map(t => t.id)).toEqual(['garde-chat', 'deplacement', 'promenade', 'rencontre']);
    // retour au tarif général : le champ disparaît, le prix figé reste
    await store.saveTarifsAnimal(rex.id, {}); expect('tarifs' in store.animal(rex.id)).toBe(false);
    expect(store.prixPour(sejour([rex.id]), rex.id)).toEqual(chien); expect(store.montantResa(neuf)).toBe(242);
  });
  it('2e unité « rien » : compté une fois par réservation ; absente ou « par animal » : comme avant', async () => {
    const [a, b, c] = await Promise.all(['A', 'B', 'C'].map(nom => db.put('animaux', { nom, espece: 'chien', maitres: [] })));
    const chat = await db.put('animaux', { nom: 'D', espece: 'chat', maitres: [] });
    const sejour = (...animaux: string[]): any => ({ typeId: 'garde-chien', animaux, debut: '2026-10-21', hDebut: '18:30', fin: '2026-10-29', hFin: '18:30' });
    const t = db.all('tarifs').find((x: any) => x.typeId === 'garde-chien');
    const avant = await store.saveResa(sejour(a.id, b.id)); expect(avant.montant).toBe(260); expect(avant.prixFiges[a.id].communs).toBeUndefined();
    await db.put('tarifs', { ...t, unite2: 'animal' }); expect(store.montantResa(sejour(a.id, b.id))).toBe(260);
    await db.put('tarifs', { ...t, unite2: 'rien' });
    expect(store.montantResa(avant)).toBe(260); // réservation existante inchangée
    const r = await store.saveResa(sejour(a.id, b.id, c.id)); expect(r.montant).toBe(130);
    expect(store.montantResa({ ...r, animaux: [b.id, c.id] })).toBe(130); // retirer le premier ne rend pas le séjour gratuit
    expect(store.montantResa(sejour(a.id, chat.id))).toBe(130 + store.montantResa(sejour(chat.id))); // le chat garde son propre tarif
    expect(store.prixPartages(r, a.id)).toEqual(['semaine', 'weekend', 'ferie']);
    expect(texteTarifs([a, b].map(x => ({ typeId: 'garde-chien', label: 'Garde de chien', chien: true, unite: 'jour', nom: x.nom, prix: { ...store.prixBase(r, x.id), communs: store.prixPartages(r, x.id) } }))).map(x => x.t))
      .toEqual(['15euros/jour en semaine (un seul prix pour tous les animaux)', '20euros les samedis, dimanches et jours fériés (un seul prix pour tous les animaux)']);
    // prix de la fiche : compté en plus du prix commun des autres, même pour le premier animal
    await store.saveTarifsAnimal(a.id, { 'garde-chien': { semaine: 10, weekend: 10, ferie: 10 } });
    const seulA = store.montantResa(sejour(a.id)); expect(store.montantResa(sejour(a.id, b.id, c.id))).toBe(seulA + 130);
    // il passe aussi avant le prix figé, tant qu'il n'y a pas de décompte
    expect(store.montantResa(store.resaAJour(r))).toBe(seulA + 130); expect(store.resaAJour(avant).montant).toBe(seulA + 130);
    await db.put('decomptes', { numero: '2026-001', reservationIds: [avant.id] }); expect(store.resaAJour(avant)).toBe(avant);
    await db.put('tarifs', { ...t, unite2: 'animal' });
  });
});
