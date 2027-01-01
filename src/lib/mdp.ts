// Solidité d'un mot de passe : 12 caractères au minimum, et pas une suite ou un mot trop courant.
const COURANTS = ['motdepasse', 'mot de passe', 'password', 'azertyuiop', 'qwertyuiop', 'azerty', 'qwerty', 'qsdfghjklm', 'wxcvbn', 'bonjour', 'soleil', 'doudou', 'loulou', 'chouchou', 'jetaime', 'iloveyou', 'admin', 'lagardienne', 'gardienne', 'compagnons', 'synchro', 'belgique', 'abcdefghijkl', 'abcdef', 'abc'];
export const MIN = 12;
export const REGLE = `${MIN} caractères au minimum. Le plus simple : 4 mots sans rapport, par exemple « tasse girafe velours pluie » (invente les tiens).`;
/** Raison du refus, ou chaîne vide si le mot de passe convient. */
export function faible(p: string): string {
  if (p.length < MIN) return REGLE;
  let s = p.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const c of COURANTS) s = s.split(c).join('\u0001'); // un mot courant compte pour un seul caractère
  s = s.replace(/(?:19|20)\d\d/g, '\u0002').replace(/(.)\1+/g, '$1');
  let r = s[0] || ''; for (let i = 1; i < s.length; i++) if (Math.abs(s.charCodeAt(i) - s.charCodeAt(i - 1)) !== 1 || !/[a-z0-9]/.test(s[i])) r += s[i]; // suites 1234, abcd
  return r.length < 8 || new Set(r).size < 5 ? 'Trop facile à deviner (mot courant, suite ou répétition). ' + REGLE : '';
}
// Code de récupération : 25 caractères (125 bits), sans lettres ambiguës
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const nouveauCode = () => grouper(Array.from(crypto.getRandomValues(new Uint8Array(25)), b => ALPHA[b & 31]).join(''));
export const normCode = (c: string) => c.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
const grouper = (c: string) => c.match(/.{1,5}/g)!.join('-');
// Mot de passe d'avant cette règle : accepté à l'ouverture, avec un conseil sur l'accueil
export let aRenforcer = false;
export const conseiller = (raison: string) => { aRenforcer = !!raison; };
