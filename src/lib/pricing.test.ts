import { describe, it, expect } from 'vitest';
import { calcGarde, total, partFor, DEFAULT_TRANCHES as T } from './pricing';
import { holidays, easter } from './dates';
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
