import { range, dayType, toMin, type DayType, frLong, holiday } from './dates';
export type Tranche = { from: string; part: number }; // à partir de 'from', part du tarif
export type Tranches = { arrivee: Tranche[]; depart: Tranche[] };
export const DEFAULT_TRANCHES: Tranches = {
  arrivee: [{ from: '00:00', part: 1 }, { from: '12:00', part: 1 / 2 }, { from: '15:00', part: 1 / 3 }, { from: '19:00', part: 0 }],
  depart: [{ from: '00:00', part: 1 / 3 }, { from: '12:00', part: 1 / 2 }, { from: '15:00', part: 2 / 3 }, { from: '19:00', part: 1 }],
};
export const partFor = (list: Tranche[], t: string) => {
  const m = toMin(t); let p = list[0]?.part ?? 1;
  for (const tr of [...list].sort((a, b) => toMin(a.from) - toMin(b.from))) if (m >= toMin(tr.from)) p = tr.part;
  return p;
};
export type Prix = { semaine: number | null; weekend: number | null; ferie: number | null };
export const round2 = (n: number) => Math.round(n * 100) / 100;
export type Ligne = { date: string; label: string; heure?: string; type: DayType; base: number; part: number; montant: number; fixe?: boolean };
// Calcul jour par jour pour un animal
export function calcGarde(debut: string, hDebut: string, fin: string, hFin: string, prix: Prix, tr: Tranches = DEFAULT_TRANCHES): Ligne[] {
  const days = range(debut, fin);
  return days.map((d, i) => {
    const type = dayType(d);
    const base = (prix[type] ?? prix.semaine ?? 0) as number;
    let part = 1, h: string | undefined;
    if (days.length === 1) { part = 1; h = `${hDebut}–${hFin}`; }
    else if (i === 0) { part = partFor(tr.arrivee, hDebut); h = hDebut; }
    else if (i === days.length - 1) { part = partFor(tr.depart, hFin); h = hFin; }
    const label = frLong(d) + (holiday(d) ? ` (${holiday(d)})` : '');
    return { date: d, label, heure: h, type, base, part, montant: round2(base * part) };
  });
}
export const total = (l: { montant: number }[]) => round2(l.reduce((s, x) => s + (x.montant || 0), 0));
export const eur = (n: number | null | undefined, dash = false) => n == null || (dash && !n) ? '/' :
  new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
export const partLabel = (p: number) => p === 1 ? 'journée' : p === 0 ? 'rien' : Math.abs(p - 1 / 3) < 1e-6 ? '1/3' : Math.abs(p - 2 / 3) < 1e-6 ? '2/3' : Math.abs(p - .5) < 1e-6 ? '1/2' : `${Math.round(p * 100)} %`;
