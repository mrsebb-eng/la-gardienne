import { useEffect, useRef, useState } from 'react';
import { Top, Ic, go, back, T, useUI, Empty, Fab, Ava, Badge, Sel } from '../ui/kit';
import { maitres, maitre, nomMaitre, animauxDe, settings, effacerMaitre, inactifs, reservations, typeOf, autresContacts, LIENS, normContact } from '../lib/store';
import { all, put, putBlob, getBlob } from '../lib/db';
import { fr, today } from '../lib/dates';
import { mapLink, waLink, share } from '../lib/files';
import { eur } from '../lib/pricing';

export function Maitres({ sel }: { sel?: string }) {
  const [q, setQ] = useState(''); const [arch, setArch] = useState(false); const inact = new URLSearchParams(location.hash.split('?')[1]).get('inactifs'); const ina = new Set(inactifs().map(m => m.id));
  const list = maitres(true).filter(m => arch ? m.archive : !m.archive || q).filter(m => !inact || ina.has(m.id)).filter(m => !q || (nomMaitre(m) + ' ' + (m.tels || []).join(' ') + ' ' + autresContacts(m).map(c => c.libelle + ' ' + c.tel).join(' ') + ' ' + animauxDe(m.id).map(a => a.nom).join(' ')).toLowerCase().includes(q.toLowerCase()));
  return <>
    <Top title="Maîtres" sub={inact ? 'Clients inactifs (RGPD)' : `${maitres().length} clients`} />
    <div className="pad stack page">
      <div className="field" style={{ margin: 0 }}><input type="search" placeholder="Nom, téléphone, animal…" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher un maître" /></div>
      <div className="row" style={{ gap: 0 }}><button className={'tagc' + (!arch ? ' on' : '')} onClick={() => setArch(false)}>Actifs</button><button className={'tagc' + (arch ? ' on' : '')} onClick={() => setArch(true)}><Ic n="archive" s={16} />&nbsp;Archivés</button></div>
      {inact && <div className="warn">Ces clients n’ont plus eu de réservation depuis {settings().rgpdAns} ans. Archive-les ou efface leurs données (fiche › Supprimer). <button className="lnk" onClick={() => go('maitres')}>Voir tous</button></div>}
      {list.length ? <div className="list">{list.map(m => { const an = animauxDe(m.id); return <button key={m.id} className={'item' + (sel === m.id ? ' sel' : '')} onClick={() => go('maitre/' + m.id)}>
        <span className="ava" style={{ '--c': '#06563E', width: 44, height: 44, color: '#fff', fontWeight: 800 } as any}>{(m.prenom?.[0] || '') + (m.nom?.[0] || '')}</span>
        <div className="b"><b>{nomMaitre(m)} {m.archive && <Badge k="mute">Archivé</Badge>}</b><small>{an.map(a => a.nom).join(', ') || 'Aucun animal'}</small></div>
        <div className="row" style={{ gap: 0 }}>{an.slice(0, 3).map(a => <Ava key={a.id} a={a} s={26} />)}</div></button>; })}</div> : <Empty icon="users">{arch ? 'Aucun maître archivé.' : 'Aucun maître pour l’instant.'}</Empty>}
    </div>
    <Fab label="Nouveau maître" onClick={() => go('maitre/new')} /></>;
}
export function MaitreFiche({ id }: { id: string }) {
  const m = maitre(id); const { toast, confirm } = useUI(); if (!m) return <><Top backTo="maitres" title="Maître" /><Empty>Introuvable.</Empty></>;
  const an = animauxDe(id); const ct = all('contrats').filter(c => c.maitreId === id).sort((a, b) => b.date.localeCompare(a.date));
  const decs = all('decomptes').filter(d => d.maitreId === id).sort((a, b) => b.numero.localeCompare(a.numero));
  const rs = reservations().filter(r => r.maitreId === id || an.some(a => r.animaux?.includes(a.id))).sort((a, b) => b.debut.localeCompare(a.debut)).slice(0, 10);
  const effacer = async () => { if (!(await confirm({ title: `Supprimer ${nomMaitre(m)} définitivement ?`, text: (m.archive ? '' : 'Droit à l’effacement. ') + 'Le maître, ses animaux (s’ils n’ont pas d’autre maître), contrats, journaux et photos sont supprimés définitivement. Les décomptes et paiements sont anonymisés pour garder les totaux comptables. C’est définitif.', ok: 'Tout supprimer', danger: true }))) return; await effacerMaitre(id); toast(`${nomMaitre(m)} a été supprimé`); go('maitres'); };
  const openPdf = async (bid: string) => { const b = await getBlob(bid); if (b) window.open(URL.createObjectURL(b)); };
  return <>
    <Top backTo="maitres" title={nomMaitre(m)} actions={<button className="ib" aria-label="Modifier" onClick={() => go(`maitre/${id}/edit`)}><Ic n="edit" /></button>} />
    <div className="pad stack page" style={{ maxWidth: 820 }}>
      <div className="row">{(m.tels || []).filter(Boolean).map((t: string) => <a key={t} className="btn sm" href={'tel:' + t}><Ic n="phone" s={18} />{t}</a>)}
        {m.tels?.[0] && <a className="btn sm ghost" href={waLink(m.tels[0], '')} target="_blank" rel="noreferrer"><Ic n="msg" s={18} />WhatsApp</a>}
        {m.email && <a className="btn sm ghost" href={'mailto:' + m.email}><Ic n="mail" s={18} />E-mail</a>}{m.adresse && <a className="btn sm ghost" href={mapLink(m.adresse)} target="_blank" rel="noreferrer"><Ic n="map" s={18} />Itinéraire</a>}</div>
      <div className="card"><h3>Coordonnées</h3><div className="small">{m.email}<br />{m.adresse}</div>{autresContacts(m).length > 0 && <div className="small" style={{ marginTop: 8 }}><b>Autres contacts</b>{autresContacts(m).map((c, i) => <div key={i} className="row sb" style={{ padding: '4px 0', gap: 6 }}><span>{c.libelle || 'Contact'}{c.tel && <> · <a className="lnk" href={'tel:' + c.tel}>{c.tel}</a></>}</span>{c.tel && <span className="row" style={{ gap: 0 }}><a className="ib" style={{ color: 'var(--vert)', width: 40, height: 40 }} href={'tel:' + c.tel} aria-label={'Appeler ' + (c.libelle || c.tel)}><Ic n="phone" s={20} /></a><a className="ib" style={{ color: 'var(--vert)', width: 40, height: 40 }} href={waLink(c.tel, '')} target="_blank" rel="noreferrer" aria-label={'WhatsApp ' + (c.libelle || c.tel)}><Ic n="msg" s={20} /></a></span>}</div>)}</div>}{m.urgence?.nom && <p className="small"><b>Contact d’urgence :</b> {m.urgence.nom} {m.urgence.tel && <a className="lnk" href={'tel:' + m.urgence.tel}>{m.urgence.tel}</a>}</p>}{m.remarques && <p className="small"><b>Remarques (code, clés…) :</b> {m.remarques}</p>}</div>
      <div className="card"><h3>Animaux</h3>{an.map(a => <button key={a.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('animal/' + a.id)}><Ava a={a} s={40} /><div className="b"><b>{a.nom}</b><small>{a.race}</small></div></button>)}
        <button className="btn sm ghost" onClick={() => go('animal/new?m=' + id)}><Ic n="plus" s={16} />Ajouter un animal</button></div>
      <div className="card"><h3><Ic n="sign" s={20} />Contrat et décharge</h3>{ct.length ? ct.map(c => <div key={c.id} className="row sb small"><span>Signé le {fr(c.date)} par {c.signataire}</span><button className="lnk" onClick={() => openPdf(c.pdf)}>Ouvrir le PDF</button></div>) : <div className="warn info">Pas encore signé.</div>}
        <button className="btn sm" style={{ marginTop: 8 }} onClick={() => go('contrat/' + id)}><Ic n="sign" s={18} />Faire signer</button></div>
      <div className="card"><h3>Réservations récentes</h3>{rs.map(r => <button key={r.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('resa/' + r.id)}><span>{typeOf(r.typeId).icon}</span><div className="b"><b>{fr(r.debut)} → {fr(r.fin)}</b></div></button>)}{!rs.length && <p className="muted small">Aucune.</p>}
        <button className="btn sm" onClick={() => go(`resa/new?m=${id}${an[0] ? '&a=' + an[0].id : ''}`)}><Ic n="cal" s={18} />Nouvelle réservation</button></div>
      <div className="card"><h3>Décomptes</h3>{decs.map(d => <button key={d.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('decompte/' + d.id)}><div className="b"><b>{d.numero}</b><small>{fr(d.date)} · {eur(d.total)}</small></div></button>)}{!decs.length && <p className="muted small">Aucun.</p>}</div>
      <div className="row"><button className="btn ghost" onClick={async () => { await put('maitres', { ...m, archive: !m.archive }); toast(m.archive ? 'Réactivé' : 'Archivé'); }}><Ic n="archive" s={18} />{m.archive ? 'Réactiver' : 'Archiver'}</button>
        {m.archive ? <button className="btn danger" onClick={effacer}><Ic n="trash" s={18} />Supprimer définitivement</button>
          : <button className="btn ghost" style={{ color: 'var(--err)', borderColor: 'var(--err)' }} onClick={effacer}><Ic n="trash" s={18} />Supprimer (RGPD)</button>}</div>
    </div></>;
}
export function MaitreForm({ id }: { id?: string; q: URLSearchParams }) {
  const ex = id ? maitre(id) : null; const { toast } = useUI();
  const [m, setM] = useState<any>(ex ? JSON.parse(JSON.stringify(ex)) : { nom: '', prenom: '', tels: [''], contacts: [], email: '', adresse: '', urgence: { nom: '', tel: '' }, remarques: '', derniereActivite: today() });
  const cs: { lien: string; nom: string; tel: string }[] = (Array.isArray(m.contacts) ? m.contacts : []).map(normContact);
  const upC = (i: number, p: any) => up({ contacts: cs.map((c, j) => j === i ? { ...c, ...p } : c) });
  const up = (p: any) => setM((x: any) => ({ ...x, ...p }));
  return <><Top backTo title={ex ? 'Modifier le maître' : 'Nouveau maître'} />
    <div className="pad page" style={{ maxWidth: 720 }}>
      <div className="g2"><T label="Prénom" value={m.prenom} onChange={(v: string) => up({ prenom: v })} autoComplete="off" /><T label="Nom *" value={m.nom} onChange={(v: string) => up({ nom: v })} autoComplete="off" /></div>
      {m.tels.map((t: string, i: number) => <T key={i} label={`Téléphone ${i + 1}`} type="tel" value={t} onChange={(v: string) => up({ tels: m.tels.map((x: string, j: number) => j === i ? v : x) })} />)}
      <button className="btn sm ghost" style={{ marginBottom: 12 }} onClick={() => up({ tels: [...m.tels, ''] })}><Ic n="plus" s={16} />Autre téléphone</button>
      <div className="card" style={{ marginBottom: 12 }}><h3 style={{ marginTop: 0 }}>Autres contacts</h3><p className="tiny muted" style={{ marginTop: -4 }}>Proches à joindre : choisis le lien dans la liste, précise si besoin (prénom, détail…), et son téléphone.</p>
        {cs.map((c, i) => <div key={i} style={{ borderTop: i ? '1px solid var(--bord)' : undefined, paddingTop: i ? 10 : 0 }}>
          <div className="g2"><Sel label="Lien" value={c.lien} onChange={(v: string) => upC(i, { lien: v })} opts={[['', '— Choisir —'] as [string, string], ...LIENS.map(l => [l, l] as [string, string]), ...(c.lien && !LIENS.includes(c.lien) ? [[c.lien, c.lien] as [string, string]] : [])]} /><T label={c.lien === 'Autre' ? 'Précise le lien' : 'Précision (prénom, détail…)'} value={c.nom} onChange={(v: string) => upC(i, { nom: v })} placeholder={c.lien === 'Autre' ? 'ex. Nounou, Parrain…' : 'ex. Marie'} autoComplete="off" /></div>
          <div className="row" style={{ alignItems: 'flex-end', gap: 8, flexWrap: 'nowrap' }}><div style={{ flex: 1 }}><T label="Téléphone" type="tel" value={c.tel} onChange={(v: string) => upC(i, { tel: v })} /></div>
          <button className="ib" style={{ color: 'var(--err)', marginBottom: 12 }} aria-label="Retirer ce contact" onClick={() => up({ contacts: cs.filter((_, j) => j !== i) })}><Ic n="trash" s={20} /></button></div></div>)}
        <button className="btn sm ghost" onClick={() => up({ contacts: [...cs, { lien: '', nom: '', tel: '' }] })}><Ic n="plus" s={16} />Ajouter un contact</button></div>
      <T label="E-mail" type="email" value={m.email} onChange={(v: string) => up({ email: v })} />
      <T label="Adresse" type="textarea" value={m.adresse} onChange={(v: string) => up({ adresse: v })} />
      <div className="g2"><T label="Contact d’urgence" value={m.urgence?.nom} onChange={(v: string) => up({ urgence: { ...m.urgence, nom: v } })} /><T label="Son téléphone" type="tel" value={m.urgence?.tel} onChange={(v: string) => up({ urgence: { ...m.urgence, tel: v } })} /></div>
      <T label="Remarques (code d’accès, clés…)" type="textarea" value={m.remarques} onChange={(v: string) => up({ remarques: v })} />
      <div className="row end"><button className="btn ghost" onClick={() => back()}>Annuler</button><button className="btn" onClick={async () => { if (!m.nom.trim()) return toast('Le nom est obligatoire.'); const s = await put('maitres', { ...m, tels: m.tels.filter((x: string) => x.trim()), contacts: cs.map(c => ({ lien: (c.lien || '').trim(), nom: (c.nom || '').trim(), tel: (c.tel || '').trim() })).filter(c => c.lien || c.nom || c.tel) }); toast('Maître enregistré'); ex ? go('maitre/' + s.id) : history.length > 1 && location.hash.includes('maitre/new') ? go('maitre/' + s.id) : back(); }}><Ic n="check" s={20} />Enregistrer</button></div>
    </div></>;
}
export function SigPad({ onChange }: { onChange: (empty: boolean) => void }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = c.current!; const r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2; const x = cv.getContext('2d')!; x.scale(2, 2); x.lineWidth = 2.4; x.lineCap = 'round'; x.strokeStyle = '#1B2A22';
    let down = false; const pt = (e: PointerEvent) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const d = (e: PointerEvent) => { down = true; cv.setPointerCapture(e.pointerId); const [a, b] = pt(e); x.beginPath(); x.moveTo(a, b); };
    const mv = (e: PointerEvent) => { if (!down) return; const [a, b] = pt(e); x.lineTo(a, b); x.stroke(); onChange(false); };
    const u = () => { down = false; }; cv.addEventListener('pointerdown', d); cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', u);
    return () => { cv.removeEventListener('pointerdown', d); cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', u); };
  }, []);
  return <canvas ref={c} className="sigpad" aria-label="Zone de signature : signer avec le doigt" />;
}
export function Contrat({ mid }: { mid: string }) {
  const m = maitre(mid); const s = settings(); const { toast } = useUI(); const [empty, setEmpty] = useState(true); const [nom, setNom] = useState(nomMaitre(m)); const [k, setK] = useState(0); const [typ, setTyp] = useState('Contrat de garde et décharge');
  if (!m) return <Empty>Introuvable.</Empty>;
  const texte = s.contratModele.replace('{gardienne}', s.nom || 'la gardienne').replace('{maitre}', nomMaitre(m)).replace('{animaux}', animauxDe(mid).map(a => a.nom).join(', ') || '—');
  const save = async () => {
    const cv = document.querySelector<HTMLCanvasElement>('.sigpad')!; const sig: Blob = await new Promise(r => cv.toBlob(b => r(b!), 'image/png'));
    const c: any = { maitreId: mid, date: today(), signataire: nom, type: typ }; const pdf = await (await import('../lib/pdf')).contratPDF(c, texte, sig);
    c.signature = await putBlob(sig); c.pdf = await putBlob(pdf); await put('contrats', c); toast('Contrat signé et enregistré'); go('maitre/' + mid);
  };
  return <><Top backTo title="Contrat et décharge" sub={nomMaitre(m)} />
    <div className="pad stack page" style={{ maxWidth: 720 }}>
      <Sel label="Document" value={typ} onChange={setTyp} opts={[['Contrat de garde et décharge', 'Contrat de garde et décharge']]} />
      <div className="card" style={{ whiteSpace: 'pre-wrap', fontSize: 14.5, maxHeight: '45vh', overflow: 'auto' }}>{texte}</div>
      <button className="lnk small" onClick={() => go('parametres#contrat')}>Modifier le modèle dans les paramètres</button>
      <T label="Nom du signataire" value={nom} onChange={setNom} />
      <div><div className="row sb"><b className="small">Signature (au doigt)</b><button className="lnk small" onClick={() => { setK(k + 1); setEmpty(true); }}>Effacer</button></div><SigPad key={k} onChange={setEmpty} /></div>
      <button className="btn block" disabled={empty} onClick={save}><Ic n="check" s={20} />Signer et enregistrer le PDF</button>
      <button className="btn ghost block" onClick={async () => { const f = new File([texte], 'contrat.txt', { type: 'text/plain' }); await share({ title: 'Contrat', text: texte }); void f; }}><Ic n="share" s={18} />Envoyer le texte au maître avant la rencontre</button>
    </div></>;
}
