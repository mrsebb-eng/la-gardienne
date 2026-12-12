import { describe, it, expect, vi } from 'vitest';
const A: Record<string, any> = {
  a: { id: 'a', nom: 'Alto', liens: [{ id: 'c', type: 'famille' }], ententes: { d: { n: 'mal' } } },
  b: { id: 'b', nom: 'Bijou' }, c: { id: 'c', nom: 'Cookie' }, d: { id: 'd', nom: 'Dina' }, e: { id: 'e', nom: 'Eden', liens: [{ id: 'b', type: 'inseparables' }] },
};
vi.mock('./db', () => ({ get: (c: string, id: string) => A[id], put: async () => {}, all: () => [] }));
import { grouperLies, conflits, malEntente } from './relations';
describe('liens et ententes', () => {
  it('les animaux liés sont côte à côte', () => {
    const l = grouperLies(['a', 'b', 'c', 'd', 'e'].map(k => A[k])).map(x => x.a.id);
    expect(l).toEqual(['a', 'c', 'b', 'e', 'd']);
  });
  it('mauvaise entente détectée dans les deux sens', () => {
    expect(malEntente('d', 'a')).toBe(true);
    expect(conflits(['b', 'a', 'd'])).toEqual([['a', 'd']]);
    expect(conflits(['a', 'd', 'b'], ['b'])).toEqual([]);
  });
});
