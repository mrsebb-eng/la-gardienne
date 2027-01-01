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
/** Prix propre à un animal : chaque case remplie remplace le tarif général, une case vide (null) garde le tarif général. 0 est un vrai prix (gratuit). */
export const prixFusion = (propre: Partial<Prix> | null | undefined, general: Prix): Prix =>
  ({ semaine: propre?.semaine ?? general.semaine, weekend: propre?.weekend ?? general.weekend, ferie: propre?.ferie ?? general.ferie });
/** communs = cases venant d'un tarif général compté une seule fois pour tous les animaux du séjour (2e unité « rien »). Absent = compté par animal. */
export type PrixBase = Prix & { communs?: (keyof Prix)[] };
export type PrixApplique = { typeId: string; label: string; chien: boolean; unite: string; nom: string; prix: PrixBase };
/** Lignes « Tarifs appliqués » du décompte. Les noms ne sont écrits que si des animaux ont des prix différents pour la même prestation. */
export function texteTarifs(liste: PrixApplique[], plusieurs = false): { t: string; hl?: boolean }[] {
  const groupes: (PrixApplique & { noms: string[] })[] = [];
  for (const x of liste) {
    if (x.prix.semaine == null) continue;
    const communs = x.prix.communs || [];
    const p: PrixBase = { semaine: x.prix.semaine, weekend: x.prix.weekend ?? x.prix.semaine, ferie: x.prix.ferie ?? x.prix.semaine, communs };
    const g = groupes.find(y => y.typeId === x.typeId && y.prix.semaine === p.semaine && y.prix.weekend === p.weekend && y.prix.ferie === p.ferie && String(y.prix.communs) === String(communs));
    if (g) { if (!g.noms.includes(x.nom)) g.noms.push(x.nom); } else groupes.push({ ...x, prix: p, noms: [x.nom] });
  }
  const types = new Set(groupes.map(g => g.typeId)).size;
  return groupes.flatMap(g => {
    const { semaine, weekend, ferie } = g.prix; const u = g.unite === 'jour' ? '/jour' : '/passage';
    const pre = (plusieurs || types > 1 || !g.chien ? `${g.label} : ` : '') + (groupes.filter(y => y.typeId === g.typeId).length > 1 ? `${g.noms.join(' et ')} : ` : '');
    const com = (k: keyof Prix) => g.prix.communs!.includes(k); const fin = (k: keyof Prix) => com(k) ? ' (un seul prix pour tous les animaux)' : '';
    if (weekend === semaine && ferie === semaine && com('weekend') === com('semaine') && com('ferie') === com('semaine')) return [{ t: `${pre}${semaine}€${u}${fin('semaine')}` }];
    const o: { t: string; hl?: boolean }[] = [{ t: `${pre}${semaine}euros${u} en semaine${fin('semaine')}` }];
    if (weekend === ferie && com('weekend') === com('ferie')) o.push({ t: `${pre}${weekend}euros les samedis, dimanches et jours fériés${fin('weekend')}`, hl: true });
    else o.push({ t: `${pre}${weekend}euros les samedis et dimanches${fin('weekend')}`, hl: true }, { t: `${pre}${ferie}euros les jours fériés${fin('ferie')}`, hl: true });
    return o;
  });
}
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
