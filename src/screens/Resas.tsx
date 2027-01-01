import { useMemo, useState } from 'react';
import { Top, Ic, go, back, T, Sel, Toggle, Seg, Ava, Chip, useUI, Badge, Empty, Fab } from '../ui/kit';
import { animaux, animal, maitres, maitre, nomMaitre, maitreDe, animauxDe, types, typeOf, mouvements, presents, settings, saveResa, resaAJour, prixPartages, lignesResa, montantResa, STATUTS, recurrences, attentesDisponibles, impayes, autresContacts } from '../lib/store';
import { get, all, put, del, uid } from '../lib/db';
import { today, addDays, range, fr, frLong, heure, frCourt } from '../lib/dates';
import { eur, total, partLabel } from '../lib/pricing';
import { computeRappels } from '../lib/notifs';
import { share, waLink } from '../lib/files';
import { conflits } from '../lib/relations';

export function AnimalPicker({ value, onChange, maitreId, setMaitre }: { value: string[]; onChange: (v: string[]) => void; maitreId?: string; setMaitre?: (m: string) => void }) {
  const [q, setQ] = useState(''); const list = animaux().filter(a => !q || (a.nom + ' ' + nomMaitre(maitreDe(a))).toLowerCase().includes(q.toLowerCase()));
  const sorted = maitreId ? [...list].sort((a, b) => +(b.maitres || []).includes(maitreId) - +(a.maitres || []).includes(maitreId)) : list;
  return <div>
    {setMaitre && <Sel label="Maître (ses animaux sont proposés en premier)" value={maitreId || ''} onChange={m => { setMaitre(m); if (m && !value.length) onChange(animauxDe(m).filter(a => !a.archive).map(a => a.id)); }} opts={[['', '— choisir —'], ...maitres().map(m => [m.id, nomMaitre(m)] as [string, string])]} />}
    <div className="field"><span>Animaux</span><input placeholder="Rechercher un animal…" value={q} onChange={e => setQ(e.target.value)} /></div>
    <div style={{ marginTop: -4, marginBottom: 12 }}>{sorted.slice(0, 40).map(a => { const on = value.includes(a.id); return <button key={a.id} type="button" className={'tagc' + (on ? ' on' : '')} aria-pressed={on} onClick={() => { onChange(on ? value.filter(x => x !== a.id) : [...value, a.id]); if (!on && setMaitre && !maitreId && a.maitres?.[0]) setMaitre(a.maitres[0]); }}>
      <Ava a={a} s={26} />&nbsp;{a.nom}{on && <Ic n="check" s={16} />}</button>; })}
      <button type="button" className="tagc" onClick={() => go('animal/new' + (maitreId ? '?m=' + maitreId : ''))}><Ic n="plus" s={16} />&nbsp;Nouvel animal</button></div>
  </div>;
}
export function Controles({ r }: { r: any }) {
  const s = settings(); const t = typeOf(r.typeId); const out: JSX.Element[] = [];
  if (t.mode === 'jours' && t.mouvements && r.lieu === 'domicile') for (const [d, h, sens] of [[r.debut, r.hDebut, 'Arrivée'], [r.fin || r.debut, r.hFin, 'Départ']] as const) {
    if (!d) continue; const mv = mouvements(d, r.id); const n = mv.length + (r.debut === (r.fin || r.debut) ? 2 : 1);
    const same = mv.filter(m => m.heure === h);
    out.push(<div key={sens} className="card" style={{ padding: 10 }}><b className="small">{sens} le {frCourt(d)} à {heure(h)} : mouvements déjà prévus ce jour</b>
      {mv.length ? <ul className="small" style={{ margin: '4px 0', paddingLeft: 18 }}>{mv.map((m, i) => <li key={i}>{heure(m.heure)} · {m.sens === 'arrivee' ? 'arrivée' : 'départ'} de {m.resa.animaux.map((x: string) => animal(x)?.nom).join(', ')}</li>)}</ul> : <div className="tiny muted">Aucun.</div>}
      {same.length > 0 && <div className="warn" style={{ marginTop: 6 }}><Ic n="alert" s={18} />Un autre mouvement est prévu à la même heure ({heure(h)}).</div>}
      {n > s.maxMouvements && <div className="warn err" style={{ marginTop: 6 }}><Ic n="alert" s={18} />Ce sera le {n}e mouvement du jour (maximum conseillé : {s.maxMouvements}).</div>}
    </div>);
  }
  if (r.debut) { const over = range(r.debut, r.fin || r.debut).map(d => [d, presents(d, r.id).filter(a => !r.animaux.includes(a)).length + r.animaux.length] as const).filter(([, n]) => n >= s.seuilCapacite);
    if (over.length) out.push(<div key="cap" className="warn err"><Ic n="alert" s={18} /><div>Capacité : {over.length === 1 ? `le ${fr(over[0][0])}` : `${over.length} jours (du ${fr(over[0][0])} au ${fr(over.at(-1)![0])})`} atteignent {Math.max(...over.map(o => o[1]))} animaux présents (seuil : {s.seuilCapacite}). Tu peux quand même enregistrer.</div></div>); }
  for (const w of Ententes({ r })) out.push(w);
  const m = maitre(r.maitreId); if (m && !all('contrats').some(c => c.maitreId === m.id)) out.push(<div key="ct" className="warn info"><Ic n="sign" s={18} />{nomMaitre(m)} n’a pas encore signé le contrat.</div>);
  return <>{out}</>;
}
/** Alerte quand deux animaux qui ne s'entendent pas sont présents le même jour (dans cette réservation ou une autre). */
export function Ententes({ r }: { r: any }): JSX.Element[] {
  if (!r.debut || !(r.animaux || []).length) return [];
  const paires = new Map<string, { x: string; y: string; jours: string[] }>();
  for (const d of range(r.debut, r.fin || r.debut)) for (const [x, y] of conflits([...(r.animaux || []), ...presents(d, r.id)], r.animaux)) {
    const k = [x, y].sort().join('|'); const p = paires.get(k) || { x, y, jours: [] }; p.jours.push(d); paires.set(k, p); }
  return [...paires.values()].map(p => <div key={'ent' + p.x + p.y} className="warn err"><Ic n="alert" s={18} /><div>{animal(p.x)?.nom} et {animal(p.y)?.nom} ne s’entendent pas : présents ensemble {p.jours.length === 1 ? `le ${fr(p.jours[0])}` : `${p.jours.length} jours (du ${fr(p.jours[0])} au ${fr(p.jours.at(-1)!)})`}.</div></div>);
}
export function ResaForm({ id, q }: { id?: string; q: URLSearchParams }) {
  const ex = id ? get('resas', id) : null; const { toast } = useUI(); const d0 = q.get('d') || today();
  const w = q.get('w') ? get('attente', q.get('w')!) : null; const a0 = q.get('a');
  const [r, setR] = useState<any>(() => ex ? { ...ex } : {
    typeId: w?.typeId || (a0 && animal(a0)?.espece === 'chat' ? 'garde-chat' : 'garde-chien'), lieu: 'domicile', animaux: w?.animaux || (a0 ? [a0] : []), maitreId: w?.maitreId || (a0 ? maitreDe(animal(a0))?.id : q.get('m') || ''),
    debut: w?.debut || d0, hDebut: w?.hDebut || '10:00', fin: w?.fin || addDays(d0, 1), hFin: w?.hFin || '18:00', statut: 'confirmee', acompte: { montant: null, limite: '', recu: false }, remarque: w?.note || '', notifs: [], montantManuel: null,
  });
  const [rec, setRec] = useState({ on: false, jusqua: addDays(d0, 56) }); const up = (p: any) => setR((x: any) => ({ ...x, ...p }));
  const t = typeOf(r.typeId); const prev = useMemo(() => { const x = { ...r, prixFiges: ex?.prixFiges ? { ...ex.prixFiges } : null }; if (x.prixFiges) for (const a of x.animaux) if (!x.prixFiges[a]) delete x.prixFiges[a]; return resaAJour(x); }, [r]);
  const calc = r.animaux.length ? total(r.animaux.flatMap((a: string) => lignesResa({ ...prev, fin: t.mode === 'jours' ? r.fin : r.debut }, a))) : 0;
  const save = async () => {
    if (!r.animaux.length) return toast('Choisis au moins un animal.');
    if (t.mode === 'jours' && r.fin < r.debut) return toast('La date de départ est avant l’arrivée.');
    const base = { ...r, fin: t.mode === 'jours' ? r.fin : r.debut, maitreId: r.maitreId || maitreDe(animal(r.animaux[0]))?.id || null, lieu: r.typeId === 'deplacement' ? 'client' : r.lieu };
    if (!ex && rec.on && t.mode === 'creneau') { const gid = uid(); const ds = recurrences(r.debut, rec.jusqua); for (const d of ds) await saveResa({ ...base, id: undefined, debut: d, fin: d, recurrenceId: gid }); toast(`${ds.length} ${t.label.toLowerCase()}s créées`); go('agenda?v=mois&d=' + r.debut); }
    else { if (ex && ex.debut !== r.debut) { /* prix figés conservés */ } const s = await saveResa(base); if (w) await put('attente', { ...w, statut: 'convertie', resaId: s.id }); toast(ex ? 'Réservation mise à jour' : 'Réservation enregistrée'); go('resa/' + s.id); }
  };
  return <>
    <Top backTo title={ex ? 'Modifier la réservation' : 'Nouvelle réservation'} sub={w ? 'Depuis la liste d’attente' : undefined} />
    <div className="pad page" style={{ maxWidth: 720 }}>
      {ex && all('decomptes').some(d => (d.reservationIds || []).includes(ex.id)) && <div className="warn" style={{ marginBottom: 12 }}><Ic n="alert" s={18} /><div>Un décompte existe déjà pour cette réservation : il ne change pas tout seul. Pense à le refaire si tu modifies les dates ou le montant.</div></div>}
      <AnimalPicker value={r.animaux} onChange={v => up({ animaux: v })} maitreId={r.maitreId} setMaitre={m => up({ maitreId: m })} />
      <div className="field"><span>Prestation</span><div className="row" style={{ gap: 6 }}>{types().map(x => <button key={x.id} type="button" className={'tagc' + (r.typeId === x.id ? ' on' : '')} aria-pressed={r.typeId === x.id} onClick={() => up({ typeId: x.id })}>{x.icon}&nbsp;{x.label}</button>)}</div></div>
      {t.mode === 'jours' && <div className="field"><span>Lieu de garde (pour tous les animaux)</span><Seg label="Lieu" value={r.lieu} onChange={v => up({ lieu: v })} opts={[['domicile', 'Chez moi'], ['client', 'Chez le client']]} /></div>}
      {t.mode === 'jours' ? <><div className="g2"><T label="Arrivée le" type="date" value={r.debut} onChange={(v: string) => up({ debut: v, fin: r.fin < v ? v : r.fin })} /><T label="Heure d’arrivée" type="time" value={r.hDebut} onChange={(v: string) => up({ hDebut: v })} /></div>
        <div className="g2"><T label="Départ le" type="date" value={r.fin} min={r.debut} onChange={(v: string) => up({ fin: v })} /><T label="Heure de départ" type="time" value={r.hFin} onChange={(v: string) => up({ hFin: v })} /></div></> :
        <><div className="g3"><T label="Date" type="date" value={r.debut} onChange={(v: string) => up({ debut: v })} /><T label="De" type="time" value={r.hDebut} onChange={(v: string) => up({ hDebut: v })} /><T label="À" type="time" value={r.hFin} onChange={(v: string) => up({ hFin: v })} /></div>
          {!ex && <Toggle label="Répéter chaque semaine" sub={rec.on ? `Le même jour jusqu’au ${fr(rec.jusqua)}` : 'Par exemple tous les mardis à 10 h'} value={rec.on} onChange={on => setRec({ ...rec, on })} />}
          {rec.on && <T label="Jusqu’au" type="date" value={rec.jusqua} onChange={(v: string) => setRec({ ...rec, jusqua: v })} />}</>}
      <div className="stack" style={{ margin: '12px 0' }}><Controles r={{ ...r, id: ex?.id, fin: t.mode === 'jours' ? r.fin : r.debut }} /></div>
      <div className="card" style={{ marginBottom: 12 }}><h3><Ic n="euro" s={20} />Tarif calculé : {eur(calc)}</h3>
        {r.animaux.map((a: string) => { const l = lignesResa({ ...prev, fin: t.mode === 'jours' ? r.fin : r.debut }, a); return <div key={a} className="tiny muted">{animal(a)?.nom} : {l.length > 1 ? `arrivée ${partLabel(l[0].part)} · ${l.length - 2} jour(s) plein(s) · départ ${partLabel(l.at(-1)!.part)}` : 'un passage'} = <b>{eur(total(l))}</b>{prixPartages(prev, a, true).length > 0 && ' (prix commun, déjà compté)'}</div>; })}
        {!calc && r.animaux.length > 0 && <div className="tiny" style={{ color: 'var(--attt)' }}>Aucun tarif encore réglé pour cette prestation : <button className="lnk" onClick={() => go('tarifs')}>régler les tarifs</button>.</div>}
        <T label="Montant modifié (laisser vide pour garder le calcul)" type="number" step="0.01" value={r.montantManuel} onChange={(v: any) => up({ montantManuel: v })} />
      </div>
      <div className="g2"><T label="Acompte (€)" type="number" step="0.01" value={r.acompte?.montant} onChange={(v: any) => up({ acompte: { ...r.acompte, montant: v } })} /><T label="À payer avant le" type="date" value={r.acompte?.limite} onChange={(v: string) => up({ acompte: { ...r.acompte, limite: v } })} /></div>
      <Sel label="Statut" value={r.statut} onChange={v => up({ statut: v })} opts={Object.entries(STATUTS) as any} />
      <T label="Remarque" type="textarea" value={r.remarque} onChange={(v: string) => up({ remarque: v })} />
      <div className="sec">Notifications propres à cette réservation</div>
      {(r.notifs || []).map((n: any, i: number) => <div key={i} className="card" style={{ marginBottom: 8 }}>
        <T label="Texte" value={n.texte} onChange={(v: string) => up({ notifs: r.notifs.map((x: any, j: number) => j === i ? { ...x, texte: v } : x) })} />
        <div className="g2">{!n.chaqueJour && <T label="Date" type="date" value={n.date} onChange={(v: string) => up({ notifs: r.notifs.map((x: any, j: number) => j === i ? { ...x, date: v } : x) })} />}<T label="Heure" type="time" value={n.heure} onChange={(v: string) => up({ notifs: r.notifs.map((x: any, j: number) => j === i ? { ...x, heure: v } : x) })} /></div>
        <Toggle label="Chaque jour du séjour" value={n.chaqueJour} onChange={v => up({ notifs: r.notifs.map((x: any, j: number) => j === i ? { ...x, chaqueJour: v } : x) })} />
        <button className="lnk small" style={{ marginTop: 8 }} onClick={() => up({ notifs: r.notifs.filter((_: any, j: number) => j !== i) })}>Supprimer</button></div>)}
      <button className="btn ghost sm" onClick={() => up({ notifs: [...(r.notifs || []), { texte: '', date: r.debut, heure: '09:00', chaqueJour: false }] })}><Ic n="bell" s={18} />Ajouter une notification</button>
      <div className="row end" style={{ marginTop: 20 }}><button className="btn ghost" onClick={() => back()}>Annuler</button><button className="btn" onClick={save}><Ic n="check" s={20} />Enregistrer</button></div>
    </div></>;
}
export function ResaDetail({ id }: { id: string }) {
  const r = get('resas', id); const { toast, confirm } = useUI(); if (!r) return <><Top backTo="agenda" title="Réservation" /><Empty>Réservation introuvable.</Empty></>;
  const t = typeOf(r.typeId); const m = maitre(r.maitreId); const dec = all('decomptes').find(d => (d.reservationIds || []).includes(r.id));
  const rap = computeRappels('2000-01-01', '2100-01-01').filter(x => x.resaId === r.id && x.etat !== 'fait');
  const setStatut = async (s: string) => { if (s === r.statut) return; if (s === 'annulee' && !(await confirm({ title: 'Annuler cette réservation ?', text: 'Elle sort de l’agenda, ses rappels sont supprimés. Elle reste visible dans l’historique.', ok: 'Annuler la réservation', danger: true }))) return; await put('resas', { ...r, statut: s }); toast('Statut : ' + STATUTS[s]); };
  const journal = all('journal').filter(j => j.reservationId === r.id);
  return <>
    <Top backTo title={`${t.icon} ${t.label}`} sub={r.anonyme ? 'Client effacé' : r.animaux.map((a: string) => animal(a)?.nom).join(', ')} actions={<button className="ib" aria-label="Modifier" onClick={() => go(`resa/${id}/edit`)}><Ic n="edit" /></button>} />
    <div className="pad stack page" style={{ maxWidth: 760 }}>
      {r.statut !== 'annulee' && Ententes({ r })}
      <div className="row"><Badge k={r.statut === 'annulee' ? 'err' : r.statut === 'demandee' ? 'att' : r.statut === 'terminee' ? 'mute' : 'ok'}>{STATUTS[r.statut]}</Badge>{t.mode === 'jours' && <Badge k="info">{r.lieu === 'client' ? 'Chez le client' : 'À mon domicile'}</Badge>}{r.recurrenceId && <Badge k="mute">Récurrente</Badge>}</div>
      <div className="card"><div className="row">{r.animaux.map((a: string) => <button key={a} onClick={() => go('animal/' + a)}><Chip a={animal(a)} icon={t.icon} /></button>)}</div>
        <p style={{ marginBottom: 0 }}>{t.mode === 'jours' ? <>Arrivée <b>{frLong(r.debut)} à {heure(r.hDebut)}</b><br />Départ <b>{frLong(r.fin)} à {heure(r.hFin)}</b></> : <><b>{frLong(r.debut)}</b>, de {heure(r.hDebut)} à {heure(r.hFin)}</>}</p>
        {r.remarque && <p className="small muted">{r.remarque}</p>}
        <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => go(`resa/${id}/edit`)}><Ic n="edit" s={18} />Modifier dates et heures</button></div>
      <div className="card"><h3><Ic n="check" s={20} />Statut de la réservation</h3>
        <Seg label="Statut" value={r.statut} onChange={setStatut} opts={Object.entries(STATUTS) as any} /></div>
      {m && <div className="card"><h3><Ic n="users" s={20} />{nomMaitre(m)}</h3><div className="row">
        {m.tels?.[0] && <a className="btn sm ghost" href={'tel:' + m.tels[0]}><Ic n="phone" s={18} />Appeler</a>}
        {m.tels?.[0] && <a className="btn sm ghost" href={waLink(m.tels[0], '')} target="_blank" rel="noreferrer"><Ic n="msg" s={18} />WhatsApp</a>}
        {m.adresse && (r.lieu === 'client' || t.mode === 'creneau') && <a className="btn sm ghost" href={'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(m.adresse)} target="_blank" rel="noreferrer"><Ic n="map" s={18} />Itinéraire</a>}
        <button className="btn sm ghost" onClick={() => go('maitre/' + m.id)}>Fiche</button></div>{m.adresse && <div className="small muted" style={{ marginTop: 6 }}>{m.adresse}</div>}{autresContacts(m).filter(c => c.tel).map((c, i) => <div key={i} className="small" style={{ marginTop: 4 }}>{c.libelle || 'Contact'} : <a className="lnk" href={'tel:' + c.tel}>{c.tel}</a></div>)}</div>}
      <div className="card"><h3><Ic n="euro" s={20} />Montant : {eur(montantResa(resaAJour(r)))}</h3>
        {r.acompte?.montant ? <div className="row sb small"><span>Acompte {eur(+r.acompte.montant)}{r.acompte.limite ? ` avant le ${fr(r.acompte.limite)}` : ''}</span>{r.acompte.recu ? <Badge k="ok">Reçu</Badge> : <button className="btn sm til" onClick={() => go(`paiement/new?r=${r.id}&acompte=1`)}>Acompte reçu</button>}</div> : null}
        <div className="row" style={{ marginTop: 10 }}>{dec ? <button className="btn sm" onClick={() => go('decompte/' + dec.id)}><Ic n="doc" s={18} />Décompte {dec.numero}</button> : <button className="btn sm" onClick={() => go('decompte/new?r=' + r.id)}><Ic n="doc" s={18} />Faire le décompte</button>}</div></div>
      <div className="card"><h3><Ic n="note" s={20} />Journal de séjour</h3>
        {journal.map(j => <button key={j.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('journal/' + j.id)}><div className="b"><b>{fr(j.date)} {j.heure} {j.blessure ? '· 🩹 Blessure' : ''}</b><small>{animal(j.animalId)?.nom} · {(j.texte || '').slice(0, 80)}</small></div></button>)}
        <div className="row"><button className="btn sm ghost" onClick={() => go(`journal/new?r=${r.id}&a=${r.animaux[0]}`)}><Ic n="plus" s={18} />Note / photos</button><button className="btn sm ghost" onClick={() => go(`journal/new?r=${r.id}&a=${r.animaux[0]}&b=1`)}>🩹 Blessure</button></div></div>
      <div className="card"><h3><Ic n="bell" s={20} />Rappels prévus</h3>{rap.length ? rap.map(x => <div key={x.key} className="small">{x.at.toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' })} · {x.texte}</div>) : <p className="small muted">Aucun.</p>}
        <button className="lnk small" onClick={() => go('rappels?tab=programmees')}>Régler les rappels</button></div>
      <div className="row"><button className="btn" onClick={() => go(`resa/${id}/edit`)}><Ic n="edit" s={18} />Modifier la réservation</button>
        {r.statut !== 'annulee' ? <button className="btn ghost" style={{ color: 'var(--err)', borderColor: 'var(--err)' }} onClick={() => setStatut('annulee')}>Annuler la réservation</button> : <button className="btn ghost" onClick={() => setStatut('confirmee')}>Rétablir</button>}
        <button className="btn ghost" onClick={async () => { if (await confirm({ title: 'Supprimer définitivement ?', text: 'La réservation disparaît aussi de l’historique.', ok: 'Supprimer', danger: true })) { await del('resas', r.id); toast('Supprimée'); go('agenda'); } }}><Ic n="trash" s={18} /></button></div>
    </div></>;
}
export function Attente() {
  const ok = new Set(attentesDisponibles().map(w => w.id)); const list = all('attente').filter(w => w.statut === 'attente').sort((a, b) => a.demande.localeCompare(b.demande));
  const arch = all('attente').filter(w => w.statut !== 'attente');
  const msg = (w: any) => `Bonjour ${maitre(w.maitreId)?.prenom || ''}, bonne nouvelle : une place s’est libérée du ${fr(w.debut)} au ${fr(w.fin || w.debut)} pour ${(w.animaux || []).map((a: string) => animal(a)?.nom).join(' et ')}. Je vous la réserve ?`;
  return <>
    <Top backTo="agenda" title="Liste d’attente" sub={`${list.length} demande${list.length > 1 ? 's' : ''}`} />
    <div className="pad stack page" style={{ maxWidth: 760 }}>
      {list.length ? <div className="list">{list.map((w, i) => { const m = maitre(w.maitreId); return <div key={w.id} className="item" style={{ flexWrap: 'wrap' }}>
        <b className="num">{i + 1}</b><div className="b"><b>{(w.animaux || []).map((a: string) => animal(a)?.nom).join(', ') || w.nomAnimal} · {typeOf(w.typeId).icon}</b><small>{nomMaitre(m)} · du {fr(w.debut)} {heure(w.hDebut)} au {fr(w.fin)} {heure(w.hFin)} · demandé le {fr(w.demande)}</small>
          {ok.has(w.id) && <Badge k="ok">Place disponible</Badge>}</div>
        <div className="row"><button className="btn sm" onClick={() => go(`resa/new?w=${w.id}`)}>Réserver</button>{m?.tels?.[0] && <button className="btn sm ghost" onClick={() => share({ text: msg(w) }) .then(x => !x && window.open(waLink(m.tels[0], msg(w))))}><Ic n="msg" s={18} />Message</button>}
          <button className="ib" aria-label="Modifier" onClick={() => go('attente/' + w.id)}><Ic n="edit" /></button></div></div>; })}</div> : <Empty icon="wait">Aucune demande en attente.</Empty>}
      {arch.length > 0 && <><div className="sec">Archivées ou converties</div><div className="list">{arch.slice(-15).reverse().map(w => <div key={w.id} className="item"><div className="b"><b>{(w.animaux || []).map((a: string) => animal(a)?.nom).join(', ')}</b><small>{fr(w.debut)} → {fr(w.fin)} · {w.statut === 'convertie' ? 'devenue réservation' : 'date dépassée'}</small></div></div>)}</div></>}
    </div>
    <Fab label="Nouvelle demande" onClick={() => go('attente/new')} /></>;
}
export function AttenteForm({ id, q }: { id?: string; q: URLSearchParams }) {
  const ex = id ? get('attente', id) : null; const { toast, confirm } = useUI(); const d0 = q.get('d') || today();
  const [w, setW] = useState<any>(ex || { maitreId: '', animaux: [], typeId: 'garde-chien', debut: d0, hDebut: '10:00', fin: addDays(d0, 2), hFin: '18:00', demande: today(), statut: 'attente', note: '' });
  const up = (p: any) => setW((x: any) => ({ ...x, ...p }));
  return <><Top backTo title={ex ? 'Demande en attente' : 'Nouvelle demande en attente'} />
    <div className="pad page" style={{ maxWidth: 720 }}>
      <AnimalPicker value={w.animaux} onChange={v => up({ animaux: v })} maitreId={w.maitreId} setMaitre={m => up({ maitreId: m })} />
      <Sel label="Prestation" value={w.typeId} onChange={v => up({ typeId: v })} opts={types().map(t => [t.id, `${t.icon} ${t.label}`])} />
      <div className="g2"><T label="Du" type="date" value={w.debut} onChange={(v: string) => up({ debut: v })} /><T label="Heure" type="time" value={w.hDebut} onChange={(v: string) => up({ hDebut: v })} /></div>
      <div className="g2"><T label="Au" type="date" value={w.fin} onChange={(v: string) => up({ fin: v })} /><T label="Heure" type="time" value={w.hFin} onChange={(v: string) => up({ hFin: v })} /></div>
      <T label="Date de la demande" type="date" value={w.demande} onChange={(v: string) => up({ demande: v })} />
      <T label="Remarque" type="textarea" value={w.note} onChange={(v: string) => up({ note: v })} />
      <div className="row end">{ex && <button className="btn ghost" onClick={async () => { if (await confirm({ title: 'Supprimer la demande ?', danger: true, ok: 'Supprimer' })) { await del('attente', ex.id); go('attente'); } }}>Supprimer</button>}
        <button className="btn" onClick={async () => { if (!w.animaux.length && !w.maitreId) return toast('Choisis un maître ou un animal.'); await put('attente', w); toast('Demande enregistrée'); go('attente'); }}>Enregistrer</button></div>
    </div></>;
}
export { impayes };
