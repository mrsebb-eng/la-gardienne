export const PALETTE: [string, string, boolean][] = [
  ['Framboise', '#C22D6D', false], ['Lagon', '#008388', false], ['Ambre', '#E19B1B', true], ['Pervenche', '#4B5DC3', false], ['Corail', '#DF5F35', true],
  ['Azur', '#007CBD', false], ['Violet', '#8044CB', false], ['Noisette', '#A97F5E', true], ['Mandarine', '#E57600', true], ['Fuchsia', '#C72DA2', false],
  ['Marine', '#113D70', false], ['Bordeaux', '#7E1E37', false], ['Pétrole', '#0D5665', false], ['Rouille', '#8C4400', false], ['Aubergine', '#5A296D', false],
  ['Chocolat', '#523623', false], ['Indigo', '#3C319F', false], ['Brique', '#932E14', false], ['Bronze', '#816512', false], ['Prune', '#7E235E', false],
  ['Ciel', '#90CDF1', true], ['Rose', '#EF99BB', true], ['Turquoise', '#72D0D0', true], ['Vanille', '#F9E596', true], ['Lilas', '#C2C2F4', true],
  ['Saumon', '#F1AA92', true], ['Sable', '#CEB797', true], ['Mauve', '#D58ECF', true], ['Pêche', '#F8C19C', true], ['Ardoise', '#576574', false],
];
const hex = (h: string) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (c: number) => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
export const lum = (h: string) => { const [r, g, b] = hex(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
export const textOn = (h: string) => { const L = lum(h); return (L + .05) / (0.0177 + .05) > (1.05) / (L + .05) ? '#1B2A22' : '#FFFFFF'; };
export function lab(h: string) {
  const [r, g, b] = hex(h).map(lin);
  let x = (r * .4124 + g * .3576 + b * .1805) / .95047, y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  const f = (t: number) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const deltaE = (a: string, b: string) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
export const SEUIL_PROCHE = 18;
export const GREENS = ['#06563E', '#9BB835', '#E6EFD0'];
export const tooGreen = (h: string) => GREENS.some(g => deltaE(h, g) < 25) || (() => { const [, a, b] = lab(h); return a < -20 && Math.abs(Math.atan2(b, a) * 180 / Math.PI - 135) < 40; })();
export const validHex = (h: string) => /^#[0-9a-f]{6}$/i.test(h);
