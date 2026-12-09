import { useState } from 'react';
import { Top, Ic, go, back, T, Sel, useUI, Empty, Badge, Fab, Seg, Img, Toggle } from '../ui/kit';
import { MODES_PAIEMENT, CATS_DEPENSE, impayes, maitre, nomMaitre, maitreDe, animal, typeOf, statutDecompte, paye, reservations, maitres } from '../lib/store';
import { all, get, put, del, putBlob } from '../lib/db';
import { today, fr, MOIS, addDays, parse, iso } from '../lib/dates';
import { eur, round2 } from '../lib/pricing';
import { compress, pick, share, download } from '../lib/files';
const sum = (l: any[], k = 'montant') => round2(l.reduce((s, x) => s + (+x[k] || 0), 0));
const inM = (m: string) => (x: any) => (x.date || '').startsWith(m);
async function exporter(periode: string, fmt: 'xlsx' | 'csv') {
  const p = all('paiements').filter(inM(periode)).map(x => ({ Date: fr(x.date), Montant: +x.montant, Mode: x.mode, Décompte: get('decomptes', x.decompteId)?.numero || (x.reservationId ? 'Acompte' : ''), Client: get('decomptes', x.decompteId)?.maitreNom || nomMaitre(maitre(get('resas', x.reservationId)?.maitreId)) || '' }));
  const d = all('depenses').filter(inM(periode)).map(x => ({ Date: fr(x.date), Montant: +x.montant, Catégorie: x.categorie, Libellé: x.libelle || '' }));
  const k = all('km').filter(inM(periode)).map(x => ({ Date: fr(x.date), Adresse: x.adresse, Km: +x.km * (x.ar ? 2 : 1), 'Aller-retour': x.ar ? 'oui' : 'non' }));
  const name = `Comptabilite-${periode}`;
  if (fmt === 'csv') { const rows = [['Type', 'Date', 'Montant', 'Détail'], ...p.map(x => ['Encaissement', x.Date, x.Montant, `${x.Mode} ${x.Décompte} ${x.Client}`]), ...d.map(x => ['Dépense', x.Date, -x.Montant, `${x.Catégorie} ${x.Libellé}`]), ...k.map(x => ['Km', x.Date, x.Km, x.Adresse])];
    const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n'); return new File([csv], name + '.csv', { type: 'text/csv' }); }
  const XLSX = await import('xlsx'); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(p.length ? p : [{ Date: '', Montant: 0 }]), 'Encaissements'); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.length ? d : [{ Date: '', Montant: 0 }]), 'Dépenses'); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(k.length ? k : [{ Date: '', Km: 0 }]), 'Kilomètres');
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], name + '.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export function ExportBtns({ periode }: { periode: string }) {
  const go2 = async (f: 'xlsx' | 'csv') => { const file = await exporter(periode, f); if (!(await share({ title: file.name, files: [file] }))) download(file, file.name); };
  return <div className="row"><button className="btn sm ghost" onClick={() => go2('xlsx')}><Ic n="download" s={16} />Excel</button><button className="btn sm ghost" onClick={() => go2('csv')}><Ic n="download" s={16} />CSV</button></div>;
}
const Nav = ({ m, set }: { m: string; set: (x: string) => void }) => { const st = (n: number) => { const d = parse(m + '-01'); d.setMonth(d.getMonth() + n); set(iso(d).slice(0, 7)); };
  return <div className="cal-h"><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Mois précédent" onClick={() => st(-1)}><Ic n="left" /></button><h2>{MOIS[+m.slice(5) - 1]} {m.slice(0, 4)}</h2><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Mois suivant" onClick={() => st(1)}><Ic n="right" /></button></div>; };
export function Compta({ q }: { q: URLSearchParams }) {
  const [m, setM] = useState(q.get('m') || today().slice(0, 7)); const p = all('paiements').filter(inM(m)).sort((a, b) => b.date.localeCompare(a.date)); const d = all('depenses').filter(inM(m)).sort((a, b) => b.date.localeCompare(a.date));
  const enc = sum(p), dep = sum(d); const att = impayes(); const parMode: Record<string, number> = {}; const parType: Record<string, number> = {};
  for (const x of p) { parMode[x.mode] = (parMode[x.mode] || 0) + +x.montant; const dc = get('decomptes', x.decompteId); const r = get('resas', dc?.reservationIds?.[0] || x.reservationId); const t = r ? typeOf(r.typeId).label : 'Autre'; parType[t] = (parType[t] || 0) + +x.montant; }
  return <><Top backTo="plus" title="Comptabilité" actions={<button className="ib" aria-label="Vue de l’année" onClick={() => go('compta/annee?y=' + m.slice(0, 4))}><Ic n="chart" /></button>} />
    <div className="page"><Nav m={m} set={setM} />
      <div className="pad stack" style={{ paddingTop: 0 }}>
        <div className="card"><div className="tiny muted">Encaissé ce mois</div><div className="kpi" style={{ fontSize: 40 }}>{eur(enc)}</div>
          <div className="row sb small"><span>Dépenses</span><b style={{ color: 'var(--err)' }}>- {eur(dep)}</b></div><div className="row sb"><b>Solde</b><b className="num">{eur(round2(enc - dep))}</b></div>
          <div className="row sb small muted"><span>En attente (impayés, acomptes)</span><button className="lnk" onClick={() => go('impayes')}>{eur(sum(att, 'reste'))}</button></div></div>
        <div className="row"><button className="btn grow" onClick={() => go('paiement/new')}><Ic n="euro" s={18} />Paiement</button><button className="btn ghost grow" onClick={() => go('depense/new')}><Ic n="plus" s={18} />Dépense</button></div>
        <div className="row"><button className="btn sm ghost" onClick={() => go('impayes')}>Impayés</button><button className="btn sm ghost" onClick={() => go('km')}><Ic n="car" s={16} />Kilométrage</button><button className="btn sm ghost" onClick={() => go('stats')}><Ic n="chart" s={16} />Statistiques</button><ExportBtns periode={m} /></div>
        {Object.keys(parMode).length > 0 && <div className="g2" style={{ gap: 12 }}><div className="card"><h3>Par mode</h3>{Object.entries(parMode).map(([k, v]) => <div key={k} className="row sb small"><span>{k}</span><b>{eur(v)}</b></div>)}</div>
          <div className="card"><h3>Par prestation</h3>{Object.entries(parType).map(([k, v]) => <div key={k} className="row sb small"><span>{k}</span><b>{eur(v)}</b></div>)}</div></div>}
        <div className="sec">Paiements reçus</div>{p.length ? <div className="list">{p.map(x => { const dc = get('decomptes', x.decompteId); return <button key={x.id} className="item" onClick={() => go('paiement/' + x.id)}><div className="b"><b>{dc ? `${dc.numero} · ${dc.maitreNom}` : x.reservationId ? 'Acompte' : x.note || 'Paiement'}</b><small>{fr(x.date)} · {x.mode}</small></div><b className="num" style={{ color: 'var(--ok)' }}>+ {eur(+x.montant)}</b></button>; })}</div> : <p className="muted small">Aucun paiement ce mois.</p>}
        <div className="sec">Dépenses</div>{d.length ? <div className="list">{d.map(x => <button key={x.id} className="item" onClick={() => go('depense/' + x.id)}><div className="b"><b>{x.categorie}{x.libelle ? ' · ' + x.libelle : ''}</b><small>{fr(x.date)}{x.photo ? ' · 📎 justificatif' : ''}</small></div><b className="num" style={{ color: 'var(--err)' }}>- {eur(+x.montant)}</b></button>)}</div> : <p className="muted small">Aucune dépense ce mois.</p>}
      </div></div></>;
}
export function ComptaAnnee({ q }: { q: URLSearchParams }) {
  const [y, setY] = useState(+(q.get('y') || today().slice(0, 4))); const ms = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
  const v = ms.map(m => sum(all('paiements').filter(inM(m)))); const dp = ms.map(m => sum(all('depenses').filter(inM(m)))); const max = Math.max(1, ...v);
  return <><Top backTo title="Comptabilité de l’année" />
    <div className="page"><div className="cal-h"><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Année précédente" onClick={() => setY(y - 1)}><Ic n="left" /></button><h2>{y}</h2><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Année suivante" onClick={() => setY(y + 1)}><Ic n="right" /></button></div>
      <div className="pad stack" style={{ paddingTop: 0 }}>
        <div className="card"><div className="tiny muted">Total encaissé {y}</div><div className="kpi">{eur(sum(v.map(x => ({ montant: x }))))}</div><div className="small muted">Dépenses : {eur(sum(dp.map(x => ({ montant: x }))))}</div>
          <div className="bars" role="img" aria-label={'Encaissé par mois ' + y}>{v.map((x, i) => <button key={i} onClick={() => go('compta?m=' + ms[i])} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', flex: 1, gap: 3, fontSize: 10.5, color: 'var(--txt2)' }}>{x > 0 && <span className="num">{Math.round(x)}</span>}<i style={{ height: `${x / max * 100}%`, display: 'block', width: '100%', background: 'var(--vert)', borderRadius: '6px 6px 2px 2px', minHeight: 2 }} />{MOIS[i].slice(0, 3)}</button>)}</div></div>
        <table className="tbl card"><thead><tr><th>Mois</th><th className="r">Encaissé</th><th className="r">Dépenses</th><th className="r">Solde</th></tr></thead><tbody>{ms.map((m, i) => <tr key={m}><td>{MOIS[i]}</td><td className="r">{eur(v[i])}</td><td className="r">{eur(dp[i])}</td><td className="r">{eur(round2(v[i] - dp[i]))}</td></tr>)}</tbody></table>
        <ExportBtns periode={String(y)} />
      </div></div></>;
}
export function PaiementForm({ id, q }: { id?: string; q: URLSearchParams }) {
  const ex = id ? get('paiements', id) : null; const { toast, confirm } = useUI(); const did = q.get('d'); const rid = q.get('r'); const dc = did ? get('decomptes', did) : null; const r = rid ? get('resas', rid) : null;
  const [p, setP] = useState<any>(ex || { date: today(), montant: dc ? round2(dc.total - paye(dc)) : r?.acompte?.montant || null, mode: 'Virement', decompteId: did || '', reservationId: rid || '', note: '' });
  const up = (x: any) => setP((y: any) => ({ ...y, ...x }));
  const decs = all('decomptes').filter(d => statutDecompte(d) !== 'paye' || d.id === p.decompteId).sort((a, b) => b.numero.localeCompare(a.numero));
  const save = async () => { if (!p.montant) return toast('Indique le montant.'); await put('paiements', p); if (p.reservationId && q.get('acompte')) { const rr = get('resas', p.reservationId); await put('resas', { ...rr, acompte: { ...rr.acompte, recu: true } }); }
    const d = get('decomptes', p.decompteId); toast(d ? `Décompte ${d.numero} : ${{ a_payer: 'à payer', partiel: 'partiellement payé', paye: 'payé' }[statutDecompte(d)]}` : 'Paiement enregistré'); back(); };
  return <><Top backTo title={ex ? 'Paiement' : q.get('acompte') ? 'Acompte reçu' : 'Enregistrer un paiement'} />
    <div className="pad page" style={{ maxWidth: 640 }}>
      <div className="g2"><T label="Date" type="date" value={p.date} onChange={(v: string) => up({ date: v })} /><T label="Montant (€)" type="number" step="0.01" value={p.montant} onChange={(v: any) => up({ montant: v })} inputMode="decimal" /></div>
      <div className="field"><span>Mode</span><div>{MODES_PAIEMENT.map(m => <button key={m} type="button" className={'tagc' + (p.mode === m ? ' on' : '')} onClick={() => up({ mode: m })}>{m}</button>)}</div></div>
      {!p.reservationId && <Sel label="Décompte rattaché" value={p.decompteId} onChange={v => up({ decompteId: v })} opts={[['', '— aucun —'], ...decs.map(d => [d.id, `${d.numero} · ${d.maitreNom} · reste ${eur(round2(d.total - paye(d)))}`] as [string, string])]} />}
      {p.reservationId && <div className="warn info" style={{ marginBottom: 12 }}>Acompte de la réservation de {get('resas', p.reservationId)?.animaux.map((a: string) => animal(a)?.nom).join(', ')}</div>}
      <T label="Note" value={p.note} onChange={(v: string) => up({ note: v })} />
      <div className="row end">{ex && <button className="btn ghost" onClick={async () => { if (await confirm({ title: 'Supprimer ce paiement ?', danger: true, ok: 'Supprimer' })) { await del('paiements', ex.id); back(); } }}>Supprimer</button>}<button className="btn" onClick={save}><Ic n="check" s={20} />Enregistrer</button></div>
    </div></>;
}
export function DepenseForm({ id }: { id?: string }) {
  const ex = id ? get('depenses', id) : null; const { toast, confirm } = useUI();
  const [p, setP] = useState<any>(ex || { date: today(), montant: null, categorie: 'Nourriture', libelle: '', photo: null }); const up = (x: any) => setP((y: any) => ({ ...y, ...x }));
  return <><Top backTo title={ex ? 'Dépense' : 'Enregistrer une dépense'} />
    <div className="pad page" style={{ maxWidth: 640 }}>
      <div className="g2"><T label="Date" type="date" value={p.date} onChange={(v: string) => up({ date: v })} /><T label="Montant (€)" type="number" step="0.01" value={p.montant} onChange={(v: any) => up({ montant: v })} inputMode="decimal" /></div>
      <div className="field"><span>Catégorie</span><div>{CATS_DEPENSE.map(m => <button key={m} type="button" className={'tagc' + (p.categorie === m ? ' on' : '')} onClick={() => up({ categorie: m })}>{m}</button>)}</div></div>
      <T label="Libellé" value={p.libelle} onChange={(v: string) => up({ libelle: v })} />
      <div className="field"><span>Justificatif</span>{p.photo && <Img id={p.photo} className="big-photo" />}<button className="btn sm ghost" onClick={async () => { const [f] = await pick('image/*', false, true); if (f) up({ photo: await putBlob(await compress(f)) }); }}><Ic n="cam" s={18} />Photographier le ticket</button></div>
      <div className="row end">{ex && <button className="btn ghost" onClick={async () => { if (await confirm({ title: 'Supprimer cette dépense ?', danger: true, ok: 'Supprimer' })) { await del('depenses', ex.id); back(); } }}>Supprimer</button>}<button className="btn" onClick={async () => { if (!p.montant) return toast('Indique le montant.'); await put('depenses', p); toast('Dépense enregistrée'); back(); }}><Ic n="check" s={20} />Enregistrer</button></div>
    </div></>;
}
export function Impayes() {
  const l = impayes();
  const relance = (x: any) => { const m = x.kind === 'decompte' ? maitre(x.d.maitreId) : maitre(x.r.maitreId) || maitreDe(animal(x.r.animaux[0]));
    const t = x.kind === 'decompte' ? `Bonjour ${m?.prenom || ''}, je me permets de vous rappeler le décompte ${x.d.numero} pour ${(x.d.animauxNoms || []).join(' et ')}, dont il reste ${eur(x.reste)} à régler. Merci beaucoup et belle journée !`
      : `Bonjour ${m?.prenom || ''}, petit rappel pour l’acompte de ${eur(x.reste)} pour la garde de ${x.r.animaux.map((a: string) => animal(a)?.nom).join(' et ')} du ${fr(x.r.debut)}. Merci beaucoup !`;
    share({ text: t }); };
  return <><Top backTo title="Impayés" sub={`${l.length} en attente · ${eur(sum(l, 'reste'))}`} />
    <div className="pad stack page" style={{ maxWidth: 760 }}>{l.length ? <div className="list">{l.map((x, i) => <div key={i} className="item" style={{ flexWrap: 'wrap' }}><div className="b">
      <b>{x.kind === 'decompte' ? `${x.d.numero} · ${x.d.maitreNom}` : `Acompte · ${x.r.animaux.map((a: string) => animal(a)?.nom).join(', ')}`}</b>
      <small>{eur(x.reste)} {x.retard ? <Badge k="err">{x.retard} jour{x.retard > 1 ? 's' : ''} de retard</Badge> : <Badge k="att">pas encore échu</Badge>}</small></div>
      <div className="row"><button className="btn sm ghost" onClick={() => relance(x)}><Ic n="msg" s={16} />Relance polie</button><button className="btn sm til" onClick={() => go(x.kind === 'decompte' ? 'paiement/new?d=' + x.d.id : `paiement/new?r=${x.r.id}&acompte=1`)}>Reçu</button></div></div>)}</div> : <Empty icon="check">Tout est payé. 🎉</Empty>}</div></>;
}
export function Km() {
  const { toast } = useUI(); const [f, setF] = useState<any>({ date: today(), adresse: '', km: null, ar: true }); const y = today().slice(0, 4); const m = today().slice(0, 7);
  const l = all('km').sort((a, b) => b.date.localeCompare(a.date)); const tot = (p: string) => round2(l.filter(inM(p)).reduce((s, x) => s + +x.km * (x.ar ? 2 : 1), 0));
  const connues = [...new Map(l.map(x => [x.adresse, x.km])).entries()].filter(([a]) => a); const adrs = maitres().filter(x => x.adresse);
  return <><Top backTo title="Kilométrage" />
    <div className="pad stack page" style={{ maxWidth: 760 }}>
      <div className="g2" style={{ gap: 12 }}><div className="card"><div className="tiny muted">Ce mois</div><div className="kpi">{tot(m)} km</div></div><div className="card"><div className="tiny muted">Cette année</div><div className="kpi">{tot(y)} km</div></div></div>
      <div className="card"><h3><Ic n="car" s={20} />Nouveau déplacement</h3>
        <div className="g2"><T label="Date" type="date" value={f.date} onChange={(v: string) => setF({ ...f, date: v })} /><T label="Km (aller)" type="number" step="0.1" value={f.km} onChange={(v: any) => setF({ ...f, km: v })} /></div>
        <T label="Adresse" value={f.adresse} onChange={(v: string) => setF({ ...f, adresse: v, km: f.km ?? connues.find(c => c[0] === v)?.[1] ?? null })} list="adrs" /><datalist id="adrs">{[...new Set([...connues.map(c => c[0]), ...adrs.map(x => x.adresse)])].map(a => <option key={a} value={a} />)}</datalist>
        <Toggle label="Aller-retour" sub={f.km ? `Total : ${(+f.km * (f.ar ? 2 : 1)).toFixed(1)} km` : undefined} value={f.ar} onChange={v => setF({ ...f, ar: v })} />
        <button className="btn" style={{ marginTop: 10 }} onClick={async () => { if (!f.km) return toast('Indique les kilomètres.'); await put('km', f); setF({ date: today(), adresse: '', km: null, ar: true }); toast('Déplacement enregistré'); }}><Ic n="check" s={18} />Ajouter</button></div>
      {l.length > 0 && <div className="list">{l.slice(0, 60).map(x => <div key={x.id} className="item"><div className="b"><b>{x.adresse || 'Déplacement'}</b><small>{fr(x.date)} · {x.ar ? 'aller-retour' : 'aller'}</small></div><b className="num">{+x.km * (x.ar ? 2 : 1)} km</b><button className="ib" aria-label="Supprimer" onClick={() => del('km', x.id)}><Ic n="trash" s={18} /></button></div>)}</div>}
      <ExportBtns periode={y} />
    </div></>;
}
export function Stats() {
  const y = +today().slice(0, 4); const pays = all('paiements'); const v = (yy: number) => Array.from({ length: 12 }, (_, i) => sum(pays.filter(inM(`${yy}-${String(i + 1).padStart(2, '0')}`))));
  const a = v(y), b = v(y - 1); const max = Math.max(1, ...a, ...b);
  const fid: Record<string, number> = {}; for (const r of reservations().filter(r => r.statut !== 'annulee' && r.maitreId)) fid[r.maitreId] = (fid[r.maitreId] || 0) + 1;
  const top = Object.entries(fid).sort((x, z) => z[1] - x[1]).slice(0, 8);
  const occ = Array.from({ length: 12 }, (_, i) => reservations().filter(r => r.statut !== 'annulee' && r.debut.startsWith(`${y}-${String(i + 1).padStart(2, '0')}`)).length); const mo = Math.max(1, ...occ);
  return <><Top backTo title="Statistiques" />
    <div className="pad stack page" style={{ maxWidth: 860 }}>
      <div className="card"><h3>Chiffre d’affaires {y} comparé à {y - 1}</h3><div className="row tiny"><span><i className="sw" style={{ background: 'var(--vert)' }} /> {y} : {eur(sum(a.map(x => ({ montant: x }))))}</span><span><i className="sw" style={{ background: 'var(--til)' }} /> {y - 1} : {eur(sum(b.map(x => ({ montant: x }))))}</span></div>
        <div className="bars" role="img" aria-label="Comparaison mois par mois">{a.map((x, i) => <div key={i}><div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: '100%', width: '100%' }}><i className="prev" style={{ height: `${b[i] / max * 100}%` }} /><i style={{ height: `${x / max * 100}%` }} /></div>{MOIS[i].slice(0, 3)}</div>)}</div></div>
      <div className="card"><h3>Clients fidèles</h3>{top.length ? top.map(([id, n]) => <div key={id} className="row sb small" style={{ padding: '4px 0' }}><button className="lnk" onClick={() => go('maitre/' + id)}>{nomMaitre(maitre(id))}</button><b>{n} réservation{n > 1 ? 's' : ''}</b></div>) : <p className="muted small">Pas encore de données.</p>}</div>
      <div className="card"><h3>Mois chargés ({y})</h3><div className="bars" style={{ height: 110 }}>{occ.map((x, i) => <div key={i}>{x > 0 && <span>{x}</span>}<i style={{ height: `${x / mo * 100}%`, background: 'var(--til)' }} />{MOIS[i].slice(0, 3)}</div>)}</div></div>
    </div></>;
}
export { addDays, Seg, Fab };
