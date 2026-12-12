import { describe, it, expect } from 'vitest';
import { barres, code128, _patterns } from './barcode';
const bits = (s: string) => { const { bars, width } = barres(s); const a = Array(width).fill('0'); for (const [x, w] of bars) for (let i = 0; i < w; i++) a[x + i] = '1'; return a.join('').slice(10, -10); };
describe('code-barres', () => {
  it('table valide', () => { _patterns.forEach((p, i) => expect([...p].reduce((s, c) => s + +c, 0)).toBe(i === 106 ? 13 : 11)); });
  it('numéros de puce', () => {
    for (const v of ['981000012345678', '250269812345678', 'ABC-12', '1234']) console.log('BITS', v, bits(v));
    expect(code128('1234')).toEqual([105, 12, 34, (105 + 12 + 34 * 2) % 103, 106]);
  });
});
