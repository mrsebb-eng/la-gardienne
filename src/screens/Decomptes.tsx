import { useState } from 'react';
import { Top, Ic, go, back, T, Sel, useUI, Empty, Badge, Fab, Seg, Sheet, Ava } from '../ui/kit';
import { maitre, nomMaitre, maitreDe, animal, settings, saveSettings, nextNumero, statutDecompte, STATUT_DEC, paye, paiementsDe, reservations, lignesResa, typeOf, types, tarifOf, actives, coordDecompte, animaux, prixBase, prixPartages, resaAJour, typeTarif, typesTarifAnimal, aPrixPropre, saveTarifsAnimal } from '../lib/store';
import { all, get, put, del } from '../lib/db';
import { today, fr, range, dayType, frLong, holiday, addDays } from '../lib/dates';
import { eur, round2, partLabel, texteTarifs, type Prix, type Tranche } from '../lib/pricing';
import { share } from '../lib/files';

export function Decomptes() {
  const [f, setF] = useState('tous'); const list = all('decomptes').filter(d => f === 'tous' || statutDecompte(d) === f).sort((a, b) => b.numero.localeCompare(a.numero));
  const sans = actives().filter(r => r.debut <= today() && !all('decomptes').some(d => (d.reservationIds || []).includes(r.id)) && (r.montant || 0) > 0).slice(0, 5);
  return <><Top title="Décomptes" actions={<><button className="ib" aria-label="Modèle" onClick={() => go('modele')}><Ic n="doc" /></button><button className="ib" aria-label="Tarifs" onClick={() => go('tarifs')}><Ic n="euro" /></button></>} />
    <div className="pad stack page">
      <Seg label="Filtre" value={f} onChange={setF} opts={[['tous', 'Tous'], ['a_payer', 'À payer'], ['partiel', 'Partiels'], ['paye', 'Payés']]} />
      {sans.length > 0 && <div className="card"><h3>À faire</h3>{sans.map(r => <button key={r.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('decompte/new?r=' + r.id)}><span>{typeOf(r.typeId).icon}</span><div className="b"><b>{r.animaux.map((a: string) => animal(a)?.nom).join(', ')}</b><small>{fr(r.debut)} → {fr(r.fin)} · {eur(resaAJour(r).montant)}</small></div><span className="btn sm til">Faire</span></button>)}</div>}
      {list.length ? <div className="list">{list.map(d => { const s = statutDecompte(d); return <button key={d.id} className="item" onClick={() => go('decompte/' + d.id)}>
        <div className="b"><b>{d.numero} · {d.maitreNom}</b><small>{(d.animauxNoms || []).join(', ')} · {fr(d.date)}</small></div><div style={{ textAlign: 'right' }}><b className="num">{eur(d.total)}</b><Badge k={s === 'paye' ? 'ok' : s === 'partiel' ? 'att' : 'err'}>{STATUT_DEC[s]}</Badge></div></button>; })}</div>
        : <Empty icon="doc">Aucun décompte. Ouvre une réservation et touche « Faire le décompte ».</Empty>}
    </div><Fab label="Nouveau décompte" onClick={() => go('decompte/new')} /></>;
}
/** Tarifs réellement appliqués aux animaux de ces réservations (prix propres et prix déjà figés compris). */
function tarifsTxt(resas: any[]) {
  return texteTarifs(resas.flatMap(r => r.animaux.map((a: string) => { const tid = typeTarif(r.typeId, a); const t = typeOf(tid);
    return { typeId: tid, label: t.label, chien: t.espece === 'chien', unite: tarifOf(tid).unite, nom: animal(a)?.nom || 'Animal', prix: { ...prixBase(r, a), communs: prixPartages(r, a) } }; })), resas.length > 1);
}
export function buildDecompte(rid: string) {
  const r = get('resas', rid); const mid = r.maitreId || maitreDe(animal(r.animaux[0]))?.id;
  const grp = reservations().filter(x => x.statut !== 'annulee' && x.id !== r.id && (x.maitreId === mid) && x.debut <= (r.fin || r.debut) && (x.fin || x.debut) >= r.debut && typeOf(x.typeId).mode === 'jours' && !all('decomptes').some(d => d.reservationIds?.includes(x.id)));
  const ids: string[] = []; const rOf: Record<string, any> = {};
  // Un animal présent dans deux réservations n'est compté que dans la première
  const resas = [r, ...grp].map(x => { const miens = x.animaux.filter((a: string) => !ids.includes(a)); const y = resaAJour({ ...x, animaux: miens }); for (const a of miens) { ids.push(a); rOf[a] = y; } return y; });
  const m = maitre(mid); const per: Record<string, Record<string, any>> = {};
  for (const a of ids) { per[a] = {}; for (const l of lignesResa(rOf[a], a)) per[a][l.date] = l; }
  const dates = [...new Set(Object.values(per).flatMap(p => Object.keys(p)))].sort();
  const lignes = dates.map(d => { const any = ids.map(a => per[a][d]).find(Boolean); return { date: d, label: any.label[0].toUpperCase() + any.label.slice(1), heure: ids.map(a => per[a][d]?.heure).find(h => h && !h.includes('–')) || (any.heure || ''), type: dayType(d), montants: ids.map(a => per[a][d] ? (!per[a][d].montant ? null : per[a][d].montant) : null) }; });
  const ac = resas.reduce((s, x) => s + (x.acompte?.recu ? +x.acompte.montant || 0 : 0), 0);
  return recalc({ numero: nextNumero(), date: today(), echeance: addDays(today(), 14), maitreId: mid, maitreNom: nomMaitre(m), reservationIds: resas.map(x => x.id), animaux: ids, animauxNoms: ids.map(a => animal(a)?.nom), lieu: r.lieu, lignes, libres: [], remise: null, mentions: [...settings().mentions], tarifsTxt: tarifsTxt(resas), acompteDeduit: ac, ...coordDecompte(null) });
}
export function recalc(d: any) {
  const st = d.animaux.map((_: any, i: number) => round2(d.lignes.reduce((s: number, l: any) => s + (+l.montants[i] || 0), 0)));
  const extra = (d.libres || []).reduce((s: number, x: any) => s + (+x.montant || 0), 0) - (+d.remise || 0);
  return { ...d, sousTotaux: st, total: round2(st.reduce((a: number, b: number) => a + b, 0) + extra) };
}
export function DecompteForm({ id, q }: { id?: string; q: URLSearchParams }) {
  const { toast } = useUI(); const rid = q.get('r');
  const [d, setD] = useState<any>(() => id ? (x => ({ ...x, ...coordDecompte(x) }))(JSON.parse(JSON.stringify(get('decomptes', id)))) : rid ? buildDecompte(rid) : recalc({ numero: nextNumero(), date: today(), maitreId: '', maitreNom: '', reservationIds: [], animaux: [], animauxNoms: ['Animal'], lieu: 'domicile', lignes: [], libres: [{ label: 'Prestation', montant: 0 }], remise: null, mentions: [...settings().mentions], tarifsTxt: [], acompteDeduit: 0, ...coordDecompte(null) }));
  const set = (p: any) => setD((x: any) => recalc({ ...x, ...p }));
  const setM = (li: number, ai: number, v: string) => set({ lignes: d.lignes.map((l: any, i: number) => i === li ? { ...l, montants: l.montants.map((m: any, j: number) => j === ai ? (v.trim() === '' || v.trim() === '/' ? null : +v.replace(',', '.')) : m) } : l) });
  const retirer = (ai: number) => set({ animaux: d.animaux.filter((_: any, i: number) => i !== ai), animauxNoms: d.animauxNoms.filter((_: any, i: number) => i !== ai), lignes: d.lignes.map((l: any) => ({ ...l, montants: l.montants.filter((_: any, i: number) => i !== ai) })) });
  const save = async () => {
    if (!id) for (const i of d.reservationIds || []) { const r = get('resas', i), n = r && resaAJour(r); if (n && n !== r) await put('resas', n); } // la réservation garde le prix utilisé par son décompte
    const s = await put('decomptes', d); toast('Décompte ' + d.numero + ' enregistré'); go('decompte/' + s.id); };
  return <><Top backTo title={`Décompte ${d.numero}`} sub={d.maitreNom} />
    <div className="pad stack page" style={{ maxWidth: 860 }}>
      {!rid && !id && <Sel label="Maître" value={d.maitreId} onChange={v => set({ maitreId: v, maitreNom: nomMaitre(maitre(v)) })} opts={[['', '—'], ...all('maitres').map(m => [m.id, nomMaitre(m)] as [string, string])]} />}
      <div className="g2"><T label="Date" type="date" value={d.date} onChange={(v: string) => set({ date: v })} /><T label="À payer avant le" type="date" value={d.echeance} onChange={(v: string) => set({ echeance: v })} /></div>
      <Sel label="Lieu" value={d.lieu} onChange={v => set({ lieu: v })} opts={[['domicile', 'À mon domicile'], ['client', 'Au domicile du client']]} />
      <T label="Adresse (facultatif)" value={d.adresse} onChange={(v: string) => set({ adresse: v })} placeholder="Rue, numéro, code postal et ville" hint="Laisse vide pour ne pas l’afficher sur ce décompte." />
      <T label="IBAN (facultatif)" value={d.iban} onChange={(v: string) => set({ iban: v.toUpperCase() })} placeholder="BE.." hint="Laisse vide pour ne pas l’afficher sur ce décompte." />
      <div className="card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Détail (dates)</th>{d.animauxNoms.map((n: string, i: number) => <th key={i} className="r">{n}{d.animaux.length > 1 && <button className="ib" style={{ width: 32, height: 32, display: 'inline-grid' }} aria-label={'Retirer ' + n} onClick={() => retirer(i)}><Ic n="x" s={16} /></button>}</th>)}</tr></thead>
        <tbody>{d.lignes.map((l: any, li: number) => <tr key={l.date} className={l.type !== 'semaine' ? 'pe' : ''}><td className="small"><b>{frLong(l.date)}</b>{holiday(l.date) ? ` (${holiday(l.date)})` : ''}{l.heure ? ` (${l.heure.replace(':', 'h')})` : ''}</td>
          {l.montants.map((m: any, ai: number) => <td key={ai} className="r"><input inputMode="decimal" aria-label={`Montant ${d.animauxNoms[ai]} ${fr(l.date)}`} defaultValue={m == null ? '/' : String(m)} onBlur={e => setM(li, ai, e.target.value)} /></td>)}</tr>)}
          {(d.libres || []).map((x: any, i: number) => <tr key={'l' + i}><td><input style={{ width: '100%', textAlign: 'left' }} value={x.label} onChange={e => set({ libres: d.libres.map((y: any, k: number) => k === i ? { ...y, label: e.target.value } : y) })} aria-label="Libellé" /></td><td className="r"><input inputMode="decimal" value={x.montant ?? ''} onChange={e => set({ libres: d.libres.map((y: any, k: number) => k === i ? { ...y, montant: e.target.value } : y) })} aria-label="Montant" /></td></tr>)}
          {d.remise ? <tr><td>Remise</td><td className="r">- {eur(+d.remise)}</td></tr> : null}
          <tr><td></td>{d.sousTotaux.map((s: number, i: number) => <td key={i} className="r"><b>{eur(s)}</b></td>)}</tr>
          <tr className="tot"><td className="r">Total</td><td className="r" colSpan={d.animaux.length || 1}>{eur(d.total)}</td></tr></tbody></table>
        <div className="row" style={{ marginTop: 8 }}><button className="btn sm ghost" onClick={() => set({ libres: [...(d.libres || []), { label: 'Ligne libre', montant: 0 }] })}><Ic n="plus" s={16} />Ligne libre</button>
          <T label="Remise (€)" type="number" value={d.remise} onChange={(v: any) => set({ remise: v })} /></div>
        <p className="tiny muted">Tape « / » ou laisse vide pour « rien ». Les jours de week-end et fériés sont surlignés en pêche.</p></div>
      <div className="card"><h3>Description</h3>
        {d.tarifsTxt.map((t: any, i: number) => <div key={i} className="row"><input className="grow" style={{ minHeight: 40, border: '1.5px solid var(--bord)', borderRadius: 10, padding: '0 10px', background: t.hl ? 'var(--peche)' : '#fff' }} value={t.t} onChange={e => set({ tarifsTxt: d.tarifsTxt.map((x: any, k: number) => k === i ? { ...x, t: e.target.value } : x) })} /><button className="ib" aria-label="Retirer" onClick={() => set({ tarifsTxt: d.tarifsTxt.filter((_: any, k: number) => k !== i) })}><Ic n="x" s={18} /></button></div>)}
        {d.mentions.map((t: string, i: number) => <div key={'m' + i} className="row"><input className="grow" style={{ minHeight: 40, border: '1.5px solid var(--bord)', borderRadius: 10, padding: '0 10px' }} value={t} onChange={e => set({ mentions: d.mentions.map((x: string, k: number) => k === i ? e.target.value : x) })} /><button className="ib" aria-label="Retirer la mention" onClick={() => set({ mentions: d.mentions.filter((_: any, k: number) => k !== i) })}><Ic n="x" s={18} /></button></div>)}
        <button className="btn sm ghost" onClick={() => set({ mentions: [...d.mentions, ''] })}><Ic n="plus" s={16} />Mention</button></div>
      <div className="card"><h3>Bas de la feuille</h3>
        <T label="Phrase sur le carnet de vaccination" type="textarea" value={d.carnet} onChange={(v: string) => set({ carnet: v })} hint="Imprimée sous le tableau. Laisse vide pour ne pas l’afficher sur ce décompte." />
        <T label="Message libre (facultatif)" type="textarea" value={d.message} onChange={(v: string) => set({ message: v })} placeholder="Un petit mot pour le propriétaire…" hint="Imprimé tout en bas de la feuille, sous la phrase du carnet." /></div>
      {d.acompteDeduit > 0 && <div className="warn info">Acompte déjà reçu : {eur(d.acompteDeduit)} (déduit du reste à payer).</div>}
      <div className="row end"><button className="btn ghost" onClick={() => back()}>Annuler</button><button className="btn" onClick={save}><Ic n="check" s={20} />Enregistrer</button></div>
    </div></>;
}
export function DecompteView({ id }: { id: string }) {
  const d = get('decomptes', id); const { toast, confirm } = useUI(); const [busy, setBusy] = useState(false); if (!d) return <Empty>Introuvable.</Empty>;
  const s = statutDecompte(d); const pays = paiementsDe(id); const m = maitre(d.maitreId); const co = coordDecompte(d);
  const pdf = async (mode: 'share' | 'open') => { setBusy(true); try { const f = await (await import('../lib/pdf')).decomptePDF(d); if (mode === 'open') window.open(URL.createObjectURL(f)); else await share({ title: `Décompte ${d.numero}`, text: `Bonjour ${m?.prenom || ''}, voici le décompte pour ${(d.animauxNoms || []).join(' et ')} : ${eur(d.total)}. Merci !`, files: [f] }); } catch (e: any) { toast('PDF : ' + e.message); } setBusy(false); };
  return <><Top backTo="decomptes" title={`Décompte ${d.numero}`} sub={d.maitreNom} actions={<button className="ib" aria-label="Modifier" onClick={() => go(`decompte/${id}/edit`)}><Ic n="edit" /></button>} />
    <div className="pad stack page" style={{ maxWidth: 860 }}>
      <div className="row sb"><Badge k={s === 'paye' ? 'ok' : s === 'partiel' ? 'att' : 'err'}>{STATUT_DEC[s]}</Badge><span className="kpi">{eur(d.total)}</span></div>
      <div className="row"><button className="btn" disabled={busy} onClick={() => pdf('share')}><Ic n="share" s={18} />Partager le PDF</button><button className="btn ghost" disabled={busy} onClick={() => pdf('open')}><Ic n="print" s={18} />Aperçu / imprimer</button>
        {s !== 'paye' && <button className="btn til" onClick={() => go('paiement/new?d=' + id)}><Ic n="euro" s={18} />Paiement reçu</button>}</div>
      <div className="card" style={{ overflowX: 'auto' }}>
        <div className="row" style={{ alignItems: 'flex-start' }}><img src="./logo-carre.jpg" alt="" width={86} height={86} style={{ borderRadius: 4 }} /><div><div className="yt" style={{ color: 'var(--tilt)', fontSize: 22 }}>La Gardienne de vos Compagnons</div><div className="small" style={{ fontStyle: 'italic', fontWeight: 700 }}>{settings().nom}{co.adresse && <><br />{co.adresse}</>}</div>{co.iban && <div className="small" style={{ fontStyle: 'italic' }}><span style={{ color: 'var(--tilt)' }}>Par virement :</span> IBAN : {co.iban}</div>}</div></div>
        <h3 style={{ marginTop: 12 }}>Décompte</h3>
        <div style={{ border: '1.5px solid #222', fontSize: 13.5 }}><div style={{ background: 'var(--vert)', color: '#fff', padding: '2px 6px' }}>Description</div><div style={{ padding: '4px 6px' }}>
          <div>Gardiennage de {(d.animauxNoms || []).join(' et ')} {d.lieu === 'client' ? 'au domicile du client' : 'à mon domicile'}</div>{d.tarifsTxt?.length > 0 && <div>Tarifs appliqués :</div>}
          {d.tarifsTxt?.map((t: any, i: number) => <div key={i} style={{ paddingLeft: 18 }}><span style={{ background: t.hl ? 'var(--peche)' : '' }}>➢ {t.t}</span></div>)}{d.mentions.map((x: string, i: number) => <div key={i}>{x}</div>)}</div></div>
        <table className="tbl" style={{ marginTop: 12 }}><thead><tr><th>Détail (dates)</th>{d.animauxNoms.map((n: string, i: number) => <th key={i} className="r">Tarifs pour {n}</th>)}</tr></thead><tbody>
          {d.lignes.map((l: any) => <tr key={l.date} className={l.type !== 'semaine' ? 'pe' : ''}><td><b>{l.label}</b>{l.heure ? ` (${l.heure.replace(':', 'h')})` : ''}</td>{l.montants.map((x: any, i: number) => <td key={i} className="r">{x == null ? '/' : eur(x)}</td>)}</tr>)}
          {(d.libres || []).map((x: any, i: number) => <tr key={'l' + i}><td>{x.label}</td><td className="r">{eur(+x.montant)}</td></tr>)}
          {d.remise ? <tr><td>Remise</td><td className="r">- {eur(+d.remise)}</td></tr> : null}
          <tr><td></td>{d.sousTotaux.map((x: number, i: number) => <td key={i} className="r"><b>{eur(x)}</b></td>)}</tr><tr className="tot"><td className="r">Total</td><td className="r" colSpan={d.animaux.length || 1}>{eur(d.total)}</td></tr></tbody></table>
        {co.carnet && <p style={{ marginTop: 10, fontWeight: 700, color: 'var(--tilt)' }}>{co.carnet}</p>}
        {d.message && <p style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{d.message}</p>}</div>
      <div className="card"><h3>Paiements</h3>{d.acompteDeduit > 0 && <div className="row sb small"><span>Acompte</span><b>{eur(d.acompteDeduit)}</b></div>}
        {pays.map(p => <button key={p.id} className="row sb small" style={{ width: '100%', padding: '4px 0' }} onClick={() => go('paiement/' + p.id)}><span>{fr(p.date)} · {p.mode}</span><b>{eur(+p.montant)}</b></button>)}
        <div className="row sb" style={{ borderTop: '1px solid var(--bord)', marginTop: 6, paddingTop: 6 }}><b>Reste à payer</b><b>{eur(round2(d.total - paye(d)))}</b></div></div>
      <button className="lnk small" onClick={async () => { if (await confirm({ title: 'Supprimer ce décompte ?', text: 'Les paiements rattachés restent dans la comptabilité.', danger: true, ok: 'Supprimer' })) { await del('decomptes', id); go('decomptes'); } }}>Supprimer le décompte</button>
    </div></>;
}
export function Modele() {
  const [s, setS] = useState<any>(settings()); const { toast } = useUI(); const up = (p: any) => setS((x: any) => ({ ...x, ...p }));
  return <><Top backTo="decomptes" title="Modèle de décompte" />
    <div className="pad page stack" style={{ maxWidth: 720 }}>
      <div className="card row" style={{ alignItems: 'flex-start' }}><img src="./logo-carre.jpg" alt="Logo carré vert" width={80} height={80} /><div><div className="yt" style={{ color: 'var(--tilt)', fontSize: 22 }}>La Gardienne de vos Compagnons</div><div className="small"><i><b>{s.nom || 'Ton nom'}</b><br />{s.adresse || 'Ton adresse'} {s.ville}</i></div></div></div>
      <T label="Nom affiché" value={s.nom} onChange={(v: string) => up({ nom: v })} /><T label="Adresse (rue et numéro)" value={s.adresse} onChange={(v: string) => up({ adresse: v })} /><T label="Code postal et ville" value={s.ville} onChange={(v: string) => up({ ville: v })} />
      <T label="IBAN (Par virement :)" value={s.iban} onChange={(v: string) => up({ iban: v.toUpperCase() })} placeholder="BE.." />
      <div className="field"><span>Mentions par défaut</span>{s.mentions.map((m: string, i: number) => <div key={i} className="row" style={{ marginBottom: 6 }}><input className="grow" style={{ minHeight: 44, border: '1.5px solid var(--bord)', borderRadius: 12, padding: '0 10px' }} value={m} onChange={e => up({ mentions: s.mentions.map((x: string, k: number) => k === i ? e.target.value : x) })} /><button className="ib" aria-label="Retirer" onClick={() => up({ mentions: s.mentions.filter((_: any, k: number) => k !== i) })}><Ic n="x" /></button></div>)}
        <button className="btn sm ghost" onClick={() => up({ mentions: [...s.mentions, ''] })}><Ic n="plus" s={16} />Ajouter</button></div>
      <T label="Phrase sur le carnet de vaccination (sous le tableau)" type="textarea" value={s.carnet} onChange={(v: string) => up({ carnet: v })} hint="Reprise sur chaque nouveau décompte, modifiable ou supprimable décompte par décompte." />
      <T label="Mention RGPD (bas du décompte)" type="textarea" value={s.rgpd} onChange={(v: string) => up({ rgpd: v })} />
      <button className="btn" onClick={async () => { await saveSettings(s); toast('Modèle enregistré'); back(); }}><Ic n="check" s={20} />Enregistrer</button>
    </div></>;
}
const PARTS: [string, string][] = [['1', 'Journée complète'], ['0.6667', '2/3'], ['0.5', '1/2'], ['0.3333', '1/3'], ['0', 'Rien (/)']];
const CASES: [keyof Prix, string][] = [['semaine', 'Semaine (€)'], ['weekend', 'Sam. / dim. (€)'], ['ferie', 'Férié (€)']];
/** « 🐶 semaine 12 € · sam./dim. 18 € » : prix propres d'un animal, en une ligne par prestation. */
export const resumePrix = (a: any): string[] => types().filter(t => aPrixPropre({ tarifs: { x: a?.tarifs?.[t.id] } })).map(t => { const p = a.tarifs[t.id];
  return `${t.icon} ${[p.semaine != null && `semaine ${eur(p.semaine)}`, p.weekend != null && `sam./dim. ${eur(p.weekend)}`, p.ferie != null && `férié ${eur(p.ferie)}`].filter(Boolean).join(' · ')}`; });
export function PrixAnimalSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { toast } = useUI(); const a = animal(id); const [p, setP] = useState<any>(() => JSON.parse(JSON.stringify(a?.tarifs || {}))); if (!a) return null;
  const save = async (x: any) => { try { await saveTarifsAnimal(id, x); toast(aPrixPropre(animal(id)) ? `Prix de ${a.nom} enregistré` : `${a.nom} suit le tarif général`); onClose(); } catch (e: any) { toast('Prix non enregistré : ' + (e?.message || e)); } };
  return <Sheet title={`Prix pour ${a.nom}`} onClose={onClose}>
    <p className="small muted" style={{ marginTop: 0 }}>Remplis seulement ce qui change. Une case vide garde le tarif général (écrit en gris).</p>
    {typesTarifAnimal(id).map(t => { const g = tarifOf(t.id); return <div key={t.id} className="card" style={{ marginBottom: 10 }}><h3>{t.icon} {t.label}</h3>
      <div className="g3">{CASES.map(([k, l]) => <T key={k} label={l} type="number" step="0.5" min="0" value={p[t.id]?.[k]} placeholder={g[k] == null ? '' : String(g[k])} onChange={(v: any) => setP((x: any) => ({ ...x, [t.id]: { ...x[t.id], [k]: v } }))} />)}</div></div>; })}
    <p className="tiny muted">Ce prix passe avant le tarif général pour {a.nom}, dès le prochain décompte. Les décomptes déjà faits ne changent pas.</p>
    <div className="row end">{aPrixPropre(a) && <button className="btn ghost" onClick={() => save({})}>Revenir au tarif général</button>}<button className="btn" onClick={() => save(p)}><Ic n="check" s={20} />Enregistrer</button></div>
  </Sheet>;
}
function PrixParAnimal() {
  const [q, setQ] = useState(''); const [ed, setEd] = useState<string | null>(null);
  const list = q.trim() ? animaux().filter(a => (a.nom + ' ' + nomMaitre(maitreDe(a))).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 20) : animaux().filter(aPrixPropre);
  return <div className="card"><h3>🐾 Prix par animal</h3>
    <p className="small muted" style={{ marginTop: 0 }}>Donne à un animal son propre prix : il remplace le tarif général pour lui seul.</p>
    <div className="field"><input type="search" placeholder="Chercher un animal ou son maître…" aria-label="Chercher un animal" value={q} onChange={e => setQ(e.target.value)} /></div>
    {list.map(a => <button key={a.id} className="item" style={{ padding: '6px 0' }} onClick={() => setEd(a.id)}><Ava a={a} s={36} /><div className="b"><b>{a.nom}</b><small>{nomMaitre(maitreDe(a))}</small>{aPrixPropre(a) ? resumePrix(a).map((x, i) => <small key={i}>{x}</small>) : <small>Tarif général</small>}</div><span className="btn sm til">{aPrixPropre(a) ? 'Modifier' : 'Fixer'}</span></button>)}
    {!list.length && <div className="tiny muted">{q.trim() ? 'Aucun animal ne correspond.' : 'Aucun prix particulier : tous les animaux suivent le tarif général.'}</div>}
    {ed && <PrixAnimalSheet id={ed} onClose={() => setEd(null)} />}</div>;
}
export function Tarifs() {
  const { toast } = useUI(); const [tr, setTr] = useState<any>(JSON.parse(JSON.stringify(settings().tranches))); const [tf, setTf] = useState<any[]>(() => types().map(t => ({ ...tarifOf(t.id), typeId: t.id, id: all('tarifs').find(x => x.typeId === t.id)?.id })));
  const save = async () => { for (const t of tf) await put('tarifs', { ...t, effet: today() }); await saveSettings({ tranches: tr }); toast('Tarifs enregistrés (valables pour les nouvelles réservations)'); };
  const trEdit = (k: 'arrivee' | 'depart', label: string) => <div className="card"><h3>{label}</h3>{tr[k].map((x: Tranche, i: number) => <div key={i} className="g2">
    <T label={i === 0 ? 'À partir de (début de journée)' : 'À partir de'} type="time" value={x.from} disabled={i === 0} onChange={(v: string) => setTr({ ...tr, [k]: tr[k].map((y: Tranche, j: number) => j === i ? { ...y, from: v } : y) })} />
    <Sel label="Part du tarif du jour" value={String(PARTS.find(p => Math.abs(+p[0] - x.part) < .001)?.[0] ?? x.part)} onChange={v => setTr({ ...tr, [k]: tr[k].map((y: Tranche, j: number) => j === i ? { ...y, part: +v > .66 && +v < .67 ? 2 / 3 : +v > .33 && +v < .34 ? 1 / 3 : +v } : y) })} opts={PARTS} /></div>)}
    <div className="tiny muted">Une heure pile tombe dans la tranche qui commence à cette heure.</div></div>;
  return <><Top backTo="decomptes" title="Tarifs" />
    <div className="pad page stack" style={{ maxWidth: 760 }}>
      <div className="warn info">Un changement de prix vaut pour les nouvelles réservations ; les réservations déjà enregistrées gardent leurs prix. Seul le prix mis dans la fiche d’un animal passe avant : il est utilisé dès le prochain décompte.</div>
      {tf.map((t, i) => { const ty = typeOf(t.typeId); return <div key={t.typeId} className="card"><h3>{ty.icon} {ty.label}</h3>
        <div className="g3">{(['semaine', 'weekend', 'ferie'] as const).map(k => <T key={k} label={k === 'semaine' ? 'Semaine (€)' : k === 'weekend' ? 'Sam. / dim. (€)' : 'Férié (€)'} type="number" step="0.5" value={t[k]} onChange={(v: any) => setTf(tf.map((x, j) => j === i ? { ...x, [k]: v } : x))} />)}</div>
        <Sel label="Unité" value={t.unite} onChange={v => setTf(tf.map((x, j) => j === i ? { ...x, unite: v } : x))} opts={[['jour', 'Par jour'], ['passage', 'Par passage']]} />
        <Sel label="Deuxième unité" value={t.unite2 || 'animal'} onChange={v => setTf(tf.map((x, j) => j === i ? { ...x, unite2: v } : x))} opts={[['animal', 'Par animal'], ['rien', 'Rien']]} hint={t.unite2 === 'rien' ? 'Un seul prix par réservation, même avec plusieurs animaux.' : 'Le prix est compté pour chaque animal.'} />
        {t.semaine == null && <div className="tiny" style={{ color: 'var(--attt)' }}>Tarif à compléter.</div>}</div>; })}
      <PrixParAnimal />
      {trEdit('arrivee', 'Jour d’arrivée : part selon l’heure')}{trEdit('depart', 'Jour de départ : part selon l’heure')}
      <div className="card"><h3>Prix extraits de tes décomptes</h3><p className="small muted" style={{ marginTop: 0 }}>Pas encore disponible dans cette version : la lecture automatique d’une photo ou d’un PDF demande un module de reconnaissance de texte. En attendant, recopie les prix ci-dessus.</p></div>
      <button className="btn" onClick={save}><Ic n="check" s={20} />Enregistrer les tarifs</button>
    </div></>;
}
export { partLabel, range };
