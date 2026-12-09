// Dates locales au format 'AAAA-MM-JJ', heures 'HH:MM' (Europe/Brussels = heure de l'appareil).
export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const dow = (s: string) => (parse(s).getDay() + 6) % 7; // 0 = lundi
export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const JOURS_C = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const fr = (s?: string) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
export const frLong = (s: string) => { const d = parse(s); return `${JOURS[dow(s)]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
export const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const frCourt = (s: string) => { const d = parse(s); return `${JOURS_C[dow(s)]} ${d.getDate()} ${MOIS_C[d.getMonth()]}`; };
export const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s;
export const heure = (t?: string) => t ? t.replace(':', ' h ').replace(/ h 00$/, ' h') : '';
export const range = (a: string, b: string) => { const o: string[] = []; for (let d = a; d <= b; d = addDays(d, 1)) o.push(d); return o; };
export const toMin = (t: string) => { const [h, m] = (t || '00:00').split(':').map(Number); return h * 60 + (m || 0); };
export const dt = (d: string, t?: string) => { const x = parse(d); const [h, m] = (t || '00:00').split(':').map(Number); x.setHours(h, m || 0, 0, 0); return x; };

// Pâques (algorithme grégorien anonyme)
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(new Date(y, mo - 1, da, 12));
}
const hcache: Record<number, Record<string, string>> = {};
export function holidays(y: number) {
  if (hcache[y]) return hcache[y];
  const e = easter(y);
  return (hcache[y] = {
    [`${y}-01-01`]: 'Nouvel An', [addDays(e, 1)]: 'Lundi de Pâques', [`${y}-05-01`]: 'Fête du Travail',
    [addDays(e, 39)]: 'Ascension', [addDays(e, 50)]: 'Lundi de Pentecôte', [`${y}-07-21`]: 'Fête nationale',
    [`${y}-08-15`]: 'Assomption', [`${y}-11-01`]: 'Toussaint', [`${y}-11-11`]: 'Armistice', [`${y}-12-25`]: 'Noël',
  });
}
export const holiday = (s: string) => holidays(+s.slice(0, 4))[s];
export type DayType = 'semaine' | 'weekend' | 'ferie';
export const dayType = (s: string): DayType => holiday(s) ? 'ferie' : dow(s) >= 5 ? 'weekend' : 'semaine';

// Vacances scolaires FWB (samedi au dimanche inclus). Source : enseignement.be / jeminforme.be ; à vérifier chaque année.
export const VACANCES: [string, string, string][] = [
  ['2025-10-18', '2025-11-02', "Congé d'automne"], ['2025-12-20', '2026-01-04', "Vacances d'hiver"],
  ['2026-02-14', '2026-03-01', 'Congé de détente'], ['2026-05-02', '2026-05-17', 'Vacances de printemps'],
  ['2026-07-04', '2026-08-23', "Vacances d'été"],
  ['2026-10-17', '2026-11-01', "Congé d'automne"], ['2026-12-19', '2027-01-03', "Vacances d'hiver"],
  ['2027-02-20', '2027-03-07', 'Congé de détente'], ['2027-04-24', '2027-05-09', 'Vacances de printemps'],
  ['2027-07-03', '2027-08-29', "Vacances d'été"],
];
export const vacance = (s: string, extra: [string, string, string][] = []) => [...VACANCES, ...extra].find(([a, b]) => s >= a && s <= b)?.[2];
export const monthGrid = (y: number, m: number) => { // m 0-11, lundi en premier
  const first = iso(new Date(y, m, 1, 12)); const start = addDays(first, -dow(first));
  const days: string[] = []; for (let i = 0; i < 42; i++) days.push(addDays(start, i));
  return days[35].slice(5, 7) === pad(m + 1) ? days : days.slice(0, 35);
};
