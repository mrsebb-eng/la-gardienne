// Code-barres Code 128 (lisible par les lecteurs de puces / douchettes) généré sans bibliothèque.
const P = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
export const nettoyerPuce = (s?: string) => (s || '').replace(/\s+/g, '');
/** Valeurs des symboles (départ, données, contrôle, arrêt). Chiffres : jeu C (2 chiffres par symbole). */
export function code128(txt: string): number[] {
  const s = txt.replace(/[^\x20-\x7e]/g, ''); if (!s) return [];
  const v: number[] = [];
  if (/^\d{2,}$/.test(s)) {
    v.push(105); let i = 0; for (; i + 1 < s.length; i += 2) v.push(+s.slice(i, i + 2));
    if (i < s.length) { v.push(100, s.charCodeAt(i) - 32); }
  } else { v.push(104); for (const c of s) v.push(c.charCodeAt(0) - 32); }
  let sum = v[0]; for (let i = 1; i < v.length; i++) sum += v[i] * i;
  v.push(sum % 103, 106); return v;
}
/** Barres : liste de [début, largeur] en modules, et largeur totale (zones blanches de 10 modules comprises). */
export function barres(txt: string): { bars: [number, number][]; width: number } {
  const bars: [number, number][] = []; let x = 10;
  for (const c of code128(txt)) { const p = P[c]; for (let k = 0; k < p.length; k++) { const w = +p[k]; if (k % 2 === 0) bars.push([x, w]); x += w; } }
  return { bars, width: x + 10 };
}
export const _patterns = P;
