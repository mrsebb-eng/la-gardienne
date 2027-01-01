import { useState, useSyncExternalStore } from 'react';
import { Top, Ic, Ava, go, useUI, Badge } from '../ui/kit';
import { mouvements, presents, animal, maitre, maitreDe, nomMaitre, impayes, settings, attentesDisponibles, inactifs, typeOf, resasDuJour, saveSettings } from '../lib/store';
import { computeRappels, setEtat } from '../lib/notifs';
import { getEtat, subscribe } from '../lib/sync';
import { aCode } from '../lib/db';
import { aRenforcer } from '../lib/mdp';
import * as dossier from '../lib/dossier';
import { today, frLong, heure, diffDays, addDays } from '../lib/dates';
import { all } from '../lib/db';
import { eur } from '../lib/pricing';
import { mettreAJour } from '../lib/update';
import { useTheme, ThemeStrip, ThemeBanner } from '../ui/theme';
export function MajButton() {
  const [p, setP] = useState<number | null>(null), [t, setT] = useState(''); const { toast } = useUI(); const s = settings();
  const run = async () => {
    setP(0); try { const m = await mettreAJour((x, l) => { setP(x); setT(l); }); toast(m);
    } catch (e: any) { toast(e.message); } setP(null);
  };
  return <div className="card"><div className="row"><div className="grow"><b>Mettre à jour</b><div className="tiny muted">{s.derniereMAJ ? 'Dernière mise à jour : ' + new Date(s.derniereMAJ).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' }) : 'Jamais mis à jour'}</div></div>
    <button className="btn sm" onClick={run} disabled={p != null}><Ic n="refresh" s={18} />Mettre à jour</button></div>
    {p != null && <div style={{ marginTop: 10 }}><div className="progress"><i style={{ width: `${p * 100}%` }} /></div><div className="tiny muted">{t}</div></div>}</div>;
}
export function Accueil() {
  const d = today(); const s = settings(); const mv = mouvements(d); const pr = presents(d).map(animal).filter(Boolean);
  const rap = computeRappels(d, d).filter(r => r.etat !== 'fait'); const imp = impayes(); const att = attentesDisponibles(); const ina = inactifs();
  const mois = d.slice(0, 7); const enc = all('paiements').filter(p => p.date?.startsWith(mois)).reduce((a, p) => a + +p.montant, 0);
  const sauve = s.derniereSauvegarde ? diffDays(s.derniereSauvegarde.slice(0, 10), d) : null; const creneaux = resasDuJour(d).filter(r => typeOf(r.typeId).mode === 'creneau');
  const sync = useSyncExternalStore(subscribe, getEtat);
  const jSync = sync.statut !== 'off' && sync.derniere ? Math.floor((Date.now() - Date.parse(sync.derniere)) / 864e5) : null; const hors = sauve == null ? jSync : jSync == null ? sauve : Math.min(sauve, jSync); const dehors = hors == null || hors >= 7; // ni fichier exporté ni Google Drive depuis 7 jours
  const dueSave = sauve == null || sauve >= s.sauvegardeJours; const th = useTheme(); const dos = useSyncExternalStore(dossier.subscribe, dossier.getEtat);
  return <>
    <Top title={<span className="yt" style={{ fontSize: 24 }}>{th?.theme.msg || 'Bonjour !'}</span>} sub={frLong(d)} actions={<button className="ib" aria-label="Rappels" onClick={() => go('rappels')}><Ic n="bell" />{rap.length > 0 && <span className="cnt">{rap.length}</span>}</button>} />
    <ThemeStrip />
    <div className="pad stack page">
      <ThemeBanner />
      <div className="row"><button className="btn grow" onClick={() => go('resa/new?d=' + d)}><Ic n="plus" s={20} />Nouvelle réservation</button><button className="btn ghost" onClick={() => go('agenda')}><Ic n="cal" s={20} />Agenda</button></div>
      {dehors && <div className="warn err" role="alert" style={{ flexWrap: 'wrap' }}><div style={{ flex: '1 1 100%' }}><b>{hors == null ? 'Aucune copie en dehors de cet appareil.' : `Aucune copie en dehors de cet appareil depuis ${hors} jours.`}</b> S’il est perdu, cassé ou vidé, tes fiches le sont aussi.</div>
        <button className="btn sm" onClick={() => go('sync')}>{sync.statut === 'off' ? 'Activer Google Drive' : 'Reconnecter Google Drive'}</button><button className="btn sm ghost" onClick={() => go('sauvegarde')}>Faire un fichier</button></div>}
      {sync.statut !== 'off' && !dehors && (!sync.derniere || Date.now() - Date.parse(sync.derniere) > 3 * 864e5) && <button className="warn err" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('sync')}><Ic n="cloud" />Google Drive n’a pas été mis à jour depuis {sync.derniere ? `le ${new Date(sync.derniere).toLocaleDateString('fr-BE')}` : 'l’activation'}. Touche ici pour te reconnecter.</button>}
      {(dos.statut === 'permission' || dos.statut === 'erreur') && <button className="warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('sauvegarde')}><Ic n="alert" />Le dossier « {dossier.NOM} » n’est plus accessible. Touche ici pour le réactiver.</button>}
      {!dehors && sync.statut === 'off' && dueSave && <button className="warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('sauvegarde')}><Ic n="cloud" />Rappel : c’est le moment de faire ta sauvegarde.</button>}
      {aRenforcer && <button className="warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('parametres')}><Ic n="alert" />Ton mot de passe est facile à deviner. Change-le dans les paramètres.</button>}
      {!aCode && <button className="warn info" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('code')}><Ic n="alert" />Crée ton code de récupération. Sans lui, un mot de passe oublié bloque tes fiches pour toujours.</button>}
      <div className="card"><h3><Ic n="clock" s={20} />Arrivées et départs du jour</h3>
        {mv.length ? <div className="list">{mv.map((m, i) => { const a = animal(m.resa.animaux[0]); const mt = maitre(m.resa.maitreId) || maitreDe(a); return <button key={i} className="item" onClick={() => go('resa/' + m.resa.id)}>
          <b className="num" style={{ width: 54 }}>{heure(m.heure)}</b><Ava a={a} s={36} /><div className="b"><b>{m.sens === 'arrivee' ? 'Arrivée' : 'Départ'} · {m.resa.animaux.map((x: string) => animal(x)?.nom).join(', ')}</b><small>{nomMaitre(mt)}</small></div></button>; })}</div>
          : <p className="muted small">Aucun mouvement aujourd’hui.</p>}
        {creneaux.length > 0 && <div className="list" style={{ marginTop: 8 }}>{creneaux.map(r => <button key={r.id} className="item" onClick={() => go('resa/' + r.id)}><b className="num" style={{ width: 54 }}>{heure(r.hDebut)}</b><span style={{ fontSize: 22 }}>{typeOf(r.typeId).icon}</span><div className="b"><b>{typeOf(r.typeId).label}</b><small>{r.animaux.map((x: string) => animal(x)?.nom).join(', ')}</small></div></button>)}</div>}
      </div>
      <div className="card"><h3><Ic n="paw" s={20} />Présents aujourd’hui ({pr.length})</h3>
        {pr.length ? <div className="list">{pr.map(a => <div key={a.id} className="item"><Ava a={a} s={40} /><div className="b"><b>{a.nom}</b><small>{nomMaitre(maitreDe(a))}</small></div>
          <button className="btn sm danger" onClick={() => go('urgence/' + a.id)} aria-label={'Fiche d’urgence de ' + a.nom}><Ic n="sos" s={18} />Urgence</button></div>)}</div> : <p className="muted small">Aucun animal présent.</p>}
      </div>
      <div className="card"><h3><Ic n="bell" s={20} />Rappels du jour</h3>
        {rap.length ? <div className="list">{rap.map(r => <div key={r.key} className="item"><b className="num" style={{ width: 54 }}>{r.at.toTimeString().slice(0, 5).replace(':', ' h ')}</b><div className="b"><b style={{ fontWeight: 600 }}>{r.texte}</b>{r.etat === 'reporte' && <small>Reporté</small>}</div>
          <button className="ib" style={{ color: 'var(--ok)' }} aria-label="Marquer fait" onClick={() => setEtat(r.key, 'fait')}><Ic n="check" /></button><button className="ib" aria-label="Reporter d’une heure" onClick={() => setEtat(r.key, 'reporte', 60)}><Ic n="clock" /></button></div>)}</div> : <p className="muted small">Rien de prévu.</p>}
      </div>
      <div className="g2" style={{ gap: 12 }}>
        <button className="card" style={{ textAlign: 'left' }} onClick={() => go('compta')}><div className="tiny muted">Encaissé ce mois</div><div className="kpi">{eur(enc)}</div></button>
        <button className="card" style={{ textAlign: 'left' }} onClick={() => go('impayes')}><div className="tiny muted">Impayés et acomptes</div><div className="kpi" style={{ color: imp.length ? 'var(--err)' : 'var(--ok)' }}>{eur(imp.reduce((a, x) => a + x.reste, 0))}</div><div className="tiny muted">{imp.length} en attente</div></button>
      </div>
      {att.length > 0 && <button className="warn info" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('attente')}><Ic n="wait" />{att.length} demande{att.length > 1 ? 's' : ''} en liste d’attente peu{att.length > 1 ? 'vent' : 't'} maintenant être acceptée{att.length > 1 ? 's' : ''}.</button>}
      {ina.length > 0 && <button className="warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('maitres?inactifs=1')}><Ic n="users" />{ina.length} client{ina.length > 1 ? 's' : ''} inactif{ina.length > 1 ? 's' : ''} depuis {s.rgpdAns} ans (RGPD) : à archiver ou effacer.</button>}
      <MajButton />
      <div className="card row sb"><div><b>Sauvegarde</b><div className="tiny muted">{s.derniereSauvegarde ? 'Dernière : ' + new Date(s.derniereSauvegarde).toLocaleDateString('fr-BE') : 'Jamais'} · rappel tous les {s.sauvegardeJours} jours</div></div><Badge k={!dehors ? 'ok' : 'err'}>{!dehors ? 'À jour' : 'À faire'}</Badge></div>
    </div>
  </>;
}
