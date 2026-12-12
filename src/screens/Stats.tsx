import { useMemo, useState } from 'react';
import { Top, Ic, go, T, Seg, Dot, useUI } from '../ui/kit';
import { calculer, periodeN1, periodePour, decaler, libellePeriode, ecart, type Mode, type Periode, type Ligne } from '../lib/stats';
import { today, frCourt, JOURS_C, fr } from '../lib/dates';
import { eur } from '../lib/pricing';
import { share, download } from '../lib/files';

const pct = (x: number) => `${Math.round(x * 100)} %`;
const nb = (x: number, d = 1) => x.toLocaleString('fr-BE', { maximumFractionDigits: d });
const eur0 = (x: number) => Math.round(x).toLocaleString('fr-BE') + ' €';

function Delta({ a, b, inverse = false }: { a: number; b: number; inverse?: boolean }) {
  const e = ecart(a, b); if (e == null) return <span className="tiny muted">{a ? 'nouveau' : ''}</span>;
  const up = e >= 0; const bon = inverse ? !up : up;
  return <span className="tiny" style={{ color: Math.abs(e) < .005 ? 'var(--txt2)' : bon ? 'var(--ok)' : 'var(--err)', fontWeight: 800 }}>{Math.abs(e) < .005 ? '=' : up ? '▲' : '▼'} {Math.abs(Math.round(e * 100))} % <span className="muted" style={{ fontWeight: 600 }}>vs an dernier</span></span>;
}
const Kpi = ({ label, value, sub, children }: { label: string; value: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) =>
  <div className="card st-kpi"><div className="tiny muted">{label}</div><div className="kpi">{value}</div>{sub && <div className="tiny muted">{sub}</div>}{children}</div>;

// Barres verticales (avec, en option, la même période l'an dernier en clair à côté)
function VBars({ data, fmt, couleur = 'var(--vert)', titre }: { data: { label: string; v: number; v2?: number; on?: () => void }[]; fmt: (x: number) => string; couleur?: string; titre: string }) {
  const max = Math.max(1e-9, ...data.map(d => Math.max(d.v, d.v2 || 0))); const peu = data.length <= 8;
  return <div className="bars st-bars" role="img" aria-label={titre + ' : ' + data.map(d => `${d.label} ${fmt(d.v)}`).join(', ')}>
    {data.map((d, i) => <button key={i} type="button" onClick={d.on} disabled={!d.on} title={`${d.label} : ${fmt(d.v)}${d.v2 != null ? ` (an dernier : ${fmt(d.v2)})` : ''}`}>
      {peu && d.v > 0 && <span className="num st-val">{fmt(d.v)}</span>}
      <div className="st-col">{d.v2 != null && <i className="prev" style={{ height: `${d.v2 / max * 100}%` }} />}<i style={{ height: `${d.v / max * 100}%`, background: couleur }} /></div>
      <span>{d.label}</span></button>)}
  </div>;
}
// Barres horizontales pour les classements
function HBars({ items, fmt, extra, limit = 8, onClick, vide = 'Pas encore de données pour cette période.' }: { items: Ligne[]; fmt: (x: Ligne) => number; extra?: (x: Ligne) => React.ReactNode; limit?: number; onClick?: (x: Ligne) => void; vide?: string }) {
  const [tout, setTout] = useState(false); const l = items.filter(x => fmt(x) > 0); const max = Math.max(1e-9, ...l.map(fmt)); const tot = l.reduce((a, x) => a + fmt(x), 0);
  if (!l.length) return <p className="muted small">{vide}</p>;
  return <div className="st-h">{(tout ? l : l.slice(0, limit)).map((x, i) => <div key={i} className="st-hrow">
    <div className="row sb small"><span className="row" style={{ gap: 6, minWidth: 0 }}>{x.couleur && <Dot c={x.couleur} />}{x.icon && <span aria-hidden="true">{x.icon}</span>}
      {onClick && x.id ? <button className="lnk ell" onClick={() => onClick(x)}>{x.label}</button> : <span className="ell">{x.label}</span>}</span>
      <span className="row" style={{ gap: 8, flexShrink: 0 }}>{extra?.(x)}<span className="tiny muted">{pct(fmt(x) / (tot || 1))}</span></span></div>
    <div className="st-track"><i style={{ width: `${fmt(x) / max * 100}%`, background: x.couleur || 'var(--vert)' }} /></div></div>)}
    {l.length > limit && <button className="lnk small" onClick={() => setTout(!tout)}>{tout ? 'Voir moins' : `Voir les ${l.length}`}</button>}
  </div>;
}
const Carte = ({ titre, icon, children, aide }: { titre: string; icon?: string; children: React.ReactNode; aide?: string }) =>
  <section className="card"><h3>{icon && <Ic n={icon} s={20} />}{titre}</h3>{aide && <p className="tiny muted" style={{ marginTop: -4 }}>{aide}</p>}{children}</section>;

const MODES: [Mode, string][] = [['mois', 'Mois'], ['trimestre', 'Trimestre'], ['annee', 'Année'], ['12m', '12 derniers mois'], ['perso', 'Dates libres']];

export function Stats() {
  const { toast } = useUI();
  const [mode, setMode] = useState<Mode>('mois'); const [ancre, setAncre] = useState(today()); const [vue, setVue] = useState('argent');
  const [perso, setPerso] = useState<Periode>({ from: today().slice(0, 4) + '-01-01', to: today() });
  const p = periodePour(mode, ancre, perso.from <= perso.to ? perso : { from: perso.to, to: perso.from });
  const s = useMemo(() => calculer(p), [p.from, p.to]); const n1 = useMemo(() => calculer(periodeN1(p)), [p.from, p.to]);
  const titre = mode === '12m' ? `12 mois jusqu’à fin ${libellePeriode(periodePour('mois', ancre)).toLowerCase()}` : mode === 'trimestre' ? `${['1er', '2e', '3e', '4e'][Math.floor(+p.from.slice(5, 7) / 3)]} trimestre ${p.from.slice(0, 4)}` : libellePeriode(p);
  const exporter = async (fmt: 'pdf' | 'xlsx') => {
    try { toast('Préparation du rapport…'); const m = await import('../lib/statsExport'); const f = fmt === 'pdf' ? await m.rapportPDF(s, n1, titre) : await m.rapportXLSX(s, titre);
      if (!(await share({ title: f.name, files: [f] }))) download(f, f.name); } catch (e: any) { toast('Export impossible : ' + (e?.message || e)); }
  };
  return <><Top backTo="plus" title="Rapports et statistiques" />
    <div className="pad stack page" style={{ maxWidth: 1100 }}>
      <div className="card stack" style={{ gap: 10 }}>
        <div className="row wrap" role="group" aria-label="Type de période">{MODES.map(([k, l]) => <button key={k} type="button" className={'tagc' + (mode === k ? ' on' : '')} aria-pressed={mode === k} onClick={() => { setMode(k); setAncre(today()); }}>{l}</button>)}</div>
        {mode === 'perso' ? <div className="g2"><T label="Du" type="date" value={perso.from} onChange={(v: string) => setPerso({ ...perso, from: v })} /><T label="Au" type="date" value={perso.to} onChange={(v: string) => setPerso({ ...perso, to: v })} /></div>
          : <div className="cal-h" style={{ padding: 0 }}><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Période précédente" onClick={() => setAncre(decaler(mode, ancre, -1))}><Ic n="left" /></button><h2 style={{ textAlign: 'center' }}>{titre}</h2><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Période suivante" onClick={() => setAncre(decaler(mode, ancre, 1))}><Ic n="right" /></button></div>}
        <div className="row sb wrap"><span className="tiny muted">Comparé à la même période l’an dernier ({fr(periodeN1(p).from)} – {fr(periodeN1(p).to)})</span>
          <span className="row"><button className="btn sm ghost" onClick={() => exporter('pdf')}><Ic n="download" s={16} />PDF</button><button className="btn sm ghost" onClick={() => exporter('xlsx')}><Ic n="download" s={16} />Excel</button></span></div>
      </div>

      <div className="st-kpis">
        <Kpi label="Encaissé" value={eur0(s.encaisse)}><Delta a={s.encaisse} b={n1.encaisse} /></Kpi>
        <Kpi label="Dépenses" value={<span style={{ color: 'var(--err)' }}>{eur0(s.depenses)}</span>}><Delta a={s.depenses} b={n1.depenses} inverse /></Kpi>
        <Kpi label="Solde (encaissé − dépenses)" value={eur0(s.solde)}><Delta a={s.solde} b={n1.solde} /></Kpi>
        <Kpi label="Prestations réalisées" value={eur0(s.prestations)} sub="Valeur des gardes de la période"><Delta a={s.prestations} b={n1.prestations} /></Kpi>
        <Kpi label="Journées de garde" value={nb(s.journeesDomicile + s.journeesClient, 0)} sub={`${s.journeesDomicile} chez moi · ${s.journeesClient} chez le client`}><Delta a={s.journeesDomicile + s.journeesClient} b={n1.journeesDomicile + n1.journeesClient} /></Kpi>
        <Kpi label="Taux d’occupation" value={pct(s.tauxOccupation)} sub={`${s.joursOccupes} jours sur ${s.nbJours} avec au moins un animal`}><Delta a={s.tauxOccupation} b={n1.tauxOccupation} /></Kpi>
        <Kpi label="Réservations" value={s.nbResas} sub={`${s.annulees} annulée${s.annulees > 1 ? 's' : ''} · panier moyen ${eur0(s.panierMoyen)}`}><Delta a={s.nbResas} b={n1.nbResas} /></Kpi>
        <Kpi label="Impayés en cours" value={<button className="lnk" style={{ font: 'inherit', color: s.impayesTotal ? 'var(--err)' : 'inherit' }} onClick={() => go('impayes')}>{eur0(s.impayesTotal)}</button>} sub={`${s.impayesNb} en attente (aujourd’hui)`} />
      </div>

      <Seg label="Rubrique" value={vue} onChange={setVue} opts={[['argent', '💶 Argent'], ['activite', '📅 Activité'], ['clients', '🐾 Clients']]} />

      {vue === 'argent' && <div className="st-grid">
        <Carte titre="Encaissé par période" icon="chart" aide="Vert : cette période · clair : la même période l’an dernier. Touche une barre pour ouvrir le mois.">
          <VBars titre="Encaissé" fmt={eur0} data={s.series.map(x => ({ label: x.label, v: x.enc, v2: x.encN1, on: x.from.slice(0, 7) === x.to.slice(0, 7) ? () => go('compta?m=' + x.from.slice(0, 7)) : undefined }))} />
          <div className="row tiny" style={{ marginTop: 6 }}><span><i className="sw" style={{ background: 'var(--vert)' }} /> {eur(s.encaisse)}</span><span><i className="sw" style={{ background: 'var(--til)', opacity: .6 }} /> an dernier : {eur(n1.encaisse)}</span></div>
        </Carte>
        <Carte titre="Encaissé, dépenses et solde" icon="euro">
          <div className="st-scroll"><table className="tbl"><thead><tr><th>Période</th><th className="r">Encaissé</th><th className="r">Dépenses</th><th className="r">Solde</th></tr></thead>
            <tbody>{s.series.map(x => <tr key={x.from}><td>{x.label}</td><td className="r">{eur(x.enc)}</td><td className="r">{eur(x.dep)}</td><td className="r" style={{ color: x.enc - x.dep < 0 ? 'var(--err)' : undefined }}>{eur(x.enc - x.dep)}</td></tr>)}
              <tr className="tot"><td>Total</td><td className="r">{eur(s.encaisse)}</td><td className="r">{eur(s.depenses)}</td><td className="r">{eur(s.solde)}</td></tr></tbody></table></div>
        </Carte>
        <Carte titre="Revenus par type de prestation" icon="paw" aide="Valeur des gardes au prorata des jours compris dans la période.">
          <HBars items={s.parType} fmt={x => x.montant} extra={x => <b className="num">{eur0(x.montant)}</b>} />
        </Carte>
        <Carte titre="Dépenses par catégorie" icon="doc"><HBars items={s.depParCat.map(x => ({ ...x, couleur: 'var(--err)' }))} fmt={x => x.montant} extra={x => <b className="num">{eur0(x.montant)}</b>} vide="Aucune dépense sur cette période." /></Carte>
        <Carte titre="Modes de paiement" icon="euro"><HBars items={s.parMode.map(x => ({ ...x, couleur: 'var(--til)' }))} fmt={x => x.montant} extra={x => <b className="num">{eur0(x.montant)}</b>} vide="Aucun paiement sur cette période." /></Carte>
        <Carte titre="Impayés par ancienneté" icon="alert" aide="Situation d’aujourd’hui, quelle que soit la période.">
          {s.impayesNb ? <>{s.impayesAge.map(x => <div key={x.label} className="row sb small" style={{ padding: '5px 0', borderBottom: '1px solid var(--bord)' }}><span>{x.label} <span className="muted">({x.nb})</span></span><b className="num" style={{ color: x.montant && x.label !== 'Pas encore échu' ? 'var(--err)' : undefined }}>{eur(x.montant)}</b></div>)}
            <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => go('impayes')}>Voir et relancer</button></> : <p className="muted small">Tout est payé. 🎉</p>}
        </Carte>
        <Carte titre="Kilométrage" icon="car">
          <div className="row sb"><span className="small">{s.nbDeplacements} déplacement{s.nbDeplacements > 1 ? 's' : ''}</span><b className="kpi" style={{ fontSize: 24 }}>{nb(s.km)} km</b></div>
          <div className="tiny muted" style={{ marginBottom: 8 }}><Delta a={s.km} b={n1.km} inverse /></div>
          <HBars items={s.kmParAdresse} fmt={x => x.montant} extra={x => <b className="num">{nb(x.montant)} km</b>} vide="Aucun déplacement noté sur cette période." />
        </Carte>
      </div>}

      {vue === 'activite' && <div className="st-grid">
        <Carte titre="Journées de garde chez moi" icon="cal" aide="Nombre d’animaux présents additionné jour après jour.">
          <VBars titre="Journées de garde" fmt={x => nb(x, 0)} couleur="var(--til)" data={s.series.map(x => ({ label: x.label, v: x.journees }))} />
        </Carte>
        <Carte titre="Remplissage" icon="paw">
          <div className="g2" style={{ gap: 10 }}>
            <div><div className="tiny muted">Animaux chez moi en moyenne par jour</div><div className="kpi" style={{ fontSize: 26 }}>{nb(s.moyAnimauxParJour)}</div></div>
            <div><div className="tiny muted">Remplissage (capacité {s.seuil} / jour)</div><div className="kpi" style={{ fontSize: 26 }}>{pct(s.tauxRemplissage)}</div></div>
            <div><div className="tiny muted">Jours complets ({s.seuil} animaux ou plus)</div><div className="kpi" style={{ fontSize: 26 }}>{s.joursComplets}</div></div>
            <div><div className="tiny muted">Jours sans animal</div><div className="kpi" style={{ fontSize: 26 }}>{s.nbJours - s.joursOccupes}</div></div>
          </div>
          <div className="progress" style={{ marginTop: 10, height: 12 }} aria-label={'Remplissage ' + pct(s.tauxRemplissage)}><i style={{ width: `${Math.min(100, s.tauxRemplissage * 100)}%` }} /></div>
        </Carte>
        <Carte titre="Jours de la semaine les plus chargés" icon="chart" aide="Nombre moyen d’animaux chez moi selon le jour.">
          <VBars titre="Moyenne par jour de la semaine" fmt={x => nb(x)} data={s.parJourSemaine.map((v, i) => ({ label: JOURS_C[i], v }))} />
        </Carte>
        <Carte titre="Journées les plus chargées" icon="alert">
          {s.joursCharges.length ? <div className="list">{s.joursCharges.map(j => <button key={j.date} className="item" onClick={() => go(`agenda?d=${j.date}&v=jour`)}><div className="b"><b>{frCourt(j.date)} {j.date.slice(0, 4)}</b></div><b className="num" style={{ color: j.complet ? 'var(--err)' : undefined }}>{j.n} {j.n > 1 ? 'animaux' : 'animal'}{j.complet ? ' · complet' : ''}</b></button>)}</div> : <p className="muted small">Aucune garde chez moi sur cette période.</p>}
        </Carte>
        <Carte titre="Durée des séjours" icon="cal" aide={`Séjours qui commencent dans la période · durée moyenne ${nb(s.dureeMoy)} jour${s.dureeMoy >= 2 ? 's' : ''}`}>
          <VBars titre="Répartition des durées" fmt={x => nb(x, 0)} couleur="var(--tilt)" data={s.durees.map(d => ({ label: d.label, v: d.n }))} />
        </Carte>
        <Carte titre="Organisation" icon="cal">
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Délai moyen entre la demande et l’arrivée</span><b>{s.delaiMoy == null ? '—' : `${s.delaiMoy} jour${s.delaiMoy > 1 ? 's' : ''}`}</b></div>
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Durée moyenne d’un séjour</span><b>{nb(s.dureeMoy)} j <span className="muted">(an dernier : {nb(n1.dureeMoy)} j)</span></b></div>
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Taux d’annulation</span><b>{s.nbResas + s.annulees ? pct(s.annulees / (s.nbResas + s.annulees)) : '—'}</b></div>
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Gardes chez moi / chez le client</span><b>{s.journeesDomicile} / {s.journeesClient} journées</b></div>
        </Carte>
      </div>}

      {vue === 'clients' && <div className="st-grid">
        <Carte titre="Meilleurs clients" icon="users" aide="Classés selon la valeur des prestations de la période.">
          <HBars items={s.parMaitre} fmt={x => x.montant} onClick={x => go('maitre/' + x.id)} extra={x => <><span className="tiny muted">{x.journees ? `${x.journees} j` : `${x.nb} résa`}</span><b className="num">{eur0(x.montant)}</b></>} />
        </Carte>
        <Carte titre="Animaux les plus gardés" icon="paw" aide="Classés selon le nombre de journées de garde.">
          <HBars items={[...s.parAnimal].sort((a, b) => (b.journees || 0) - (a.journees || 0) || b.montant - a.montant)} fmt={x => x.journees || 0} onClick={x => go('animal/' + x.id)} extra={x => <><b className="num">{x.journees} j</b><span className="tiny muted">{eur0(x.montant)}</span></>} vide="Aucune garde de plusieurs jours sur cette période." />
        </Carte>
        <Carte titre="Clientèle" icon="users">
          <div className="g2" style={{ gap: 10 }}>
            <div><div className="tiny muted">Clients servis</div><div className="kpi" style={{ fontSize: 26 }}>{s.clients}</div><Delta a={s.clients} b={n1.clients} /></div>
            <div><div className="tiny muted">Nouveaux clients</div><div className="kpi" style={{ fontSize: 26 }}>{s.nouveauxClients.length}</div><Delta a={s.nouveauxClients.length} b={n1.nouveauxClients.length} /></div>
          </div>
          {s.nouveauxClients.length > 0 && <div style={{ marginTop: 8 }}>{s.nouveauxClients.map(c => <button key={c.id} className="tagc" onClick={() => go('maitre/' + c.id)}>{c.label}</button>)}</div>}
        </Carte>
        <Carte titre="Revenu moyen" icon="euro">
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Par réservation</span><b>{eur(s.panierMoyen)}</b></div>
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Par client</span><b>{s.clients ? eur(s.prestations / s.clients) : '—'}</b></div>
          <div className="row sb small" style={{ padding: '5px 0' }}><span>Par journée de garde</span><b>{s.journeesDomicile + s.journeesClient ? eur(s.parType.filter(t => t.journees).reduce((a, t) => a + t.montant, 0) / (s.journeesDomicile + s.journeesClient)) : '—'}</b></div>
        </Carte>
      </div>}
    </div></>;
}
