import { describe, it, expect } from 'vitest';
import { merge, diff, same, type Snap } from './merge';
const r = (id: string, updated: string, x: any = {}) => ({ id, updated, ...x });
const S = (recs: any = {}, tomb: any = {}): Snap => ({ recs, tomb });
const T1 = '2026-12-10T10:00:00.000Z', T2 = '2026-12-11T10:00:00.000Z', T3 = '2026-12-12T10:00:00.000Z', OLD = '2000-01-01T00:00:00.000Z';
const NOW = new Date('2026-12-12T12:00:00Z');

describe('fusion de la synchronisation', () => {
  it('premier raccordement : le téléphone garde tout et le Drive vide reçoit tout', () => {
    const tel = S({ animaux: { a: r('a', T1, { nom: 'Rex' }) }, maitres: { m: r('m', T1) } });
    const m = merge(tel, S(), NOW);
    expect(m.recs).toEqual(tel.recs); expect(same(m, S())).toBe(false);
  });
  it('nouvelle tablette : récupère tout, et les réglages par défaut (anciens) ne remplacent pas ceux du téléphone', () => {
    const tablette = S({ settings: { main: r('main', OLD, { nom: '' }) }, types: { 'garde-chien': r('garde-chien', OLD, { label: 'Garde de chien' }) } });
    const drive = S({ settings: { main: r('main', T1, { nom: 'Martine' }) }, types: { 'garde-chien': r('garde-chien', T1, { label: 'Garde chien' }) }, animaux: { a: r('a', T1) } });
    const m = merge(tablette, drive, NOW);
    expect(m.recs.settings.main.nom).toBe('Martine'); expect(m.recs.types['garde-chien'].label).toBe('Garde chien'); expect(m.recs.animaux.a).toBeTruthy();
    const d = diff(tablette, m); expect(d.put.length).toBe(3); expect(d.del.length).toBe(0);
  });
  it('le plus récent gagne, enregistrement par enregistrement', () => {
    const a = S({ animaux: { x: r('x', T2, { nom: 'Rex 2' }), y: r('y', T1, { nom: 'Mia' }) } });
    const b = S({ animaux: { x: r('x', T1, { nom: 'Rex' }), y: r('y', T3, { nom: 'Mia 3' }) } });
    const m = merge(a, b, NOW);
    expect(m.recs.animaux.x.nom).toBe('Rex 2'); expect(m.recs.animaux.y.nom).toBe('Mia 3');
    expect(merge(b, a, NOW)).toEqual(m); // même résultat dans les deux sens
  });
  it('une suppression plus récente efface la fiche sur l’autre appareil', () => {
    const tel = S({}, { 'animaux/x': T2 }); const tab = S({ animaux: { x: r('x', T1) } });
    const m = merge(tab, tel, NOW);
    expect(m.recs.animaux).toBeUndefined(); expect(m.tomb['animaux/x']).toBe(T2);
    expect(diff(tab, m).del).toEqual([['animaux', 'x']]);
  });
  it('une modification faite après la suppression l’emporte', () => {
    const m = merge(S({}, { 'animaux/x': T1 }), S({ animaux: { x: r('x', T2) } }), NOW);
    expect(m.recs.animaux.x).toBeTruthy(); expect(m.tomb['animaux/x']).toBeUndefined();
  });
  it('les suppressions de photos sont conservées et les très anciennes oubliées', () => {
    const m = merge(S({}, { '_blob/p1': T1, 'animaux/z': '2025-01-01T00:00:00.000Z' }), S(), NOW);
    expect(m.tomb['_blob/p1']).toBe(T1); expect(m.tomb['animaux/z']).toBeUndefined();
  });
  it('rien à envoyer quand les deux côtés sont identiques', () => {
    const a = S({ animaux: { x: r('x', T1, { nom: 'Rex', age: 3 }) } }, { 'resas/q': T1 });
    const b = S({ animaux: { x: { age: 3, nom: 'Rex', updated: T1, id: 'x' } } }, { 'resas/q': T1 });
    expect(same(merge(a, b, NOW), b)).toBe(true); expect(diff(a, merge(a, b, NOW)).put.length).toBe(0);
  });
});
