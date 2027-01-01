import { PREFS_DEFAUT, type ThemePrefs } from './themes';
import * as db from './db';
import { all, get, put } from './db';
import { DEFAULT_TRANCHES, calcGarde, prixFusion, type Prix, type PrixBase, round2, total, type Tranches } from './pricing';
import { addDays, range, dayType, today, dt, iso, toMin } from './dates';
import { PALETTE, deltaE, SEUIL_PROCHE } from './colors';

export const ESPECES: [string, string, string][] = [ // clé, libellé, illustration visage
  ['chien', 'Chien', 'dog-face'], ['chat', 'Chat', 'cat-face'], ['oiseau', 'Oiseau', 'parrot'], ['lapin', 'Lapin', 'rabbit-face'],
  ['rongeur', 'Rongeur', 'hamster'], ['cheval', 'Cheval', 'horse-face'], ['reptile', 'Reptile', 'lizard'], ['tortue', 'Tortue', 'turtle'], ['autre', 'Autre', 'paw-prints']];
export const BODY: Record<string, string> = { chien: 'dog', chat: 'cat', oiseau: 'bird', lapin: 'rabbit', rongeur: 'mouse', cheval: 'horse', reptile: 'lizard', tortue: 'turtle', autre: 'dog' };
export const faceOf = (esp: string) => ESPECES.find(e => e[0] === esp)?.[2] || 'paw-prints';
export const MALADIES = ['Cardiaque', 'Cancer', 'Diabète', 'Arthrose', 'Épilepsie', 'Insuffisance rénale', 'Allergies', 'Problèmes de peau', 'Hypothyroïdie', 'Dysplasie de la hanche', 'Problèmes digestifs', 'Otites à répétition', 'Problèmes oculaires', 'Incontinence', 'Leishmaniose'];
export const ETIQUETTES = ['Sociable avec les chiens', 'Sociable avec les chats', 'Sociable avec les enfants', 'Peureux', 'Tire en laisse', 'Joueur', 'Calme', 'Fugueur', 'Réactif aux bruits', 'Mange vite'];
export const MODES_PAIEMENT = ['Espèces', 'Virement', 'Payconiq / Bancontact', 'Autre'];
export const CATS_DEPENSE = ['Nourriture', 'Essence', 'Matériel', 'Vétérinaire', 'Assurance', 'Publicité', 'Autre'];
export const STATUTS: Record<string, string> = { demandee: 'Demandée', confirmee: 'Confirmée', terminee: 'Terminée', annulee: 'Annulée' };

export type Type = { id: string; label: string; icon: string; mode: 'jours' | 'creneau'; mouvements: boolean; espece?: string; ordre: number; archive?: boolean };
const DEFAULT_TYPES: Type[] = [
  { id: 'garde-chien', label: 'Garde de chien', icon: '🐶', mode: 'jours', mouvements: true, espece: 'chien', ordre: 1 },
  { id: 'garde-chat', label: 'Garde de chat', icon: '🐱', mode: 'jours', mouvements: true, espece: 'chat', ordre: 2 },
  { id: 'deplacement', label: 'Déplacement à domicile', icon: '🏘', mode: 'creneau', mouvements: false, ordre: 3 },
  { id: 'promenade', label: 'Promenade', icon: '🦮', mode: 'creneau', mouvements: false, ordre: 4 },
  { id: 'rencontre', label: 'Rencontre', icon: '🤝', mode: 'creneau', mouvements: false, ordre: 5 },
];
const DEFAULT_TARIFS = [
  { id: 't-garde-chien', typeId: 'garde-chien', semaine: 15, weekend: 20, ferie: 20, unite: 'jour' },
  { id: 't-garde-chat', typeId: 'garde-chat', semaine: 6, weekend: 6, ferie: 6, unite: 'jour' },
  { id: 't-deplacement', typeId: 'deplacement', semaine: null, weekend: null, ferie: null, unite: 'passage' },
  { id: 't-promenade', typeId: 'promenade', semaine: null, weekend: null, ferie: null, unite: 'passage' },
  { id: 't-rencontre', typeId: 'rencontre', semaine: null, weekend: null, ferie: null, unite: 'passage' },
];
export const DEFAULT_RULES = [
  { id: 'r-veille-arr', evenement: 'arrivee', moment: 'avant', delai: 24, unite: 'h', portee: 'toutes', texte: 'Demain {heure} : arrivée de {animal} ({maitre})', actif: true },
  { id: 'r-veille-dep', evenement: 'depart', moment: 'avant', delai: 24, unite: 'h', portee: 'toutes', texte: 'Demain {heure} : départ de {animal} ({maitre})', actif: true },
  { id: 'r-1h-arr', evenement: 'arrivee', moment: 'avant', delai: 1, unite: 'h', portee: 'toutes', texte: 'Dans 1 h : arrivée de {animal}', actif: true },
  { id: 'r-1h-dep', evenement: 'depart', moment: 'avant', delai: 1, unite: 'h', portee: 'toutes', texte: 'Dans 1 h : départ de {animal}', actif: true },
  { id: 'r-30-cren', evenement: 'creneau', moment: 'avant', delai: 30, unite: 'min', portee: 'toutes', texte: 'Dans 30 min : {type} avec {animal}', actif: true },
  { id: 'r-vaccin', evenement: 'vaccin', moment: 'avant', delai: 7, unite: 'j', heureFixe: '09:00', portee: 'toutes', texte: 'Vaccin / vermifuge de {animal} à prévoir le {date}', actif: true },
  { id: 'r-acompte', evenement: 'acompte', moment: 'moment', delai: 0, unite: 'h', heureFixe: '09:00', portee: 'toutes', texte: "Échéance de l'acompte de {maitre} ({animal})", actif: true },
];
export const CONTRAT_MODELE = `Contrat de garde et décharge

Entre {gardienne} (la gardienne) et {maitre} (le propriétaire), pour l'animal / les animaux : {animaux}.

1. Le propriétaire certifie que l'animal est en ordre de vaccination, identifié et assuré en responsabilité civile.
2. Le propriétaire signale tout problème de santé, de comportement ou traitement en cours.
3. En cas d'urgence, la gardienne est autorisée à faire soigner l'animal par un vétérinaire ; les frais restent à charge du propriétaire.
4. La gardienne ne peut être tenue responsable d'une maladie ou d'un accident survenu malgré les soins et la surveillance normaux.
5. Les tarifs et modalités de paiement figurent sur le décompte remis au propriétaire.

Données personnelles : les informations recueillies servent uniquement à la gestion des gardes. Vous pouvez en demander la consultation ou l'effacement à tout moment.`;

export const DEFAULT_SETTINGS = {
  id: 'main', nom: '', adresse: '', ville: '', iban: '', tel: '', email: '',
  vueDefaut: 'mois', seuilCapacite: 4, maxMouvements: 3, tranches: DEFAULT_TRANCHES as Tranches,
  sauvegardeJours: 7, derniereSauvegarde: null as string | null, derniereMAJ: null as string | null,
  clinique: { nom: '', tel: '', adresse: '' }, rgpdAns: 3,
  instagram: { service: '', connecte: false, compte: '' },
  mentions: ['Le propriétaire fournit les croquettes afin de préserver les habitudes alimentaires.', 'Trois promenades quotidiennes sont incluses dans le tarif.'],
  carnet: 'Merci de me confier le carnet de vaccination de votre compagnon (ou une copie) lors de son arrivée.',
  rgpd: 'Vos données servent uniquement à la gestion des gardes ; vous pouvez demander leur effacement à tout moment.',
  contratModele: CONTRAT_MODELE, vacancesExtra: [] as [string, string, string][],
  verrouMin: 5, notifsDiscretes: true,
  themes: { ...PREFS_DEFAUT } as ThemePrefs,
};
export type Settings = typeof DEFAULT_SETTINGS;
export const settings = (): Settings => ({ ...DEFAULT_SETTINGS, ...(get('settings', 'main') || {}) });
/** Adresse et IBAN imprimés sur un décompte : ceux du décompte s'ils ont été saisis (même vides), sinon ceux du modèle (anciens décomptes). */
export function coordDecompte(d: any): { adresse: string; iban: string; carnet: string } {
  const s = settings();
  return { adresse: d?.adresse ?? [s.adresse, s.ville].filter(Boolean).join(' '), iban: d?.iban ?? (s.iban || ''), carnet: d?.carnet ?? (s.carnet || '') };
}
export const saveSettings = (p: Partial<Settings>) => put('settings', { ...settings(), ...p });

const OLD = '2000-01-01T00:00:00.000Z';
export async function ensureDefaults() {
  // Horodatage ancien : sur un nouvel appareil, les réglages venus de la synchro l'emportent toujours sur ces valeurs par défaut
  const d = (o: any) => db.putRaw(o.c, { ...o.r, created: OLD, updated: OLD });
  await db.purgerJournal();
  if (!get('settings', 'main')) await d({ c: 'settings', r: DEFAULT_SETTINGS });
  if (!all('types').length) for (const t of DEFAULT_TYPES) await d({ c: 'types', r: t });
  if (!all('tarifs').length) for (const t of DEFAULT_TARIFS) await d({ c: 'tarifs', r: { ...t, effet: today() } });
  if (!all('rules').length) for (const r of DEFAULT_RULES) await d({ c: 'rules', r });
}
export const types = (): Type[] => all<Type>('types').filter(t => !t.archive).sort((a, b) => a.ordre - b.ordre);
export const typeOf = (id: string) => get<Type>('types', id) || DEFAULT_TYPES[0];
export const tarifOf = (typeId: string): Prix & { unite: string; unite2?: 'animal' | 'rien' } => {
  const t = all('tarifs').find(x => x.typeId === typeId); return t ? t : { semaine: null, weekend: null, ferie: null, unite: 'jour' };
};
// Animaux & maîtres
export const animaux = (arch = false) => all('animaux').filter(a => arch || !a.archive).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
export const maitres = (arch = false) => all('maitres').filter(m => arch || !m.archive).sort((a, b) => (a.nom + a.prenom).localeCompare(b.nom + b.prenom, 'fr'));
export const animal = (id: string) => get('animaux', id);
export const maitre = (id?: string) => get('maitres', id);
export const nomMaitre = (m: any) => m ? `${m.prenom || ''} ${m.nom || ''}`.trim() : '—';
export const animauxDe = (mid: string) => animaux(true).filter(a => (a.maitres || []).includes(mid));
export const maitreDe = (a: any) => maitre(a?.maitres?.[0]);
// Autres contacts du maître (fille, mari, voisin…) : [{ lien, nom, tel }]. lien = choix du menu (LIENS ou « Autre »), nom = texte libre (prénom, précision).
// Anciennes fiches sans ce champ = aucun ; anciens contacts { nom, tel } dont le nom est un lien connu (« Fille ») sont relus comme lien.
export const LIENS = ['Conjoint(e)', 'Mari', 'Épouse', 'Compagnon', 'Compagne', 'Fille', 'Fils', 'Mère', 'Père', 'Sœur', 'Frère', 'Grand-mère', 'Grand-père', 'Petite-fille', 'Petit-fils', 'Oncle', 'Tante', 'Cousin(e)', 'Belle-fille', 'Beau-fils', 'Voisin(e)', 'Ami(e)', 'Collègue', 'Travail', 'Autre'];
export type AutreContact = { lien: string; nom: string; tel: string; libelle: string };
const lienConnu = (t: string) => LIENS.find(l => l.toLowerCase() === t.trim().toLowerCase()) || '';
export function normContact(c: any): { lien: string; nom: string; tel: string } {
  let lien = String(c?.lien || '').trim(), nom = String(c?.nom || '').trim(); const tel = String(c?.tel || '').trim();
  if (!lien && nom && lienConnu(nom)) { lien = lienConnu(nom); nom = ''; }
  return { lien, nom, tel };
}
export const libelleContact = (c: { lien?: string; nom?: string }) => { const l = c.lien && c.lien !== 'Autre' ? c.lien : ''; return l && c.nom ? `${l} (${c.nom})` : l || c.nom || ''; };
export const autresContacts = (m: any): AutreContact[] => (Array.isArray(m?.contacts) ? m.contacts : []).map(normContact).filter((c: any) => c.lien || c.nom || c.tel).map((c: any) => ({ ...c, libelle: libelleContact(c) }));
export const age = (naissance?: string) => {
  if (!naissance) return ''; const n = new Date(naissance), t = new Date(); let m = (t.getFullYear() - n.getFullYear()) * 12 + t.getMonth() - n.getMonth(); if (t.getDate() < n.getDate()) m--;
  return m < 12 ? `${Math.max(0, m)} mois` : `${Math.floor(m / 12)} an${m >= 24 ? 's' : ''}`;
};
export function couleurLibre() {
  const used = animaux().map(a => (a.couleur || '').toUpperCase());
  return PALETTE.find(p => !used.includes(p[1].toUpperCase()))?.[1] || '#576574';
}
export function prochesDe(c: string, exceptId?: string) {
  return animaux().filter(a => a.id !== exceptId && a.couleur && deltaE(a.couleur, c) < SEUIL_PROCHE);
}
// Réservations
export const reservations = () => all('resas');
export const actives = () => reservations().filter(r => r.statut !== 'annulee');
export const covers = (r: any, d: string) => r.debut <= d && d <= (r.fin || r.debut);
export const resasDuJour = (d: string) => actives().filter(r => covers(r, d)).sort((a, b) => toMin(a.debut === d ? a.hDebut : '00:00') - toMin(b.debut === d ? b.hDebut : '00:00'));
export type Mvt = { resa: any; sens: 'arrivee' | 'depart'; heure: string; date: string };
export function mouvements(d: string, exclude?: string): Mvt[] {
  const o: Mvt[] = [];
  for (const r of actives()) {
    if (r.id === exclude) continue; const t = typeOf(r.typeId);
    if (t.mode !== 'jours' || !t.mouvements || r.lieu !== 'domicile') continue;
    if (r.debut === d) o.push({ resa: r, sens: 'arrivee', heure: r.hDebut, date: d });
    if ((r.fin || r.debut) === d) o.push({ resa: r, sens: 'depart', heure: r.hFin, date: d });
  }
  return o.sort((a, b) => toMin(a.heure) - toMin(b.heure));
}
export const presents = (d: string, exclude?: string) => [...new Set(actives().filter(r => r.id !== exclude && covers(r, d)).flatMap(r => r.animaux || []))];
export function charge(d: string): 'calme' | 'charge' | 'complet' {
  const s = settings(); const n = presents(d).length; const m = mouvements(d).length;
  if (n >= s.seuilCapacite || m > s.maxMouvements) return 'complet';
  if (n >= Math.max(1, s.seuilCapacite - 1) || m === s.maxMouvements) return 'charge';
  return 'calme';
}
/** Prestation dont le tarif s'applique à cet animal (un chat dans une garde de chien est compté au tarif chat). */
export function typeTarif(typeId: string, aId: string): string {
  const t = typeOf(typeId), a = animal(aId);
  if (t.mode === 'jours' && t.espece && a && a.espece !== t.espece) return types().find(x => x.mode === 'jours' && x.espece === a.espece)?.id || typeId;
  return typeId;
}
// Prix propres à un animal : champ facultatif a.tarifs = { [typeId]: { semaine, weekend, ferie } }. Absent ou vide = tarif général.
export const typesTarifAnimal = (aId: string): Type[] => { const ids = new Set(types().map(t => typeTarif(t.id, aId))); return types().filter(t => ids.has(t.id)); };
export const aPrixPropre = (a: any) => Object.values(a?.tarifs || {}).some((p: any) => p && (p.semaine ?? p.weekend ?? p.ferie) != null);
export async function saveTarifsAnimal(aId: string, tarifs: Record<string, Partial<Prix>>) {
  const a = animal(aId); if (!a) return;
  const propres = Object.fromEntries(Object.entries(tarifs).filter(([, p]) => aPrixPropre({ tarifs: { x: p } })).map(([k, p]) => [k, { semaine: p.semaine ?? null, weekend: p.weekend ?? null, ferie: p.ferie ?? null }]));
  const { tarifs: _, ...reste } = a;
  await put('animaux', { ...reste, ...(Object.keys(propres).length ? { tarifs: propres } : {}), historique: [...(a.historique || []), { date: new Date().toISOString(), champs: 'prix' }] });
}
// 2e unité d'un tarif (champ facultatif unite2) : 'animal' ou absent = prix compté pour chaque animal (comme toujours) ; 'rien' = compté une seule fois par réservation.
const CASES_PRIX = ['semaine', 'weekend', 'ferie'] as const;
/** Prix de l'animal avant partage : c'est lui qui est figé dans la réservation, pour rester juste si on ajoute ou retire un animal. */
export function prixBase(r: any, aId: string): PrixBase {
  if (r.prixFiges?.[aId]) return r.prixFiges[aId];
  const tid = typeTarif(r.typeId, aId), g = tarifOf(tid), propre = animal(aId)?.tarifs?.[tid];
  if (g.unite2 !== 'rien' || g.semaine == null) return prixFusion(propre, g);
  const communs = CASES_PRIX.filter(k => propre?.[k] == null);
  return { ...prixFusion(propre, { semaine: g.semaine, weekend: g.weekend ?? g.semaine, ferie: g.ferie ?? g.semaine }), ...(communs.length ? { communs } : {}) };
}
/** Cases de prix réellement partagées avec un autre animal de la réservation (avant = seulement ceux qui le précèdent). */
export function prixPartages(r: any, aId: string, avant = false): (keyof Prix)[] {
  const ids: string[] = r.animaux || [], i = ids.indexOf(aId), tid = typeTarif(r.typeId, aId);
  const autres = ids.filter((b, j) => b !== aId && (!avant || j < i) && typeTarif(r.typeId, b) === tid);
  return (prixBase(r, aId).communs || []).filter(k => autres.some(b => prixBase(r, b).communs?.includes(k)));
}
/** Prix compté pour cet animal : un prix commun est porté par le premier animal concerné, 0 pour les suivants. */
export function prixPour(r: any, aId: string): Prix {
  const p = prixBase(r, aId), deja = prixPartages(r, aId, true); const v = (k: keyof Prix) => deja.includes(k) ? 0 : p[k];
  return { semaine: v('semaine'), weekend: v('weekend'), ferie: v('ferie') };
}
/** Le prix mis dans la fiche d'un animal passe avant le prix figé, tant que la réservation n'a pas de décompte. Le tarif général, lui, reste figé. */
export function resaAJour(r: any): any {
  if (!r?.prixFiges || (r.id && all('decomptes').some(d => (d.reservationIds || []).includes(r.id)))) return r;
  const figes = { ...r.prixFiges }; let change = false;
  for (const a of r.animaux || []) {
    const propre = animal(a)?.tarifs?.[typeTarif(r.typeId, a)], f = figes[a];
    if (!f || !propre || !CASES_PRIX.some(k => propre[k] != null && (propre[k] !== f[k] || f.communs?.includes(k)))) continue;
    const communs = (f.communs || []).filter((k: keyof Prix) => propre[k] == null);
    figes[a] = { ...prixFusion(propre, f), ...(communs.length ? { communs } : {}) }; change = true;
  }
  if (!change) return r;
  const n = { ...r, prixFiges: figes }; return { ...n, montant: montantResa(n) };
}
export function lignesResa(r: any, aId: string) {
  const t = typeOf(r.typeId); const p = prixPour(r, aId);
  if (t.mode === 'jours') return calcGarde(r.debut, r.hDebut, r.fin || r.debut, r.hFin, p, r.tranches || settings().tranches);
  const ty = dayType(r.debut); const base = (p[ty] ?? p.semaine ?? 0) as number;
  return [{ date: r.debut, label: t.label, heure: `${r.hDebut}–${r.hFin}`, type: ty, base, part: 1, montant: base }];
}
export const montantResa = (r: any) => r.montantManuel != null && r.montantManuel !== '' ? +r.montantManuel : round2((r.animaux || []).reduce((s: number, a: string) => s + total(lignesResa(r, a)), 0));
export async function saveResa(r: any) {
  if (!r.prixFiges) { r.prixFiges = {}; }
  for (const a of r.animaux || []) if (!r.prixFiges[a]) r.prixFiges[a] = prixBase({ ...r, prixFiges: null }, a);
  r = resaAJour(r);
  r.tranches ||= settings().tranches; r.montant = montantResa(r);
  const saved = await put('resas', r);
  for (const id of r.animaux || []) { const m = maitreDe(animal(id)); if (m) await put('maitres', { ...m, derniereActivite: today() }); }
  return saved;
}
// Paiements / décomptes
export const paiementsDe = (decId: string) => all('paiements').filter(p => p.decompteId === decId);
export const paye = (d: any) => round2(paiementsDe(d.id).reduce((s, p) => s + +p.montant, 0) + (d.acompteDeduit || 0));
export function statutDecompte(d: any) { const p = paye(d); return p <= 0 ? 'a_payer' : p + 0.004 < d.total ? 'partiel' : 'paye'; }
export const STATUT_DEC: Record<string, string> = { a_payer: 'À payer', partiel: 'Partiellement payé', paye: 'Payé' };
export function nextNumero(year = new Date().getFullYear()) {
  const n = all('decomptes').filter(d => (d.numero || '').startsWith(year + '-')).map(d => +d.numero.split('-')[1]);
  return `${year}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')}`;
}
export function impayes() {
  const o: any[] = []; const t = today();
  for (const d of all('decomptes')) { const reste = round2(d.total - paye(d)); if (reste > 0.004) o.push({ kind: 'decompte', d, reste, retard: d.echeance && d.echeance < t ? Math.round((Date.parse(t) - Date.parse(d.echeance)) / 864e5) : 0 }); }
  for (const r of actives()) if (r.acompte?.montant && !r.acompte.recu) o.push({ kind: 'acompte', r, reste: +r.acompte.montant, retard: r.acompte.limite && r.acompte.limite < t ? Math.round((Date.parse(t) - Date.parse(r.acompte.limite)) / 864e5) : 0 });
  return o.sort((a, b) => b.retard - a.retard);
}
// Liste d'attente : demandes satisfiables
export function attentesDisponibles() {
  const s = settings();
  return all('attente').filter(w => w.statut === 'attente').sort((a, b) => a.demande.localeCompare(b.demande)).filter(w => {
    const days = range(w.debut, w.fin || w.debut);
    return days.every(d => presents(d).length + (w.animaux?.length || 1) <= s.seuilCapacite) && mouvements(w.debut).length < s.maxMouvements;
  });
}
export async function archiveAttentes() { if (db.readonly) return; const t = today(); for (const w of all('attente')) if (w.statut === 'attente' && (w.fin || w.debut) < t) await put('attente', { ...w, statut: 'archivee' }); }
// Promenades récurrentes
export function recurrences(debut: string, jusqua: string, tousLes = 7) { const o: string[] = []; for (let d = debut; d <= jusqua; d = addDays(d, tousLes)) o.push(d); return o; }
// Suppression RGPD
export async function effacerMaitre(mid: string) {
  const anim = animauxDe(mid).filter(a => (a.maitres || []).length <= 1);
  for (const a of anim) {
    for (const j of all('journal').filter(j => j.animalId === a.id)) { for (const p of j.photos || []) await db.delBlob(p); await db.del('journal', j.id); }
    for (const p of [a.photo, a.photoOrig, ...(a.galerie || []), a.sante?.carnet]) await db.delBlob(p);
    await db.del('animaux', a.id);
  }
  for (const a of animauxDe(mid)) await put('animaux', { ...a, maitres: a.maitres.filter((x: string) => x !== mid) });
  for (const c of all('contrats').filter(c => c.maitreId === mid)) { await db.delBlob(c.signature); await db.delBlob(c.pdf); await db.del('contrats', c.id); }
  for (const d of all('decomptes').filter(d => d.maitreId === mid)) await put('decomptes', { ...d, maitreId: null, maitreNom: 'Client effacé', animauxNoms: d.animaux?.map(() => 'Animal'), anonyme: true, pdf: null });
  for (const r of reservations().filter(r => r.maitreId === mid || (r.animaux || []).some((x: string) => anim.find(a => a.id === x)))) await put('resas', { ...r, maitreId: null, animaux: [], anonyme: true, remarque: '' });
  for (const w of all('attente').filter(w => w.maitreId === mid)) await db.del('attente', w.id);
  await db.del('maitres', mid);
}
/** Supprime définitivement un animal (pensé pour les fiches archivées) : fiche, photos, carnet, journaux et liens/ententes notés sur les autres fiches.
 *  Les réservations le perdent de leur liste (anonymisées si plus aucun animal) ; les décomptes gardent son nom pour la comptabilité. */
export async function effacerAnimal(aid: string) {
  const a = db.get('animaux', aid); if (!a) return;
  for (const j of all('journal').filter(j => j.animalId === aid)) { for (const p of j.photos || []) await db.delBlob(p); await db.del('journal', j.id); }
  for (const p of new Set([a.photo, a.photoOrig, ...(a.galerie || []), a.sante?.carnet].filter(Boolean))) await db.delBlob(p);
  for (const b of all('animaux').filter(b => b.id !== aid && ((b.liens || []).some((l: any) => l.id === aid) || b.ententes?.[aid]))) {
    const e = { ...(b.ententes || {}) }; delete e[aid];
    await put('animaux', { ...b, liens: (b.liens || []).filter((l: any) => l.id !== aid), ententes: e });
  }
  for (const r of reservations().filter(r => (r.animaux || []).includes(aid))) { const reste = r.animaux.filter((x: string) => x !== aid); await put('resas', reste.length ? { ...r, animaux: reste } : { ...r, animaux: [], anonyme: true }); }
  for (const w of all('attente').filter(w => (w.animaux || []).includes(aid))) { const reste = w.animaux.filter((x: string) => x !== aid); if (reste.length) await put('attente', { ...w, animaux: reste }); else await db.del('attente', w.id); }
  await db.del('animaux', aid);
}
export const inactifs = () => { const lim = addDays(today(), -365 * settings().rgpdAns); return maitres().filter(m => (m.derniereActivite || m.created?.slice(0, 10) || today()) < lim); };
export { dt, iso };
