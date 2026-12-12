// Rapports et statistiques : tout est calculé à la volée à partir des données existantes (rien de nouveau n'est enregistré,
// donc rien à migrer et la synchronisation n'est pas concernée).
import { all } from './db';
import { typeOf, animal, maitre, maitreDe, nomMaitre, lignesResa, montantResa, impayes, settings } from './store';
import { range, diffDays, addDays, dow, parse, iso, MOIS, MOIS_C, fr, today } from './dates';
import { round2, total } from './pricing';

export type Periode = { from: string; to: string };
export type Ligne = { id?: string; label: string; montant: number; nb?: number; journees?: number; couleur?: string; icon?: string };

const r2 = round2;
const somme = <T,>(l: T[], f: (x: T) => number) => r2(l.reduce((s, x) => s + (+f(x) || 0), 0));
const dans = (p: Periode) => (x: any) => !!x.date && x.date >= p.from && x.date <= p.to;
export const finResa = (r: any) => r.fin || r.debut;
export const maitreResa = (r: any): string => r.maitreId || maitreDe(animal(r.animaux?.[0]))?.id || '';
const valeurResa = (r: any) => r.montant != null && r.montant !== '' ? +r.montant : montantResa(r);
const kmDe = (x: any) => +x.km * (x.ar ? 2 : 1) || 0;

// Même période un an plus tôt (pour comparer à saison égale)
export const unAnAvant = (s: string) => { const y = +s.slice(0, 4) - 1; const md = s.slice(4) === '-02-29' ? '-02-28' : s.slice(4); return y + md; };
export const periodeN1 = (p: Periode): Periode => ({ from: unAnAvant(p.from), to: unAnAvant(p.to) });
export const ecart = (a: number, b: number) => b ? (a - b) / Math.abs(b) : null;

// Part du montant d'une réservation qui revient à chaque animal
export function partsAnimaux(r: any): Record<string, number> {
  const ids: string[] = r.animaux || []; const v = valeurResa(r); if (!ids.length) return { '': v };
  let brut: number[] = [];
  if (r.montantManuel == null || r.montantManuel === '') { try { brut = ids.map(a => total(lignesResa(r, a))); } catch { brut = []; } }
  const tot = brut.reduce((s, x) => s + x, 0); const o: Record<string, number> = {};
  ids.forEach((a, i) => { o[a] = tot > 0 ? v * brut[i] / tot : v / ids.length; }); return o;
}
// Fraction d'une réservation qui tombe dans la période (au prorata des jours pour les séjours)
export function fraction(r: any, p: Periode) {
  const t = typeOf(r.typeId);
  if (t.mode !== 'jours') return r.debut >= p.from && r.debut <= p.to ? 1 : 0;
  const a = r.debut > p.from ? r.debut : p.from, b = finResa(r) < p.to ? finResa(r) : p.to; if (a > b) return 0;
  return (diffDays(a, b) + 1) / (diffDays(r.debut, finResa(r)) + 1);
}
// Découpage de la période pour les graphiques : par mois si elle dépasse ~6 semaines, sinon par semaine
export function tranches(p: Periode): { label: string; from: string; to: string }[] {
  const o: { label: string; from: string; to: string }[] = [];
  if (diffDays(p.from, p.to) > 45) {
    let d = p.from.slice(0, 7) + '-01';
    while (d <= p.to) {
      const x = parse(d); const fin = iso(new Date(x.getFullYear(), x.getMonth() + 1, 0, 12));
      const multiAns = p.from.slice(0, 4) !== p.to.slice(0, 4);
      o.push({ label: MOIS_C[x.getMonth()] + (multiAns ? ' ' + String(x.getFullYear()).slice(2) : ''), from: d < p.from ? p.from : d, to: fin > p.to ? p.to : fin });
      d = addDays(fin, 1);
    }
  } else {
    let d = p.from;
    while (d <= p.to) { const fin = addDays(d, 6 - dow(d)); const f = fin > p.to ? p.to : fin; o.push({ label: `${+d.slice(8)}/${+d.slice(5, 7)}`, from: d, to: f }); d = addDays(f, 1); }
  }
  return o;
}
export const libellePeriode = (p: Periode) => {
  const a = parse(p.from), b = parse(p.to); const finMois = iso(new Date(b.getFullYear(), b.getMonth() + 1, 0, 12));
  if (p.from.slice(5) === '01-01' && p.to.slice(5) === '12-31' && p.from.slice(0, 4) === p.to.slice(0, 4)) return 'Année ' + p.from.slice(0, 4);
  if (p.from.slice(8) === '01' && p.to === finMois && p.from.slice(0, 7) === p.to.slice(0, 7)) return MOIS[a.getMonth()][0].toUpperCase() + MOIS[a.getMonth()].slice(1) + ' ' + a.getFullYear();
  return `Du ${fr(p.from)} au ${fr(p.to)}`;
};

const trie = (o: Record<string, Ligne>) => Object.values(o).map(x => ({ ...x, montant: r2(x.montant) })).sort((a, b) => b.montant - a.montant || (b.journees || 0) - (a.journees || 0));

export function calculer(p: Periode) {
  const s = settings(); const jours = range(p.from, p.to); const nbJours = jours.length;
  const resas = all('resas'); const actives = resas.filter(r => r.statut !== 'annulee');
  const chevauche = actives.filter(r => r.debut <= p.to && finResa(r) >= p.from);
  const debutDans = (r: any) => r.debut >= p.from && r.debut <= p.to;
  const pay = all('paiements').filter(dans(p)), dep = all('depenses').filter(dans(p)), km = all('km').filter(dans(p));
  const encaisse = somme(pay, x => +x.montant), depenses = somme(dep, x => +x.montant);

  // Présence jour par jour (journées-animal)
  const chezMoi: Record<string, number> = {}; let journeesDomicile = 0, journeesClient = 0;
  const parType: Record<string, Ligne> = {}, parMaitre: Record<string, Ligne> = {}, parAnimal: Record<string, Ligne> = {};
  let prestations = 0;
  for (const r of chevauche) {
    const t = typeOf(r.typeId); const f = fraction(r, p); if (!f) continue;
    const v = valeurResa(r) * f; prestations += v;
    const lt = (parType[t.id] ||= { id: t.id, label: t.label, icon: t.icon, montant: 0, nb: 0, journees: 0 }); lt.montant += v; if (debutDans(r)) lt.nb!++;
    const mid = maitreResa(r); const m = maitre(mid);
    const lm = (parMaitre[mid || '?'] ||= { id: mid, label: m ? nomMaitre(m) : 'Client effacé', montant: 0, nb: 0, journees: 0 }); lm.montant += v; if (debutDans(r)) lm.nb!++;
    for (const [aid, part] of Object.entries(partsAnimaux(r))) {
      const a = animal(aid); const la = (parAnimal[aid || '?'] ||= { id: aid, label: a?.nom || 'Animal effacé', couleur: a?.couleur, montant: 0, nb: 0, journees: 0 });
      la.montant += part * f; if (debutDans(r)) la.nb!++;
    }
    if (t.mode === 'jours') {
      const a = r.debut > p.from ? r.debut : p.from, b = finResa(r) < p.to ? finResa(r) : p.to; const n = (r.animaux || []).length || 1;
      for (const d of range(a, b)) {
        if (r.lieu === 'client') journeesClient += n; else { journeesDomicile += n; chezMoi[d] = (chezMoi[d] || 0) + n; }
        lt.journees! += n; lm.journees! += n; for (const aid of r.animaux || ['']) parAnimal[aid || '?'].journees!++;
      }
    }
  }
  prestations = r2(prestations);
  const joursOccupes = jours.filter(d => chezMoi[d] > 0).length;
  const parJourSemaine = Array.from({ length: 7 }, (_, i) => { const l = jours.filter(d => dow(d) === i); return l.length ? r2(l.reduce((t, d) => t + (chezMoi[d] || 0), 0) / l.length) : 0; });
  const joursCharges = jours.filter(d => chezMoi[d] > 0).map(d => ({ date: d, n: chezMoi[d], complet: chezMoi[d] >= s.seuilCapacite })).sort((a, b) => b.n - a.n || a.date.localeCompare(b.date)).slice(0, 8);
  const joursComplets = jours.filter(d => (chezMoi[d] || 0) >= s.seuilCapacite).length;

  // Séjours qui commencent dans la période
  const nouvelles = actives.filter(debutDans); const annulees = resas.filter(r => r.statut === 'annulee' && debutDans(r)).length;
  const sejours = nouvelles.filter(r => typeOf(r.typeId).mode === 'jours').map(r => diffDays(r.debut, finResa(r)) + 1);
  const dureeMoy = sejours.length ? r2(sejours.reduce((a, b) => a + b, 0) / sejours.length) : 0;
  const durees = [['1 jour', 1, 1], ['2-3 j', 2, 3], ['4-7 j', 4, 7], ['8-14 j', 8, 14], ['15 j +', 15, 1e9]].map(([l, a, b]) => ({ label: l as string, n: sejours.filter(x => x >= (a as number) && x <= (b as number)).length }));
  const delais = nouvelles.map(r => { const c = (r.demande || r.created || '').slice(0, 10); return c && c <= r.debut ? diffDays(c, r.debut) : null; }).filter((x): x is number => x != null);
  const delaiMoy = delais.length ? Math.round(delais.reduce((a, b) => a + b, 0) / delais.length) : null;

  // Clients
  const clients = new Set(chevauche.map(maitreResa).filter(Boolean));
  const premiere: Record<string, string> = {}; for (const r of actives) { const m = maitreResa(r); if (m && (!premiere[m] || r.debut < premiere[m])) premiere[m] = r.debut; }
  const nouveauxClients = Object.entries(premiere).filter(([, d]) => d >= p.from && d <= p.to).map(([id]) => ({ id, label: nomMaitre(maitre(id)) }));

  // Tranches pour les graphiques
  const series = tranches(p).map(t => {
    const q = { from: t.from, to: t.to }; const q1 = periodeN1(q);
    let j = 0; for (const d of range(t.from, t.to)) j += chezMoi[d] || 0;
    return { ...t, enc: somme(pay.filter(dans(q)), x => +x.montant), encN1: somme(all('paiements').filter(dans(q1)), x => +x.montant), dep: somme(dep.filter(dans(q)), x => +x.montant), journees: j,
      prest: r2(chevauche.reduce((a, r) => a + valeurResa(r) * fraction(r, q), 0)) };
  });

  const grouper = (l: any[], k: (x: any) => string, v: (x: any) => number) => { const o: Record<string, Ligne> = {}; for (const x of l) { const key = k(x) || 'Autre'; (o[key] ||= { label: key, montant: 0, nb: 0 }); o[key].montant += v(x); o[key].nb!++; } return trie(o); };
  const kmAdr: Record<string, Ligne> = {}; for (const x of km) { const k = x.adresse || 'Sans adresse'; (kmAdr[k] ||= { label: k, montant: 0, nb: 0 }); kmAdr[k].montant += kmDe(x); kmAdr[k].nb!++; }

  // Impayés (situation actuelle, par ancienneté)
  const imp = impayes(); const aged = [['Pas encore échu', 0, 0], ['1 à 30 jours de retard', 1, 30], ['31 à 60 jours', 31, 60], ['Plus de 60 jours', 61, 1e9]].map(([l, a, b]) => {
    const x = imp.filter(i => i.retard >= (a as number) && i.retard <= (b as number)); return { label: l as string, montant: somme(x, i => i.reste), nb: x.length };
  });

  return {
    periode: p, nbJours, encaisse, depenses, solde: r2(encaisse - depenses), prestations,
    nbResas: nouvelles.length, annulees, panierMoyen: nouvelles.length ? r2(somme(nouvelles, valeurResa) / nouvelles.length) : 0,
    clients: clients.size, nouveauxClients,
    journeesDomicile, journeesClient, joursOccupes, joursComplets, seuil: s.seuilCapacite,
    tauxOccupation: nbJours ? joursOccupes / nbJours : 0, tauxRemplissage: nbJours && s.seuilCapacite ? journeesDomicile / (s.seuilCapacite * nbJours) : 0,
    moyAnimauxParJour: nbJours ? r2(journeesDomicile / nbJours) : 0,
    dureeMoy, durees, delaiMoy, parJourSemaine, joursCharges, series,
    parType: trie(parType), parMaitre: trie(parMaitre), parAnimal: trie(parAnimal),
    depParCat: grouper(dep, x => x.categorie, x => +x.montant), parMode: grouper(pay, x => x.mode, x => +x.montant),
    km: r2(km.reduce((a, x) => a + kmDe(x), 0)), nbDeplacements: km.length, kmParAdresse: trie(kmAdr).slice(0, 6),
    impayesTotal: somme(imp, i => i.reste), impayesNb: imp.length, impayesAge: aged,
  };
}
export type Stats = ReturnType<typeof calculer>;

// Préréglages de période
export type Mode = 'mois' | 'trimestre' | 'annee' | '12m' | 'perso';
export function periodePour(mode: Mode, ancre: string, perso?: Periode): Periode {
  const d = parse(ancre); const y = d.getFullYear(), m = d.getMonth();
  if (mode === 'mois') return { from: iso(new Date(y, m, 1, 12)), to: iso(new Date(y, m + 1, 0, 12)) };
  if (mode === 'trimestre') { const q = Math.floor(m / 3) * 3; return { from: iso(new Date(y, q, 1, 12)), to: iso(new Date(y, q + 3, 0, 12)) }; }
  if (mode === 'annee') return { from: `${y}-01-01`, to: `${y}-12-31` };
  if (mode === '12m') return { from: iso(new Date(y, m - 11, 1, 12)), to: iso(new Date(y, m + 1, 0, 12)) };
  return perso || { from: addDays(today(), -29), to: today() };
}
export function decaler(mode: Mode, ancre: string, n: number) {
  const d = parse(ancre); const pas = mode === 'trimestre' ? 3 : mode === 'mois' || mode === '12m' ? 1 : 12;
  return iso(new Date(d.getFullYear(), d.getMonth() + n * pas, 1, 12));
}
