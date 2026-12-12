import { describe, it, expect, vi } from 'vitest';
const D: Record<string, Record<string, any>> = {
  types: {
    'garde-chien': { id: 'garde-chien', label: 'Garde de chien', icon: '🐶', mode: 'jours', mouvements: true, espece: 'chien', ordre: 1 },
    promenade: { id: 'promenade', label: 'Promenade', icon: '🦮', mode: 'creneau', mouvements: false, ordre: 4 },
  },
  settings: { main: { id: 'main', seuilCapacite: 4 } },
  maitres: { m1: { id: 'm1', prenom: 'Anne', nom: 'A' }, m2: { id: 'm2', prenom: 'Bob', nom: 'B' } },
  animaux: { a1: { id: 'a1', nom: 'Rex', maitres: ['m1'] }, a2: { id: 'a2', nom: 'Fifi', maitres: ['m1'] }, a3: { id: 'a3', nom: 'Max', maitres: ['m2'] } },
  resas: {
    // 10 jours du 26/11 au 05/12 : moitié en novembre, moitié en décembre
    r1: { id: 'r1', typeId: 'garde-chien', animaux: ['a1', 'a2'], maitreId: 'm1', debut: '2026-11-26', fin: '2026-12-05', lieu: 'domicile', statut: 'confirmee', montant: 200, montantManuel: 200, demande: '2026-11-16' },
    r2: { id: 'r2', typeId: 'promenade', animaux: ['a3'], maitreId: 'm2', debut: '2026-12-10', fin: '2026-12-10', lieu: 'client', statut: 'confirmee', montant: 12, montantManuel: 12 },
    r3: { id: 'r3', typeId: 'garde-chien', animaux: ['a3'], maitreId: 'm2', debut: '2026-12-20', fin: '2026-12-21', lieu: 'domicile', statut: 'annulee', montant: 40, montantManuel: 40 },
  },
  paiements: { p1: { id: 'p1', date: '2026-12-06', montant: 200, mode: 'Virement' }, p0: { id: 'p0', date: '2025-12-03', montant: 50, mode: 'Espèces' } },
  depenses: { d1: { id: 'd1', date: '2026-12-02', montant: 30, categorie: 'Nourriture' } },
  km: { k1: { id: 'k1', date: '2026-12-10', km: 5, ar: true, adresse: 'Rue X' } },
  decomptes: {},
};
vi.mock('./db', () => ({ get: (c: string, id: string) => D[c]?.[id], all: (c: string) => Object.values(D[c] || {}), put: async () => {}, putRaw: async () => {}, del: async () => {}, delBlob: async () => {} }));
import { calculer, periodePour, tranches, unAnAvant, libellePeriode } from './stats';

describe('statistiques', () => {
  const dec = periodePour('mois', '2026-12-15');
  const s = calculer(dec);
  it('période du mois', () => { expect(dec).toEqual({ from: '2026-12-01', to: '2026-12-31' }); expect(libellePeriode(dec)).toBe('Décembre 2026'); });
  it('encaissements, dépenses, solde', () => { expect(s.encaisse).toBe(200); expect(s.depenses).toBe(30); expect(s.solde).toBe(170); });
  it('prestations au prorata des jours', () => { expect(s.prestations).toBe(112); expect(calculer(periodePour('mois', '2026-11-01')).prestations).toBe(100); });
  it('annulations exclues et comptées', () => { expect(s.annulees).toBe(1); expect(s.nbResas).toBe(1); });
  it('journées et occupation', () => {
    expect(s.journeesDomicile).toBe(10); expect(s.joursOccupes).toBe(5); expect(s.tauxOccupation).toBeCloseTo(5 / 31);
    expect(s.journeesClient).toBe(0);
  });
  it('classements', () => {
    expect(s.parMaitre[0]).toMatchObject({ id: 'm1', montant: 100, journees: 10 });
    expect(s.parAnimal.find(a => a.id === 'a1')?.montant).toBe(50);
    expect(s.parType.map(t => t.id)).toEqual(['garde-chien', 'promenade']);
  });
  it('durée et délai de réservation', () => { const n = calculer(periodePour('mois', '2026-11-01')); expect(n.dureeMoy).toBe(10); expect(n.delaiMoy).toBe(10); expect(n.nouveauxClients.map(c => c.id)).toEqual(['m1']); });
  it('km aller-retour', () => expect(s.km).toBe(10));
  it('comparaison avec l’année précédente', () => { expect(unAnAvant('2028-02-29')).toBe('2027-02-28'); expect(s.series.reduce((a, x) => a + x.encN1, 0)).toBe(50); });
  it('tranches', () => { expect(tranches(periodePour('annee', '2026-05-05')).length).toBe(12); expect(tranches(dec)[0]).toMatchObject({ from: '2026-12-01', to: '2026-12-06' }); });
});
