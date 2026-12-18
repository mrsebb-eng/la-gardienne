import { describe, it, expect } from 'vitest';
import { periodes, periodeDuJour, THEMES, PREFS_DEFAUT } from './themes';
import { LOGODECO } from './themeLogo';

const p27 = Object.fromEntries(periodes(2027).map(p => [p.id, [p.debut, p.fin]]));
describe('thèmes de l’année', () => {
  it('calcule les dates 2027', () => {
    expect(p27.nouvelan).toEqual(['2026-12-31', '2027-01-02']);
    expect(p27.hiver).toEqual(['2027-01-03', '2027-01-09']);
    expect(p27.carnaval).toEqual(['2027-02-07', '2027-02-09']);
    expect(p27.printemps).toEqual(['2027-03-20', '2027-03-26']);
    expect(p27.paques).toEqual(['2027-03-27', '2027-03-29']);
    expect(p27.ete).toEqual(['2027-06-21', '2027-06-27']);
    expect(p27.vacances).toEqual(['2027-07-03', '2027-07-16']);
    expect(p27.automne).toEqual(['2027-09-23', '2027-09-29']);
    expect(p27.halloween).toEqual(['2027-10-25', '2027-10-31']);
    expect(p27.noel).toEqual(['2027-12-18', '2027-12-30']);
  });
  it('Nouvel an passe avant Noël et chevauche le changement d’année', () => {
    expect(periodeDuJour('2026-12-30')?.id).toBe('noel');
    expect(periodeDuJour('2026-12-31')?.id).toBe('nouvelan');
    expect(periodeDuJour('2027-01-02')?.id).toBe('nouvelan');
    expect(periodeDuJour('2027-01-03')?.id).toBe('hiver');
    expect(periodeDuJour('2027-05-12')).toBeNull();
  });
  it('respecte les réglages', () => {
    expect(periodeDuJour('2026-12-20', { ...PREFS_DEFAUT, actif: false })).toBeNull();
    expect(periodeDuJour('2026-12-20', { ...PREFS_DEFAUT, off: ['noel'] })).toBeNull();
  });
  it('aucune illustration partagée entre deux thèmes, et un logo décoré par thème', () => {
    const all = THEMES.flatMap(t => [...new Set([...t.deco, ...t.masc])]);
    expect(new Set(all).size).toBe(all.length);
    for (const t of THEMES) expect(LOGODECO[t.id]().length).toBeGreaterThan(50);
  });
});
describe('dates choisies dans les réglages', () => {
  it('remplacent les dates automatiques', () => {
    const prefs = { ...PREFS_DEFAUT, perso: { 'halloween-2027': { debut: '2027-10-20', fin: '2027-11-02' } } };
    expect(periodeDuJour('2027-10-21', prefs)?.id).toBe('halloween');
    expect(periodeDuJour('2027-11-02', prefs)?.id).toBe('halloween');
    expect(periodeDuJour('2027-10-21')).toBeNull();
  });
});
