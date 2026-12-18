// Thèmes des événements de l'année : décor de l'appli (bandeau, accueil, agenda, logo, écran de lancement).
// Le thème ne touche jamais aux couleurs des animaux, des week-ends ni des jours fériés.
import { addDays, dow, easter, iso, parse } from './dates';

export type ThemeId = 'nouvelan' | 'hiver' | 'carnaval' | 'printemps' | 'paques' | 'ete' | 'vacances' | 'automne' | 'halloween' | 'noel';
export interface Theme { id: ThemeId; nom: string; e: string; c1: string; c2: string; msg: string; sous: string; duree: string; regle: string; deco: string[]; masc: string[]; ic: string }

// Chaque thème a son propre jeu d'illustrations (Fluent Emoji, MIT) : aucune n'est partagée entre deux thèmes.
export const THEMES: Theme[] = [
  { id: 'nouvelan', nom: 'Nouvel an', e: '🥂', c1: '#1B1F3B', c2: '#5B3E8E', msg: 'Bonne année !', sous: 'Plein de belles balades pour la nouvelle année !', duree: '3 jours', regle: 'Du 31 décembre au 2 janvier', deco: ['fireworks', 'sparkler', 'party_popper', 'sparkles', 'clinking_glasses', 'bottle_with_popping_cork', 'mirror_ball'], masc: ['dog_face', 'cat_face', 'partying_face'], ic: 'fireworks' },
  { id: 'hiver', nom: 'Hiver', e: '❄️', c1: '#1F4E79', c2: '#4F86B5', msg: 'Bel hiver !', sous: 'Pense aux manteaux des petits frileux.', duree: '1 semaine', regle: 'Du 3 au 9 janvier (après Noël et Nouvel an)', deco: ['snowflake', 'cloud_with_snow', 'ice', 'gloves', 'hot_beverage', 'ice_skate', 'scarf', 'skis'], masc: ['penguin', 'polar_bear', 'snowman'], ic: 'snowflake' },
  { id: 'carnaval', nom: 'Carnaval', e: '🎭', c1: '#6A1F7E', c2: '#C9305E', msg: 'Bon carnaval !', sous: 'Attention aux pétards et confettis pour les toutous.', duree: '3 jours', regle: 'Dimanche, lundi et mardi gras', deco: ['confetti_ball', 'performing_arts', 'balloon', 'joker', 'ticket', 'circus_tent'], masc: ['parrot', 'peacock', 'unicorn', 'clown_face'], ic: 'performing_arts' },
  { id: 'printemps', nom: 'Printemps', e: '🌷', c1: '#2F6B3A', c2: '#B4507A', msg: 'Joyeux printemps !', sous: 'Saison des balades… et des tiques.', duree: '1 semaine', regle: '7 jours dès le premier jour du printemps', deco: ['cherry_blossom', 'tulip', 'blossom', 'four_leaf_clover', 'seedling', 'rainbow', 'kite'], masc: ['honeybee', 'butterfly', 'lady_beetle', 'snail'], ic: 'cherry_blossom' },
  { id: 'paques', nom: 'Pâques', e: '🥚', c1: '#5C7A12', c2: '#A0559A', msg: 'Joyeuses Pâques !', sous: 'Chocolat interdit pour nos compagnons.', duree: '3 jours', regle: 'Samedi, dimanche et lundi de Pâques', deco: ['egg', 'basket', 'chocolate_bar', 'bouquet', 'herb'], masc: ['rabbit', 'hatching_chick', 'baby_chick', 'ewe'], ic: 'egg' },
  { id: 'ete', nom: 'Été', e: '☀️', c1: '#0B6A93', c2: '#C77A0A', msg: 'Bel été !', sous: 'De l’eau fraîche et de l’ombre pour tout le monde.', duree: '1 semaine', regle: '7 jours dès le premier jour de l’été', deco: ['sun_with_face', 'sunflower', 'watermelon', 'soft_ice_cream', 'lemon'], masc: ['crab', 'tropical_fish', 'duck'], ic: 'sun_with_face' },
  { id: 'vacances', nom: 'Grandes vacances', e: '🏖️', c1: '#00727A', c2: '#D0661B', msg: 'Bonnes vacances !', sous: 'Période chargée : vérifie la capacité du jour.', duree: '2 semaines', regle: 'Les 2 premières semaines des vacances d’été (dès le 1er samedi de juillet)', deco: ['palm_tree', 'beach_with_umbrella', 'spiral_shell', 'airplane', 'luggage', 'sailboat', 'water_wave', 'tent', 'womans_hat', 'hibiscus'], masc: ['dolphin', 'flamingo', 'seal'], ic: 'beach_with_umbrella' },
  { id: 'automne', nom: 'Automne', e: '🍂', c1: '#7A3B0C', c2: '#B0621E', msg: 'Bel automne !', sous: 'Les feuilles tombent, les balades continuent.', duree: '1 semaine', regle: '7 jours dès le premier jour de l’automne', deco: ['maple_leaf', 'fallen_leaf', 'leaf_fluttering_in_wind', 'chestnut', 'mushroom', 'red_apple', 'umbrella_with_rain_drops', 'pie'], masc: ['hedgehog', 'fox', 'chipmunk', 'owl'], ic: 'maple_leaf' },
  { id: 'halloween', nom: 'Halloween', e: '🎃', c1: '#24123A', c2: '#B4470F', msg: 'Joyeux Halloween !', sous: 'Les sonnettes font peur : garde-les au calme.', duree: '1 semaine', regle: 'La semaine (lundi au dimanche) du 31 octobre', deco: ['bat', 'spider_web', 'candy', 'spider', 'lollipop', 'crystal_ball'], masc: ['ghost', 'jack-o-lantern', 'black_cat', 'wolf'], ic: 'jack-o-lantern' },
  { id: 'noel', nom: 'Noël', e: '🎄', c1: '#8E1B1B', c2: '#06563E', msg: 'Joyeux Noël !', sous: 'Attention aux décorations et aux restes du réveillon.', duree: '2 semaines', regle: 'Du 18 au 30 décembre (Nouvel an prend le relais le 31)', deco: ['christmas_tree', 'wrapped_gift', 'star', 'bell', 'ribbon', 'candle', 'cookie'], masc: ['deer', 'teddy_bear', 'dove'], ic: 'christmas_tree' },
];
export const theme = (id: ThemeId) => THEMES.find(t => t.id === id)!;
export const img = (k: string) => `./themes/${k}.png`;
export const ALL_IMAGES = [...new Set(THEMES.flatMap(t => [...t.deco, ...t.masc, t.ic]))];

// Le plus important gagne quand deux thèmes tombent les mêmes jours.
export const PRIO: ThemeId[] = ['nouvelan', 'noel', 'halloween', 'paques', 'carnaval', 'vacances', 'printemps', 'ete', 'automne', 'hiver'];

// Jour du printemps, de l'été et de l'automne (heure belge). Hors table : 20 mars, 21 juin, 22 septembre.
const SAISONS: Record<number, [number, number, number]> = {
  2026: [20, 21, 23], 2027: [20, 21, 23], 2028: [20, 20, 22], 2029: [20, 21, 22], 2030: [20, 21, 22],
  2031: [21, 21, 23], 2032: [20, 20, 22], 2033: [20, 21, 22], 2034: [20, 21, 23], 2035: [20, 21, 23],
};
const d = (y: number, m: number, j: number) => iso(new Date(y, m - 1, j, 12));
export interface Periode { id: ThemeId; debut: string; fin: string }
/** Périodes des thèmes qui commencent l'année y (Nouvel an : celui qui commence le 31 décembre de y-1). */
export function periodes(y: number): Periode[] {
  const p = easter(y), s = SAISONS[y] || [20, 21, 22];
  let v = d(y, 7, 1); while (dow(v) !== 5) v = addDays(v, 1);
  const h = d(y, 10, 31), lundi = addDays(h, -dow(h));
  return [
    { id: 'nouvelan', debut: d(y - 1, 12, 31), fin: d(y, 1, 2) },
    { id: 'hiver', debut: d(y, 1, 3), fin: d(y, 1, 9) },
    { id: 'carnaval', debut: addDays(p, -49), fin: addDays(p, -47) },
    { id: 'printemps', debut: d(y, 3, s[0]), fin: addDays(d(y, 3, s[0]), 6) },
    { id: 'paques', debut: addDays(p, -1), fin: addDays(p, 1) },
    { id: 'ete', debut: d(y, 6, s[1]), fin: addDays(d(y, 6, s[1]), 6) },
    { id: 'vacances', debut: v, fin: addDays(v, 13) },
    { id: 'automne', debut: d(y, 9, s[2]), fin: addDays(d(y, 9, s[2]), 6) },
    { id: 'halloween', debut: lundi, fin: addDays(lundi, 6) },
    { id: 'noel', debut: d(y, 12, 18), fin: d(y, 12, 30) },
  ];
}

/** perso : dates choisies à la main, par occurrence (clé « id-année de fin », ex. noel-2026). */
export interface ThemePrefs { actif: boolean; style: 'complet' | 'sobre'; off: ThemeId[]; perso: Record<string, { debut: string; fin: string }> }
export const PREFS_DEFAUT: ThemePrefs = { actif: true, style: 'complet', off: [], perso: {} };
export const clePerso = (p: Periode) => `${p.id}-${p.fin.slice(0, 4)}`;
/** Périodes de l'année y, avec les dates modifiées dans les réglages. */
export function periodesPerso(y: number, perso: ThemePrefs['perso'] = {}): (Periode & { perso?: boolean })[] {
  return periodes(y).map(p => { const o = perso[clePerso(p)]; return o && o.debut && o.fin && o.debut <= o.fin ? { ...p, debut: o.debut, fin: o.fin, perso: true } : p; });
}
// Copie non chiffrée des préférences (rien de personnel) : l'écran de lancement s'affiche avant le mot de passe.
const LS = 'gardienne-themes';
export function prefsLocales(): ThemePrefs { try { return { ...PREFS_DEFAUT, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch { return PREFS_DEFAUT; } }
export function memoriserPrefs(p: ThemePrefs) { try { localStorage.setItem(LS, JSON.stringify(p)); } catch { /* stockage indisponible */ } }

/** Période en cours le jour j (format AAAA-MM-JJ), en tenant compte des préférences. */
export function periodeDuJour(j: string, prefs: ThemePrefs = PREFS_DEFAUT): (Periode & { theme: Theme }) | null {
  if (!prefs.actif) return null;
  const y = parse(j).getFullYear();
  const ps = [...periodesPerso(y - 1, prefs.perso), ...periodesPerso(y, prefs.perso), ...periodesPerso(y + 1, prefs.perso)].filter(p => p.debut <= j && j <= p.fin && !prefs.off.includes(p.id));
  ps.sort((a, b) => PRIO.indexOf(a.id) - PRIO.indexOf(b.id));
  return ps[0] ? { ...ps[0], theme: theme(ps[0].id) } : null;
}
export const themeDuJour = (j: string, prefs?: ThemePrefs) => periodeDuJour(j, prefs)?.theme || null;
