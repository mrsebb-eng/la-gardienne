// Export des rapports : PDF (avec l'en-tête du logo) et Excel (une feuille par rubrique)
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { entete } from './pdf';
import { ecart, type Stats } from './stats';
import { eur } from './pricing';
import { fr, frCourt, JOURS } from './dates';

const VERT: [number, number, number] = [6, 86, 62], CLAIR: [number, number, number] = [230, 239, 208];
const pct = (x: number) => `${Math.round(x * 100)} %`;
const evo = (a: number, b: number) => { const e = ecart(a, b); return e == null ? (a ? 'nouveau' : '—') : `${e >= 0 ? '+' : '−'}${Math.abs(Math.round(e * 100))} %`; };
const nb = (x: number) => x.toLocaleString('fr-BE', { maximumFractionDigits: 1 });
const nomFichier = (t: string) => 'Rapport-' + t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

function resume(s: Stats, n1: Stats): [string, string, string, string][] {
  return [
    ['Encaissé', eur(s.encaisse), eur(n1.encaisse), evo(s.encaisse, n1.encaisse)],
    ['Dépenses', eur(s.depenses), eur(n1.depenses), evo(s.depenses, n1.depenses)],
    ['Solde (encaissé − dépenses)', eur(s.solde), eur(n1.solde), evo(s.solde, n1.solde)],
    ['Prestations réalisées', eur(s.prestations), eur(n1.prestations), evo(s.prestations, n1.prestations)],
    ['Réservations', String(s.nbResas), String(n1.nbResas), evo(s.nbResas, n1.nbResas)],
    ['Annulations', String(s.annulees), String(n1.annulees), ''],
    ['Panier moyen', eur(s.panierMoyen), eur(n1.panierMoyen), evo(s.panierMoyen, n1.panierMoyen)],
    ['Journées de garde chez moi', String(s.journeesDomicile), String(n1.journeesDomicile), evo(s.journeesDomicile, n1.journeesDomicile)],
    ['Journées de garde chez le client', String(s.journeesClient), String(n1.journeesClient), evo(s.journeesClient, n1.journeesClient)],
    ['Taux d’occupation (jours avec au moins un animal)', pct(s.tauxOccupation), pct(n1.tauxOccupation), ''],
    [`Remplissage (capacité ${s.seuil} / jour)`, pct(s.tauxRemplissage), pct(n1.tauxRemplissage), ''],
    ['Jours complets', String(s.joursComplets), String(n1.joursComplets), ''],
    ['Durée moyenne d’un séjour (jours)', nb(s.dureeMoy), nb(n1.dureeMoy), ''],
    ['Délai moyen de réservation (jours)', s.delaiMoy == null ? '—' : String(s.delaiMoy), n1.delaiMoy == null ? '—' : String(n1.delaiMoy), ''],
    ['Clients servis', String(s.clients), String(n1.clients), evo(s.clients, n1.clients)],
    ['Nouveaux clients', String(s.nouveauxClients.length), String(n1.nouveauxClients.length), ''],
    ['Kilomètres', nb(s.km), nb(n1.km), evo(s.km, n1.km)],
    ['Impayés en cours (aujourd’hui)', eur(s.impayesTotal), '', ''],
  ];
}

export async function rapportPDF(s: Stats, n1: Stats, titre: string): Promise<File> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }); await entete(doc);
  doc.setFontSize(16); doc.setTextColor(20); doc.text('Rapport d’activité', 15, 58);
  doc.setFontSize(10); doc.setTextColor(80); doc.text(`${titre} · du ${fr(s.periode.from)} au ${fr(s.periode.to)}`, 195, 58, { align: 'right' });
  let y = 63;
  const table = (titreT: string, head: string[], body: (string | number)[][], right: number[] = []) => {
    if (!body.length) return;
    if (y > 250) { doc.addPage(); y = 18; }
    doc.setFontSize(11.5); doc.setTextColor(...VERT); doc.text(titreT, 15, y + 4); y += 6;
    const cs: any = {}; for (const c of right) cs[c] = { halign: 'right' };
    autoTable(doc, { startY: y, theme: 'grid', margin: { left: 15, right: 15 }, head: [head], body: body.map(r => r.map(String)), columnStyles: cs,
      headStyles: { fillColor: VERT, textColor: 255, fontSize: 9, cellPadding: 1.4 }, bodyStyles: { fontSize: 9, cellPadding: 1.2 }, alternateRowStyles: { fillColor: CLAIR } });
    y = (doc as any).lastAutoTable.finalY + 7;
  };
  table('Résumé', ['Indicateur', 'Période', 'Même période an dernier', 'Évolution'], resume(s, n1), [1, 2, 3]);
  table('Par période', ['Période', 'Encaissé', 'Dépenses', 'Solde', 'Journées de garde'], [...s.series.map(x => [x.label, eur(x.enc), eur(x.dep), eur(x.enc - x.dep), x.journees]), ['Total', eur(s.encaisse), eur(s.depenses), eur(s.solde), s.journeesDomicile]], [1, 2, 3, 4]);
  table('Revenus par type de prestation', ['Prestation', 'Réservations', 'Journées', 'Montant'], s.parType.map(x => [x.label, x.nb || 0, x.journees || 0, eur(x.montant)]), [1, 2, 3]);
  table('Meilleurs clients', ['Client', 'Réservations', 'Journées', 'Montant'], s.parMaitre.slice(0, 15).map(x => [x.label, x.nb || 0, x.journees || 0, eur(x.montant)]), [1, 2, 3]);
  table('Animaux', ['Animal', 'Journées', 'Montant'], s.parAnimal.slice(0, 15).map(x => [x.label, x.journees || 0, eur(x.montant)]), [1, 2]);
  table('Dépenses par catégorie', ['Catégorie', 'Nombre', 'Montant'], s.depParCat.map(x => [x.label, x.nb || 0, eur(x.montant)]), [1, 2]);
  table('Modes de paiement', ['Mode', 'Paiements', 'Montant'], s.parMode.map(x => [x.label, x.nb || 0, eur(x.montant)]), [1, 2]);
  table('Fréquentation par jour de la semaine (animaux chez moi en moyenne)', JOURS.map(j => j.slice(0, 3) + '.'), [s.parJourSemaine.map(nb)]);
  table('Journées les plus chargées', ['Date', 'Animaux chez moi'], s.joursCharges.map(j => [`${frCourt(j.date)} ${j.date.slice(0, 4)}`, j.n + (j.complet ? ' (complet)' : '')]), [1]);
  table('Durée des séjours', s.durees.map(d => d.label), [s.durees.map(d => d.n)]);
  table('Kilométrage par adresse', ['Adresse', 'Déplacements', 'Km'], s.kmParAdresse.map(x => [x.label, x.nb || 0, nb(x.montant)]), [1, 2]);
  table('Impayés par ancienneté (aujourd’hui)', ['Ancienneté', 'Nombre', 'Montant'], s.impayesAge.map(x => [x.label, x.nb || 0, eur(x.montant)]), [1, 2]);
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`Édité le ${new Date().toLocaleDateString('fr-BE')} · page ${i}/${n}`, 195, 290, { align: 'right' }); }
  return new File([doc.output('blob')], nomFichier(titre) + '.pdf', { type: 'application/pdf' });
}

export async function rapportXLSX(s: Stats, titre: string): Promise<File> {
  const XLSX = await import('xlsx'); const wb = XLSX.utils.book_new();
  const feuille = (nom: string, rows: any[]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Aucune donnée' }]), nom);
  feuille('Résumé', [{ Indicateur: 'Période', Valeur: `${fr(s.periode.from)} au ${fr(s.periode.to)}` },
    { Indicateur: 'Encaissé (€)', Valeur: s.encaisse }, { Indicateur: 'Dépenses (€)', Valeur: s.depenses }, { Indicateur: 'Solde (€)', Valeur: s.solde },
    { Indicateur: 'Prestations réalisées (€)', Valeur: s.prestations }, { Indicateur: 'Réservations', Valeur: s.nbResas }, { Indicateur: 'Annulations', Valeur: s.annulees },
    { Indicateur: 'Panier moyen (€)', Valeur: s.panierMoyen }, { Indicateur: 'Journées de garde chez moi', Valeur: s.journeesDomicile }, { Indicateur: 'Journées de garde chez le client', Valeur: s.journeesClient },
    { Indicateur: 'Taux d’occupation (%)', Valeur: Math.round(s.tauxOccupation * 1000) / 10 }, { Indicateur: `Remplissage, capacité ${s.seuil} (%)`, Valeur: Math.round(s.tauxRemplissage * 1000) / 10 },
    { Indicateur: 'Jours complets', Valeur: s.joursComplets }, { Indicateur: 'Durée moyenne d’un séjour (jours)', Valeur: s.dureeMoy }, { Indicateur: 'Délai moyen de réservation (jours)', Valeur: s.delaiMoy ?? '' },
    { Indicateur: 'Clients servis', Valeur: s.clients }, { Indicateur: 'Nouveaux clients', Valeur: s.nouveauxClients.length }, { Indicateur: 'Kilomètres', Valeur: s.km },
    { Indicateur: 'Impayés en cours (€)', Valeur: s.impayesTotal }]);
  feuille('Par période', s.series.map(x => ({ Période: x.label, Du: fr(x.from), Au: fr(x.to), 'Encaissé (€)': x.enc, 'Encaissé an dernier (€)': x.encN1, 'Dépenses (€)': x.dep, 'Solde (€)': Math.round((x.enc - x.dep) * 100) / 100, 'Prestations (€)': x.prest, 'Journées de garde': x.journees })));
  feuille('Prestations', s.parType.map(x => ({ Prestation: x.label, Réservations: x.nb, Journées: x.journees, 'Montant (€)': x.montant })));
  feuille('Clients', s.parMaitre.map(x => ({ Client: x.label, Réservations: x.nb, Journées: x.journees, 'Montant (€)': x.montant })));
  feuille('Animaux', s.parAnimal.map(x => ({ Animal: x.label, Journées: x.journees, 'Montant (€)': x.montant })));
  feuille('Dépenses', s.depParCat.map(x => ({ Catégorie: x.label, Nombre: x.nb, 'Montant (€)': x.montant })));
  feuille('Paiements', s.parMode.map(x => ({ Mode: x.label, Nombre: x.nb, 'Montant (€)': x.montant })));
  feuille('Jours chargés', [...s.parJourSemaine.map((v, i) => ({ Jour: 'Moyenne du ' + JOURS[i], 'Animaux chez moi': v })), ...s.joursCharges.map(j => ({ Jour: fr(j.date), 'Animaux chez moi': j.n }))]);
  feuille('Kilomètres', s.kmParAdresse.map(x => ({ Adresse: x.label, Déplacements: x.nb, Km: x.montant })));
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], nomFichier(titre) + '.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
