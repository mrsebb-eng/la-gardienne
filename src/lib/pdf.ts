import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { settings, animal, maitre, nomMaitre, maitreDe, faceOf, autresContacts, coordDecompte } from './store';
import { eur } from './pricing';
import { fr, frLong, JOURS } from './dates';
import { getBlob } from './db';
import { barres, nettoyerPuce } from './barcode';
const VERT = [6, 86, 62] as const, PECHE = [248, 203, 173] as const, GRIS = [217, 217, 217] as const;
const imgCache: Record<string, string> = {};
async function toDataURL(src: string | Blob) {
  if (typeof src === 'string' && imgCache[src]) return imgCache[src];
  const b = typeof src === 'string' ? await (await fetch(src)).blob() : src;
  const u: string = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b); });
  if (typeof src === 'string') imgCache[src] = u; return u;
}
async function jpegOf(b: Blob) { // jsPDF ne lit pas le WebP : conversion en JPEG
  const bmp = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0); return { url: c.toDataURL('image/jpeg', .85), w: bmp.width, h: bmp.height };
}
async function script(text: string, color = '#9BB835', px = 64) {
  try { await (document as any).fonts.load(`${px}px Yellowtail`); } catch { /* */ }
  const c = document.createElement('canvas'); const x = c.getContext('2d')!; x.font = `${px}px Yellowtail`;
  c.width = Math.ceil(x.measureText(text).width) + 20; c.height = Math.ceil(px * 1.4);
  const y = c.getContext('2d')!; y.font = `${px}px Yellowtail`; y.fillStyle = color; y.textBaseline = 'middle'; y.fillText(text, 10, c.height / 2);
  return { url: c.toDataURL('image/png'), ratio: c.width / c.height };
}
export async function entete(doc: jsPDF, variant: 'carre' | 'noir' = 'carre', coord?: { adresse: string; iban: string }) {
  const s = coord ? { ...settings(), adresse: coord.adresse, ville: '', iban: coord.iban } : settings();
  doc.addImage(await toDataURL(variant === 'carre' ? './logo-carre.jpg' : './logo-noir.jpg'), 'JPEG', 15, 12, 34, 34);
  const n = await script('La Gardienne de vos Compagnons', variant === 'carre' ? '#5C7A12' : '#333333');
  doc.addImage(n.url, 'PNG', 55, 12, 8 * n.ratio, 8);
  doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(10); doc.setTextColor(20);
  let y = 26; for (const l of [s.nom, s.adresse, s.ville].filter(Boolean)) { doc.text(l, 55, y); y += 5; }
  if (s.iban) { y += 2; doc.setTextColor(...[92, 122, 18] as [number, number, number]); doc.text('Par virement :', 55, y); y += 5; doc.setTextColor(20); doc.text(`IBAN : ${s.iban}`, 55, y); }
  doc.setFont('helvetica', 'normal');
}
const money = (n: number | null | undefined) => n == null ? '/' : eur(n);
export async function decomptePDF(d: any): Promise<File> {
  const s = { ...settings(), ...coordDecompte(d) }; const doc = new jsPDF({ unit: 'mm', format: 'a4' }); await entete(doc, 'carre', coordDecompte(d));
  doc.setFontSize(16); doc.setTextColor(20); doc.text('Décompte', 15, 60);
  doc.setFontSize(9); doc.setTextColor(80); doc.text(`N° ${d.numero} · ${fr(d.date)}${d.maitreNom ? ' · ' + d.maitreNom : ''}`, 195, 60, { align: 'right' });
  const noms: string[] = d.animauxNoms || []; const nomsTxt = noms.length > 1 ? noms.slice(0, -1).join(', ') + ' et ' + noms.at(-1) : noms[0] || '';
  const desc: { t: string; hl?: boolean; b?: boolean }[] = [{ t: `Gardiennage de ${nomsTxt} ${d.lieu === 'client' ? 'au domicile du client' : 'à mon domicile'}` }];
  if (d.tarifsTxt?.length) { desc.push({ t: 'Tarifs appliqués :' }); for (const t of d.tarifsTxt) desc.push({ t: '      »  ' + t.t, hl: t.hl }); }
  for (const m of d.mentions || []) desc.push({ t: m });
  autoTable(doc, {
    startY: 64, theme: 'grid', margin: { left: 15, right: 15 }, head: [['Description']], body: desc.map(x => [x.t]),
    headStyles: { fillColor: VERT as any, textColor: 255, fontStyle: 'normal', fontSize: 10, cellPadding: 1.2 },
    bodyStyles: { fontSize: 9.5, cellPadding: { top: .6, bottom: .6, left: 2, right: 2 }, lineWidth: 0 }, tableLineColor: 20, tableLineWidth: .3,
    didParseCell: (h) => { if (h.section === 'body' && desc[h.row.index]?.hl) h.cell.styles.fillColor = PECHE as any; },
  });
  const cols = noms.map(n => `Tarifs pour ${n}`); const y0 = (doc as any).lastAutoTable.finalY + 10;
  const body: any[] = d.lignes.map((l: any) => [`${l.label}${l.heure ? ` (${l.heure.replace(':', 'h')})` : ''}`, ...noms.map((_, i) => money(l.montants?.[i]))]);
  for (const x of d.libres || []) body.push([x.label, ...noms.map((_, i) => i === 0 ? money(+x.montant) : '')]);
  if (d.remise) body.push(['Remise', ...noms.map((_, i) => i === 0 ? '- ' + eur(+d.remise) : '')]);
  const nL = body.length;
  body.push(['', ...d.sousTotaux.map((x: number) => eur(x))]);
  body.push([{ content: 'Total', styles: { halign: 'right', fontStyle: 'bold' } }, ...noms.map((_, i) => i === noms.length - 1 ? { content: eur(d.total), styles: { fontStyle: 'bold' } } : '')]);
  autoTable(doc, {
    startY: y0, theme: 'plain', margin: { left: 15, right: 15 }, head: [['Détail (dates)', ...cols]], body,
    headStyles: { fontStyle: 'bold', halign: 'center', fontSize: 10 }, bodyStyles: { fontSize: 9.5, cellPadding: 1 },
    columnStyles: { 0: { cellWidth: 80, fontStyle: 'bold' } },
    didParseCell: (h) => {
      if (h.section !== 'body') return; const l = d.lignes[h.row.index];
      if (h.row.index < d.lignes.length && l && l.type !== 'semaine') h.cell.styles.fillColor = PECHE as any;
      if (h.row.index === nL) h.cell.styles.fontStyle = 'bold';
      if (h.row.index === nL + 1) h.cell.styles.fillColor = GRIS as any;
    },
  });
  let y = (doc as any).lastAutoTable.finalY + 8; doc.setFontSize(9); doc.setTextColor(60);
  if (d.acompteDeduit) { doc.text(`Acompte reçu : ${eur(d.acompteDeduit)} – reste à payer : ${eur(d.total - d.acompteDeduit)}`, 15, y); y += 6; }
  if (s.iban) { doc.text(`Merci de verser le montant sur le compte ${s.iban} avec la communication « Décompte ${d.numero} ».`, 15, y); y += 6; }
  const bas = (txt: string, style: string, color: [number, number, number], size: number) => {
    doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); const ls = doc.splitTextToSize(txt, 180); const h = ls.length * size * .42 + 2;
    if (y + h > 278) { doc.addPage(); y = 20; } doc.text(ls, 15, y + size * .3); y += h + 3; doc.setFont('helvetica', 'normal');
  };
  if (s.carnet?.trim()) { y += 2; bas(s.carnet.trim(), 'bold', [92, 122, 18], 10); }
  if (d.message?.trim()) { y += 2; bas(d.message.trim(), 'normal', [20, 20, 20], 10); }
  doc.setFontSize(7.5); doc.setTextColor(110); doc.text(doc.splitTextToSize(s.rgpd, 180), 15, 285);
  return new File([doc.output('blob')], `Decompte-${d.numero}.pdf`, { type: 'application/pdf' });
}
export async function urgencePDF(a: any): Promise<File> {
  const s = settings(); const m = maitreDe(a); const doc = new jsPDF({ unit: 'mm', format: 'a4' }); await entete(doc, 'noir');
  doc.setFontSize(20); doc.setTextColor(194, 59, 42); doc.text(`Fiche d'urgence : ${a.nom}`, 15, 62);
  if (a.photo) { const b = await getBlob(a.photo); if (b) { const j = await jpegOf(b); const w = 45, h = w * j.h / j.w; doc.addImage(j.url, 'JPEG', 150, 68, w, Math.min(h, 60)); } }
  const sa = a.sante || {}; const rows = [
    ['Espèce / race', `${a.espece || ''} ${a.race ? '· ' + a.race : ''}`], ['Puce', a.puce || '—'], ['Maladies', [(sa.maladies || []).join(', '), sa.maladiesNote].filter(Boolean).join('\n') || 'Aucune connue'], ['Allergies', sa.allergies || 'Aucune connue'],
    ['Traitements', (sa.traitements || []).map((t: any) => `${t.med} ${t.dose || ''} ${t.horaires || ''}`).join('\n') || 'Aucun'],
    ['Vétérinaire', [sa.veto?.nom, sa.veto?.tel, sa.veto?.adresse].filter(Boolean).join(' · ') || '—'],
    ['Maître', [nomMaitre(m), m?.tels?.[0]].filter(Boolean).join(' · ')], ["Contact d'urgence", [m?.urgence?.nom, m?.urgence?.tel].filter(Boolean).join(' · ') || '—'],
    ...(autresContacts(m).length ? [['Autres contacts', autresContacts(m).map(c => [c.libelle, c.tel].filter(Boolean).join(' · ')).join('\n')]] : []),
    ['Assurance', a.assurance || '—'], ['Clinique de garde', [s.clinique.nom, s.clinique.tel, s.clinique.adresse].filter(Boolean).join(' · ') || '—'],
    ['Alimentation', [a.alimentation?.marque, a.alimentation?.quantite, a.alimentation?.horaires, a.alimentation?.interdits && 'Interdits : ' + a.alimentation.interdits].filter(Boolean).join(' · ') || '—'],
  ];
  if (a.puce && nettoyerPuce(a.puce)) { const { bars, width } = barres(nettoyerPuce(a.puce)); const W = 50, x0 = 147, y0 = 134, u = W / width;
    doc.setFillColor(0, 0, 0); for (const [x, w] of bars) doc.rect(x0 + x * u, y0, w * u, 14, 'F');
    doc.setFontSize(9); doc.setTextColor(20); doc.text(nettoyerPuce(a.puce), x0 + W / 2, y0 + 18, { align: 'center' }); }
  autoTable(doc, { startY: 70, margin: { left: 15, right: 65 }, theme: 'grid', body: rows, bodyStyles: { fontSize: 10.5 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40, fillColor: [245, 248, 238] } } });
  return new File([doc.output('blob')], `Urgence-${a.nom}.pdf`, { type: 'application/pdf' });
}
export async function journalPDF(j: any, snapshot?: string): Promise<File> {
  const a = animal(j.animalId); const doc = new jsPDF({ unit: 'mm', format: 'a4' }); await entete(doc, 'noir');
  doc.setFontSize(16); doc.setTextColor(20); doc.text(`${j.blessure ? 'Blessure' : 'Journal'} : ${a?.nom || ''}`, 15, 62);
  doc.setFontSize(10); doc.text(`${frLong(j.date)} à ${j.heure || ''}`, 15, 69);
  let y = 76; const b = j.blessure;
  const rows: string[][] = [];
  if (b) rows.push(['Type', b.type || ''], ['Gravité', b.gravite || ''], ['Circonstances', b.circonstances || ''], ['Soins', b.soins || '']);
  if (j.texte) rows.push(['Commentaire', j.texte]);
  for (const s of j.suivi || []) rows.push([`Suivi ${fr(s.date)}`, s.texte || '']);
  autoTable(doc, { startY: y, margin: { left: 15, right: 15 }, theme: 'grid', body: rows, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 38 } } });
  y = (doc as any).lastAutoTable.finalY + 6;
  if (snapshot) { doc.addImage(snapshot, 'PNG', 15, y, 180, 70); y += 74; }
  for (const id of [...(j.photos || []), ...(j.suivi || []).flatMap((s: any) => s.photos || [])]) {
    const bl = await getBlob(id); if (!bl) continue; const im = await jpegOf(bl); const w = 85, h = Math.min(90, w * im.h / im.w);
    if (y + h > 285) { doc.addPage(); y = 15; } doc.addImage(im.url, 'JPEG', 15, y, w, h); y += h + 4;
  }
  return new File([doc.output('blob')], `${j.blessure ? 'Blessure' : 'Journal'}-${a?.nom || ''}-${j.date}.pdf`, { type: 'application/pdf' });
}
export async function contratPDF(c: any, texte: string, sig: Blob): Promise<File> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }); await entete(doc, 'noir');
  doc.setFontSize(10.5); doc.setTextColor(20); const lines = doc.splitTextToSize(texte, 180); doc.text(lines, 15, 60);
  const y = Math.min(250, 62 + lines.length * 5);
  doc.text(`Signé le ${fr(c.date)} par ${c.signataire}`, 15, y + 4);
  const s = await toDataURL(sig); doc.addImage(s, 'PNG', 15, y + 7, 70, 28);
  return new File([doc.output('blob')], `Contrat-${c.signataire.replace(/\s+/g, '-')}-${c.date}.pdf`, { type: 'application/pdf' });
}
export async function codePDF(code: string): Promise<File> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }); doc.setFontSize(18); doc.text('Code de récupération', 15, 25); doc.setFontSize(11);
  doc.text(doc.splitTextToSize('Application La Gardienne de vos Compagnons. Ce code ouvre l’application si le mot de passe est oublié, sur l’appareil où il a été créé. Range cette feuille chez toi, loin du téléphone, puis efface ce fichier.'.replace(/’/g, "'"), 180), 15, 36);
  doc.setFont('courier', 'bold'); doc.setFontSize(20); doc.text(code, 15, 66); doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.text(`Créé le ${new Date().toLocaleDateString('fr-BE')}`, 15, 78);
  return new File([doc.output('blob')], 'Code-de-recuperation.pdf', { type: 'application/pdf' });
}
export { JOURS, faceOf, maitre };
