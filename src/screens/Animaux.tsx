import { useEffect, useMemo, useState } from 'react';
import { Top, Ic, go, back, replace, T, Sel, Toggle, Seg, Ava, useUI, Badge, Empty, Fab, Img, Sheet, Dot } from '../ui/kit';
import { animaux, animal, maitres, maitre, nomMaitre, maitreDe, ESPECES, ETIQUETTES, MALADIES, age, couleurLibre, prochesDe, reservations, typeOf, STATUTS, settings, autresContacts, effacerAnimal } from '../lib/store';
import { get, all, put, putBlob, del, delBlob, getBlob, blobIds, lireBrouillon, ecrireBrouillon, oublierBrouillon } from '../lib/db';
import { AvaZoom, PhotoZoom, Recadrage, PuceCodeBarres, type Cadrage } from '../ui/photo';
import { LIENS, ENTENTES, liensDe, ententesDe, setLien, setEntente, grouperLies, etiquettesPerso, maladiesPerso } from '../lib/relations';
import { PALETTE, textOn, tooGreen, validHex } from '../lib/colors';
import { compress, pick, share } from '../lib/files';
import { fr, today, heure } from '../lib/dates';
import { InjuryView } from './Journal';
import { PrixAnimalSheet, resumePrix } from './Decomptes';
import { RaceField } from '../ui/RaceField';
import { lireRace, racesDe } from '../lib/races';

const TRIS: [string, string][] = [['nom', 'Nom'], ['maitre', 'Maître'], ['recent', 'Récents']];
export function Animaux({ sel }: { sel?: string }) {
  const [q, setQ] = useState(''); const [arch, setArch] = useState(false); const [esp, setEsp] = useState('');
  const [tri, setTriS] = useState(() => { try { return localStorage.getItem('tri-animaux') || 'nom'; } catch { return 'nom'; } });
  const setTri = (t: string) => { setTriS(t); try { localStorage.setItem('tri-animaux', t); } catch { /* */ } };
  const qq = q.toLowerCase();
  const filtres = animaux(arch).filter(a => (arch ? a.archive : true) && (!esp || a.espece === esp) && (!q || (a.nom + ' ' + a.race + ' ' + nomMaitre(maitreDe(a)) + ' ' + (a.etiquettes || []).join(' ')).toLowerCase().includes(qq)));
  const cleM = (a: any) => { const m = maitreDe(a); return m ? `${m.nom || ''} ${m.prenom || ''}`.trim().toLowerCase() : '￿'; };
  const tries = tri === 'maitre' ? [...filtres].sort((x, y) => cleM(x).localeCompare(cleM(y), 'fr') || x.nom.localeCompare(y.nom, 'fr'))
    : tri === 'recent' ? [...filtres].sort((x, y) => (y.created || '').localeCompare(x.created || '')) : filtres;
  const list = grouperLies(tries);
  let dernierM = '';
  return <>
    <Top title="Animaux" sub={`${animaux().length} actifs`} />
    <div className="pad stack page">
      <div className="field" style={{ margin: 0 }}><input type="search" placeholder="Rechercher par nom, race, maître, étiquette…" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher un animal" /></div>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}><span className="small muted" style={{ fontWeight: 700 }}>Trier par</span><Seg label="Trier les animaux" value={tri} onChange={setTri} opts={TRIS} /></div>
      <div className="row" style={{ gap: 0 }}><button className={'tagc' + (!esp ? ' on' : '')} onClick={() => setEsp('')}>Tous</button>{ESPECES.filter(e => animaux(true).some(a => a.espece === e[0])).map(e => <button key={e[0]} className={'tagc' + (esp === e[0] ? ' on' : '')} onClick={() => setEsp(e[0])}>{e[1]}</button>)}
        <button className={'tagc' + (arch ? ' on' : '')} onClick={() => setArch(!arch)}><Ic n="archive" s={16} />&nbsp;Archivés</button></div>
      {list.length ? <div className="list">{list.map(({ a, groupe, premier, dernier }) => {
        const m = nomMaitre(maitreDe(a)); const entete = tri === 'maitre' && premier && m !== dernierM ? (dernierM = m) : null;
        const lies = groupe ? liensDe(a).map(l => animal(l.id)?.nom).filter(Boolean) : [];
        return <div key={a.id}>{entete && <div className="grp-h">{entete}</div>}
          <button className={'item' + (sel === a.id ? ' sel' : '') + (groupe ? ' lie' : '') + (groupe && dernier ? ' lie-fin' : '')} onClick={() => go('animal/' + a.id)}>
            <AvaZoom a={a} s={48} /><div className="b"><b>{a.nom}</b><small>{[a.race || ESPECES.find(e => e[0] === a.espece)?.[1], age(a.naissance)].filter(Boolean).join(' · ')}</small>{tri !== 'maitre' && <small>{m}</small>}
              {lies.length > 0 && <span className="lie-tag">🔗 avec {lies.join(', ')}</span>}
</div><Dot c={a.couleur} s={14} /></button></div>; })}</div>
        : <Empty>{arch ? 'Aucun animal archivé.' : q || esp ? 'Aucun animal ne correspond.' : 'Aucun animal pour l’instant. Ajoute le premier avec le bouton +.'}</Empty>}
    </div>
    <Fab label="Nouvel animal" onClick={() => go('animal/new')} /></>;
}
/** Enregistre une photo recadrée comme photo de profil (l'original reste dans la galerie). */
async function definirPhoto(aId: string, origId: string, rogne: Blob, cadrage: Cadrage) {
  const cur = animal(aId); if (!cur) return; const nid = await putBlob(rogne); const old = cur.photo;
  await put('animaux', { ...cur, photo: nid, photoOrig: origId, cadrage, galerie: (cur.galerie || []).includes(origId) ? cur.galerie : [...(cur.galerie || []), origId] });
  if (old && old !== origId && !(cur.galerie || []).includes(old)) await delBlob(old);
}
/** Retire des photos de la galerie. Si la photo de profil en fait partie, la suivante prend sa place (ou l'avatar par défaut). */
export async function retirerPhotos(aId: string, ids: string[]) {
  const cur = animal(aId); if (!cur || !ids.length) return; const S = new Set(ids);
  const galerie = (cur.galerie || []).filter((p: string) => !S.has(p)); const morts = [...S];
  const { photo, photoOrig, cadrage, ...reste } = cur; let maj: any = { ...cur, galerie };
  if (S.has(photo) || (photoOrig && S.has(photoOrig))) {
    if (photo && !S.has(photo) && !(cur.galerie || []).includes(photo)) morts.push(photo); // la version recadrée de la photo retirée
    maj = { ...reste, galerie, ...(galerie[0] ? { photo: galerie[0] } : {}) };
  }
  await put('animaux', maj);
  for (const p of new Set(morts)) await delBlob(p);
}
type CropReq = { blob: Blob; origId?: string; initial?: Cadrage; titre?: string; ok?: string } | null;
function Relations({ a }: { a: any }) {
  const { toast, confirm } = useUI(); const [mode, setMode] = useState<'' | 'lien' | 'entente'>('');
  const liens = liensDe(a); const ent = ententesDe(a);
  const retirer = async (f: () => Promise<void>) => { if (await confirm({ title: 'Retirer ?', text: 'C’est retiré sur les deux fiches.', ok: 'Retirer', danger: true })) { try { await f(); toast('Retiré'); } catch (e: any) { toast(String(e?.message || e)); } } };
  return <div className="card"><h3>Liens et ententes</h3>
    <div className="sec" style={{ marginTop: 4 }}>🔗 Liens</div>
    {liens.length ? liens.map(l => { const b = animal(l.id); return <div key={l.id} className="rel"><AvaZoom a={b} s={38} /><button className="b" onClick={() => go('animal/' + b.id)}><b>{b.nom}</b><small>{LIENS.find(x => x[0] === l.type)?.[1] || l.type}{l.note ? ' · ' + l.note : ''}</small></button>
      <button className="ib" aria-label={'Retirer le lien avec ' + b.nom} onClick={() => retirer(() => setLien(a.id, b.id, null))}><Ic n="x" s={18} /></button></div>; }) : <p className="muted small" style={{ margin: '2px 0' }}>Aucun lien.</p>}
    <div className="sec">🤝 Ententes</div>
    {ent.length ? ENTENTES.flatMap(([k, lbl, ico]) => ent.filter(([, e]) => e.n === k).map(([id, e]) => { const b = animal(id); return <div key={id} className="rel"><AvaZoom a={b} s={38} /><button className="b" onClick={() => go('animal/' + b.id)}><b>{ico} {b.nom}</b><small>{lbl}{e.note ? ' · ' + e.note : ''}</small></button>
      <button className="ib" aria-label={'Retirer l’entente avec ' + b.nom} onClick={() => retirer(() => setEntente(a.id, b.id, null))}><Ic n="x" s={18} /></button></div>; })) : <p className="muted small" style={{ margin: '2px 0' }}>Rien de noté.</p>}
    <div className="row" style={{ marginTop: 10 }}><button className="btn sm ghost" onClick={() => setMode('lien')}><Ic n="plus" s={16} />Lien</button><button className="btn sm ghost" onClick={() => setMode('entente')}><Ic n="plus" s={16} />Entente</button></div>
    {mode && <RelationSheet a={a} mode={mode} onClose={() => setMode('')} />}
  </div>;
}
function RelationSheet({ a, mode, onClose }: { a: any; mode: 'lien' | 'entente'; onClose: () => void }) {
  const { toast } = useUI(); const [q, setQ] = useState(''); const [b, setB] = useState(''); const [type, setType] = useState(mode === 'lien' ? 'famille' : 'mal'); const [note, setNote] = useState('');
  const deja = new Set(mode === 'lien' ? liensDe(a).map(l => l.id) : ententesDe(a).map(([id]) => id));
  const cands = animaux(true).filter(x => x.id !== a.id && !deja.has(x.id) && (!q || (x.nom + ' ' + nomMaitre(maitreDe(x))).toLowerCase().includes(q.toLowerCase())));
  const ok = async () => { if (!b) return toast('Choisis un animal.'); try { if (mode === 'lien') await setLien(a.id, b, type, note.trim()); else await setEntente(a.id, b, type as any, note.trim()); toast('Enregistré sur les deux fiches'); onClose(); } catch (e: any) { toast(String(e?.message || e)); } };
  return <Sheet title={mode === 'lien' ? `Lier ${a.nom} à…` : `Entente de ${a.nom} avec…`} onClose={onClose}>
    <div className="field"><input type="search" placeholder="Rechercher un animal…" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher un animal" /></div>
    <div style={{ maxHeight: 220, overflow: 'auto', marginBottom: 10 }}>{cands.slice(0, 60).map(x => <button key={x.id} type="button" className={'tagc' + (b === x.id ? ' on' : '')} aria-pressed={b === x.id} onClick={() => setB(x.id)}><Ava a={x} s={26} />&nbsp;{x.nom}{b === x.id && <Ic n="check" s={16} />}</button>)}
      {!cands.length && <p className="muted small">Aucun autre animal.</p>}</div>
    <div className="field"><span>{mode === 'lien' ? 'Type de lien' : 'Entente'}</span><Seg label={mode === 'lien' ? 'Type de lien' : 'Entente'} value={type} onChange={setType} opts={mode === 'lien' ? LIENS : ENTENTES.map(([k, l, i]) => [k, `${i} ${l}`] as [string, string])} /></div>
    <T label="Remarque (facultatif)" value={note} onChange={(v: string) => setNote(v)} />
    {mode === 'entente' && type === 'mal' && <p className="small muted">Tu seras prévenue dans les réservations et l’agenda quand ils sont présents le même jour.</p>}
    <button className="btn block" style={{ marginTop: 10 }} onClick={ok}><Ic n="check" s={20} />Enregistrer</button>
  </Sheet>;
}
const Line = ({ k, v }: { k: string; v: any }) => v ? <div className="row sb small" style={{ padding: '6px 0', borderBottom: '1px solid var(--bord)' }}><span className="muted">{k}</span><b style={{ textAlign: 'right' }}>{v}</b></div> : null;
export function AnimalFiche({ id, tab }: { id: string; tab: string }) {
  const a = animal(id); const { toast, confirm } = useUI(); const [crop, setCrop] = useState<CropReq>(null); if (!a) return <><Top backTo="animaux" title="Animal" /><Empty>Animal introuvable.</Empty></>;
  const choisirPrincipale = async (p: string) => { const b = await getBlob(p); if (!b) return toast('Photo introuvable sur cet appareil.'); setCrop({ blob: b, origId: p, initial: a.photoOrig === p ? a.cadrage : undefined, titre: 'Photo de profil', ok: 'Utiliser cette photo' }); };
  const ms = (a.maitres || []).map(maitre).filter(Boolean); const sa = a.sante || {}; const set = (t: string) => replace(`animal/${id}?tab=${t}`);
  const resas = reservations().filter(r => r.animaux?.includes(id)).sort((x, y) => y.debut.localeCompare(x.debut)); const j = all('journal').filter(x => x.animalId === id).sort((x, y) => (y.date + y.heure).localeCompare(x.date + x.heure));
  const [choix, setChoix] = useState<string[] | null>(null); const [prix, setPrix] = useState(false);
  const basculer = (p: string) => setChoix(c => c && (c.includes(p) ? c.filter(x => x !== p) : [...c, p]));
  const supprimer = async () => { const n = choix?.length || 0; if (!n) return;
    const profil = choix!.includes(a.photoOrig || a.photo) || choix!.includes(a.photo);
    if (!await confirm({ title: n > 1 ? `Supprimer ces ${n} photos ?` : 'Supprimer cette photo ?', text: 'Elles seront retirées de la fiche, de cet appareil et de la synchronisation. C’est définitif.' + (profil ? ' La photo de profil en fait partie : la photo suivante la remplacera (ou l’illustration par défaut).' : ''), ok: 'Supprimer', danger: true })) return;
    try { await retirerPhotos(id, choix!); setChoix(null); toast(n > 1 ? `${n} photos supprimées` : 'Photo supprimée'); } catch (e: any) { toast('Suppression impossible : ' + (e?.message || e)); } };
  const effacer = async () => { if (!await confirm({ title: `Supprimer ${a.nom} définitivement ?`, text: 'La fiche, les photos, le carnet de santé et le journal de séjour sont supprimés, ici et dans la synchronisation. Il est retiré des réservations passées ; les décomptes gardent son nom pour la comptabilité. C’est définitif.', ok: 'Supprimer', danger: true })) return;
    try { await effacerAnimal(id); toast(`${a.nom} a été supprimé`); go('animaux'); } catch (e: any) { toast('Suppression impossible : ' + (e?.message || e)); } };
  const addPhotos = async () => { try { const fs = await pick('image/*', true); const ids: string[] = []; for (const f of fs) ids.push(await putBlob(await compress(f))); if (ids.length) { const cur = animal(id); await put('animaux', { ...cur, galerie: [...(cur.galerie || []), ...ids], photo: cur.photo || ids[0] }); toast(`${ids.length} photo(s) ajoutée(s)`); } } catch (e: any) { toast('Photo non enregistrée : ' + (e?.message || e)); } };
  return <>
    <Top backTo="animaux" title={a.nom} sub={nomMaitre(ms[0])} actions={<><button className="ib" aria-label="Fiche d’urgence" onClick={() => go('urgence/' + id)}><Ic n="sos" /></button><button className="ib" aria-label="Modifier" onClick={() => go(`animal/${id}/edit`)}><Ic n="edit" /></button></>} />
    <div className="pad stack page" style={{ maxWidth: 820 }}>
      <div className="hero"><AvaZoom a={a} s={88} /><div><h2 style={{ fontSize: 24 }}>{a.nom} {a.archive && <Badge k="mute">Archivé</Badge>}</h2><div className="muted">{[ESPECES.find(e => e[0] === a.espece)?.[1], a.race, a.sexe, age(a.naissance)].filter(Boolean).join(' · ')}</div>
        <div className="row" style={{ marginTop: 6 }}><span className="chip" style={{ background: a.couleur, color: textOn(a.couleur) }}>Couleur agenda</span></div></div></div>
      <Seg label="Sections de la fiche" value={tab} onChange={set} opts={[['infos', 'Infos'], ['sante', 'Santé'], ['journal', 'Journal']]} />
      {tab === 'infos' && <>
        <div className="card"><h3>Identité</h3><Line k="Né(e) le" v={a.naissance && fr(a.naissance)} /><Line k="Stérilisé(e)" v={a.sterilise ? 'Oui' : a.sterilise === false ? 'Non' : ''} /><Line k="Date de castration" v={a.castration && fr(a.castration)} /><Line k="Puce" v={a.puce} /><PuceCodeBarres puce={a.puce} nom={a.nom} /><Line k="Assurance" v={a.assurance} /></div>
        <div className="card"><h3>Caractère</h3>{a.temperament ? <p style={{ marginTop: 0 }}>{a.temperament}</p> : <p className="muted small">Rien de noté.</p>}<div>{(a.etiquettes || []).map((e: string) => <span key={e} className="tagc on">{e}</span>)}</div></div>
        <Relations a={a} />
        <div className="card"><h3><Ic n="euro" s={20} />Prix</h3>{resumePrix(a).length ? resumePrix(a).map((x, i) => <div key={i} className="small">{x}</div>) : <p className="muted small" style={{ margin: 0 }}>Tarif général.</p>}
          <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => setPrix(true)}><Ic n="edit" s={16} />{resumePrix(a).length ? 'Modifier son prix' : 'Fixer un prix particulier'}</button></div>
        <div className="card"><div className="row sb"><h3>Photos</h3>{(a.galerie || []).length > 0 && (choix ? <button className="lnk small" onClick={() => setChoix(null)}>Annuler</button> : <button className="lnk small" onClick={() => setChoix([])}>Sélectionner</button>)}</div>
          <p className="tiny muted" style={{ marginTop: -4 }}>{choix ? 'Touche les photos à supprimer.' : 'Touche une photo pour en faire la photo de profil (avec recadrage). Appui long : en grand.'}</p>
          <div className={'photos' + (choix ? ' choix' : '')}>{(a.galerie || []).map((p: string) => { const on = !!choix?.includes(p); return <span key={p} className={'ph' + (on ? ' on' : '')} role={choix ? 'checkbox' : undefined} aria-checked={choix ? on : undefined}><PhotoZoom id={p} titre={a.nom} onTap={() => choix ? basculer(p) : choisirPrincipale(p)} />{choix && <span className="coche" aria-hidden="true">{on && <Ic n="check" s={16} />}</span>}</span>; })}
          {!choix && <button className="add" aria-label="Ajouter des photos" onClick={addPhotos}><Ic n="cam" /></button>}</div>
          {choix ? <div className="row" style={{ marginTop: 10 }}><button className="btn sm danger" disabled={!choix.length} onClick={supprimer}><Ic n="trash" s={16} />Supprimer{choix.length ? ` (${choix.length})` : ''}</button>{choix.length < (a.galerie || []).length && <button className="btn sm ghost" onClick={() => setChoix([...(a.galerie || [])])}>Tout sélectionner</button>}</div>
          : a.photo && <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => choisirPrincipale(a.photoOrig || a.photo)}><Ic n="edit" s={16} />Recadrer la photo de profil</button>}</div>
        <div className="card"><h3>Maître{ms.length > 1 ? 's' : ''}</h3>{ms.map((m: any) => <div key={m.id} className="row sb" style={{ padding: '4px 0' }}><button className="lnk" onClick={() => go('maitre/' + m.id)}>{nomMaitre(m)}</button>
          <div className="row">{m.tels?.[0] && <a className="ib" style={{ color: 'var(--vert)' }} href={'tel:' + m.tels[0]} aria-label={'Appeler ' + nomMaitre(m)}><Ic n="phone" /></a>}{m.email && <a className="ib" style={{ color: 'var(--vert)' }} href={'mailto:' + m.email} aria-label="E-mail"><Ic n="mail" /></a>}</div></div>)}
          {ms.flatMap((m: any) => autresContacts(m)).filter(c => c.tel).map((c, i) => <div key={'c' + i} className="row sb small" style={{ padding: '2px 0' }}><span className="muted">{c.libelle || 'Contact'} · {c.tel}</span><a className="ib" style={{ color: 'var(--vert)', width: 40, height: 40 }} href={'tel:' + c.tel} aria-label={'Appeler ' + (c.libelle || c.tel)}><Ic n="phone" s={20} /></a></div>)}</div>
        <div className="row"><button className="btn" onClick={() => go('resa/new?a=' + id)}><Ic n="cal" s={18} />Réserver</button><button className="btn ghost" onClick={async () => { await put('animaux', { ...a, archive: !a.archive }); toast(a.archive ? 'Animal réactivé' : 'Animal archivé, sa couleur est libérée'); }}><Ic n="archive" s={18} />{a.archive ? 'Réactiver' : 'Archiver'}</button>
          {a.archive && <button className="btn danger" onClick={effacer}><Ic n="trash" s={18} />Supprimer définitivement</button>}</div>
        {a.archive && <p className="tiny muted" style={{ marginTop: -4 }}>Un animal archivé peut être supprimé : sa fiche, ses photos et son journal disparaissent de cet appareil et de la synchronisation.</p>}
      </>}
      {tab === 'sante' && <>
        <div className="card"><h3>Vétérinaire</h3><Line k="Nom" v={sa.veto?.nom} /><Line k="Adresse" v={sa.veto?.adresse} />{sa.veto?.tel && <a className="btn sm" href={'tel:' + sa.veto.tel} style={{ marginTop: 8 }}><Ic n="phone" s={18} />{sa.veto.tel}</a>}</div>
        <div className="card"><h3>Maladies</h3>{(sa.maladies || []).length ? <div>{sa.maladies.map((m: string) => <span key={m} className="tagc on">{m}</span>)}</div> : <p className="muted small" style={{ margin: 0 }}>Aucune connue.</p>}{sa.maladiesNote && <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{sa.maladiesNote}</p>}</div>
        <div className="card"><h3>Allergies</h3><p style={{ margin: 0 }}>{sa.allergies || <span className="muted">Aucune connue</span>}</p></div>
        <div className="card"><h3>Traitements</h3>{(sa.traitements || []).length ? (sa.traitements).map((t: any, i: number) => <Line key={i} k={t.med} v={[t.dose, t.horaires].filter(Boolean).join(' · ') || '—'} />) : <p className="muted small">Aucun.</p>}</div>
        <div className="card"><h3>Alimentation</h3><Line k="Marque" v={a.alimentation?.marque} /><Line k="Quantité" v={a.alimentation?.quantite} /><Line k="Horaires" v={a.alimentation?.horaires} /><Line k="Interdits" v={a.alimentation?.interdits} /></div>
        <div className="card"><h3>Vaccins et vermifuges</h3>{[...(sa.vaccins || []).map((v: any) => ({ ...v, k: 'Vaccin' })), ...(sa.vermifuges || []).map((v: any) => ({ ...v, k: 'Vermifuge' }))].map((v, i) =>
          <div key={i} className="row sb small" style={{ padding: '6px 0', borderBottom: '1px solid var(--bord)' }}><span><b>{v.k} {v.nom}</b><br /><span className="muted">fait le {fr(v.date) || '—'}</span></span>{v.echeance && <Badge k={v.echeance < today() ? 'err' : 'info'}>Échéance {fr(v.echeance)}</Badge>}</div>)}
          {sa.carnet && <div style={{ marginTop: 8 }}><Img id={sa.carnet} className="big-photo" alt="Carnet de vaccination" /></div>}</div>
        <div className="card"><h3>Historique des blessures</h3>{j.filter(x => x.blessure).length ? j.filter(x => x.blessure).map(x => <button key={x.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('journal/' + x.id)}><div className="b"><b>🩹 {fr(x.date)} · {x.blessure.type || 'Blessure'}</b><small>{x.blessure.gravite} · {x.blessure.circonstances}</small></div></button>) : <p className="muted small">Aucune.</p>}
          {j.filter(x => x.blessure).slice(0, 1).map(x => <InjuryView key={x.id} espece={a.espece} reperes={x.blessure.reperes} />)}</div>
        <button className="btn ghost" onClick={() => go(`animal/${id}/edit?sec=sante`)}><Ic n="edit" s={18} />Modifier la santé</button>
      </>}
      {tab === 'journal' && <>
        <div className="row"><button className="btn sm" onClick={() => go(`journal/new?a=${id}`)}><Ic n="plus" s={18} />Note datée</button><button className="btn sm ghost" onClick={() => go(`journal/new?a=${id}&b=1`)}>🩹 Blessure</button></div>
        <div className="card"><h3>Journal</h3>{j.length ? j.map(x => <button key={x.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('journal/' + x.id)}><div className="b"><b>{fr(x.date)} {heure(x.heure)} {x.blessure ? '· 🩹' : ''} {(x.photos || []).length ? `· ${x.photos.length} 📷` : ''}</b><small>{(x.texte || x.blessure?.type || '').slice(0, 90)}</small></div></button>) : <p className="muted small">Aucune note.</p>}</div>
        <div className="card"><h3>Réservations</h3>{resas.length ? resas.map(r => <button key={r.id} className="item" style={{ padding: '6px 0' }} onClick={() => go('resa/' + r.id)}><span style={{ fontSize: 22 }}>{typeOf(r.typeId).icon}</span><div className="b"><b>{fr(r.debut)}{r.fin !== r.debut ? ' → ' + fr(r.fin) : ''}</b><small>{typeOf(r.typeId).label} · {STATUTS[r.statut]}</small></div>{r.debut >= today() && <Badge k="info">À venir</Badge>}</button>) : <p className="muted small">Aucune.</p>}</div>
        <div className="card"><h3>Modifications de la fiche</h3>{(a.historique || []).slice(-20).reverse().map((h: any, i: number) => <div key={i} className="small" style={{ padding: '3px 0' }}><span className="muted">{new Date(h.date).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' })}</span> · {h.champs}</div>)}{!(a.historique || []).length && <p className="muted small">Aucune.</p>}</div>
      </>}
    </div>
    {prix && <PrixAnimalSheet id={id} onClose={() => setPrix(false)} />}
    {crop && <Recadrage blob={crop.blob} initial={crop.initial} titre={crop.titre} ok={crop.ok} onCancel={() => setCrop(null)} onDone={async (b, c) => { const r = crop; setCrop(null); try { await definirPhoto(id, r!.origId!, b, c); toast('Photo de profil mise à jour'); } catch (e: any) { toast('Photo non enregistrée : ' + (e?.message || e)); } }} />}</>;
}
const LABELS: Record<string, string> = { nom: 'nom', espece: 'espèce', race: 'race', sexe: 'sexe', naissance: 'naissance', sterilise: 'stérilisation', castration: 'date de castration', puce: 'puce', couleur: 'couleur', temperament: 'tempérament', etiquettes: 'étiquettes', alimentation: 'alimentation', assurance: 'assurance', maitres: 'maîtres', sante: 'santé', photo: 'photo', liens: 'liens', ententes: 'ententes' };
export function ColorPicker({ value, onChange, selfId }: { value: string; onChange: (c: string) => void; selfId?: string }) {
  const used = new Map(animaux().filter(a => a.id !== selfId).map(a => [a.couleur?.toUpperCase(), a.nom]));
  const [hex, setHex] = useState(value); const proche = prochesDe(value, selfId); const vert = tooGreen(value);
  return <div>
    <div className="sw30" role="radiogroup" aria-label="30 couleurs">{PALETTE.map(([n, c]) => { const pris = used.get(c.toUpperCase()); return <button key={c} type="button" role="radio" aria-checked={value.toUpperCase() === c} aria-label={`${n}${pris ? ', déjà prise par ' + pris : ''}`} title={pris ? `${n} – ${pris}` : n}
      className={(value.toUpperCase() === c ? 'on ' : '') + (pris ? 'pris' : '')} style={{ background: c, color: textOn(c) }} onClick={() => { onChange(c); setHex(c); }}>{value.toUpperCase() === c ? '✓' : ''}</button>; })}</div>
    <div className="row" style={{ marginTop: 12 }}><Field2 label="Couleur libre"><input type="color" value={validHex(value) ? value : '#000000'} onChange={e => { onChange(e.target.value.toUpperCase()); setHex(e.target.value.toUpperCase()); }} style={{ width: 64, height: 48, border: 0, padding: 0, background: 'none' }} /></Field2>
      <Field2 label="Code"><input value={hex} onChange={e => { setHex(e.target.value); if (validHex(e.target.value)) onChange(e.target.value.toUpperCase()); }} style={{ width: 120, minHeight: 48, border: '1.5px solid var(--bord)', borderRadius: 12, padding: '0 10px' }} /></Field2>
      <span className="chip" style={{ background: value, color: textOn(value), padding: '8px 14px' }}>Aperçu</span></div>
    {proche.length > 0 && <div className="warn" style={{ marginTop: 10 }}><Ic n="alert" s={18} />Couleur proche de celle de {proche.map(p => p.nom).join(', ')}.</div>}
    {vert && <div className="warn" style={{ marginTop: 10 }}><Ic n="alert" s={18} />Couleur trop proche des verts de l’application (en-tête, week-ends).</div>}
  </div>;
}
const Field2 = ({ label, children }: any) => <label><div className="tiny" style={{ fontWeight: 700 }}>{label}</div>{children}</label>;
export function AnimalForm({ id, q }: { id?: string; q: URLSearchParams }) {
  const ex = id ? animal(id) : null; const { toast } = useUI();
  const dk = 'animal-' + (id || 'new'); const [a, setA] = useState<any>(() => { const d = lireBrouillon(dk); if (d) return d; return ex ? JSON.parse(JSON.stringify(ex)) : { nom: '', espece: 'chien', race: '', sexe: '', naissance: '', sterilise: null, puce: '', couleur: couleurLibre(), galerie: [], temperament: '', etiquettes: [], alimentation: {}, assurance: '', maitres: q.get('m') ? [q.get('m')] : [], sante: { veto: {}, allergies: '', traitements: [], vaccins: [], vermifuges: [] } }; });
  useEffect(() => { ecrireBrouillon(dk, a); }, [a]);
  const [col, setCol] = useState(false); const up = (p: any) => setA((x: any) => ({ ...x, ...p })); const us = (p: any) => up({ sante: { ...a.sante, ...p } });
  const [crop, setCrop] = useState<CropReq>(null); const [nouvelle, setNouvelle] = useState(''); const [gerer, setGerer] = useState(false); const [nouvMal, setNouvMal] = useState(''); const [gererMal, setGererMal] = useState(false);
  const photo = async (capture: boolean) => { try { const [f] = await pick('image/*', false, capture); if (!f) return; setCrop({ blob: await compress(f) }); } catch (e: any) { toast('Photo non chargée : ' + (e?.message || e)); } };
  const recadrer = async () => { const src = a.photoOrig || a.photo; const b = src && await getBlob(src); if (!b) return toast('Ajoute d’abord une photo.'); setCrop({ blob: b, origId: src, initial: a.photoOrig ? a.cadrage : undefined }); };
  const finCrop = async (b: Blob, c: Cadrage) => { const r = crop!; setCrop(null);
    try { const orig = r.origId || await putBlob(r.blob); const nid = await putBlob(b); const old = a.photo;
      const maj = (x: any) => ({ ...x, photo: nid, photoOrig: orig, cadrage: c, galerie: (x.galerie || []).includes(orig) ? x.galerie : [...(x.galerie || []), orig] });
      setA((x: any) => maj(x)); if (ex) { const cur = animal(ex.id); await put('animaux', maj(cur)); }
      if (old && old !== orig && !(a.galerie || []).includes(old)) await delBlob(old);
      toast(r.origId ? 'Photo recadrée' : 'Photo ajoutée'); } catch (e: any) { toast('Photo non enregistrée : ' + (e?.message || e)); } };
  const toutesEtiq = useMemo(() => [...new Set([...ETIQUETTES, ...etiquettesPerso(), ...(a.etiquettes || [])])], [a.etiquettes, all('etiquettes').length]);
  const creerEtiq = async () => { const n = nouvelle.trim().replace(/\s+/g, ' '); if (!n) return; const exist = toutesEtiq.find(e => e.toLowerCase() === n.toLowerCase());
    try { if (!exist) await put('etiquettes', { nom: n }); const nom = exist || n; setA((x: any) => ({ ...x, etiquettes: (x.etiquettes || []).includes(nom) ? x.etiquettes : [...(x.etiquettes || []), nom] })); setNouvelle(''); } catch (e: any) { toast(String(e?.message || e)); } };
  const mals: string[] = a.sante?.maladies || [];
  const toutesMal = useMemo(() => [...new Set([...MALADIES, ...maladiesPerso(), ...mals])], [mals.join('|'), all('maladies').length]);
  const creerMal = async () => { const n = nouvMal.trim().replace(/\s+/g, ' '); if (!n) return; const exist = toutesMal.find(e => e.toLowerCase() === n.toLowerCase());
    try { if (!exist) await put('maladies', { nom: n }); const nom = exist || n; setA((x: any) => { const cur: string[] = x.sante?.maladies || []; return { ...x, sante: { ...x.sante, maladies: cur.includes(nom) ? cur : [...cur, nom] } }; }); setNouvMal(''); } catch (e: any) { toast(String(e?.message || e)); } };
  const save = async () => {
    if (!a.nom.trim()) return toast('Le nom est obligatoire.'); if (!a.maitres.length) return toast('Choisis au moins un maître.');
    const ch = ex ? Object.keys(LABELS).filter(k => JSON.stringify(ex[k]) !== JSON.stringify(a[k])).map(k => LABELS[k]) : ['création de la fiche'];
    // Photos supprimées pendant que le formulaire (ou son brouillon) était ouvert : on ne les remet pas
    const ok = new Set(await blobIds()); const cur = ex && animal(ex.id); let fix: any = { galerie: (a.galerie || []).filter((p: string) => ok.has(p)) };
    if (a.photo && !ok.has(a.photo)) fix = { ...fix, photo: cur?.photo || fix.galerie[0], photoOrig: cur?.photoOrig, cadrage: cur?.cadrage };
    if (ex) fix.tarifs = cur?.tarifs; // le prix se règle ailleurs : un vieux brouillon ne doit pas l'effacer
    const s = await put('animaux', { ...a, ...fix, historique: [...(a.historique || []), ...(ch.length ? [{ date: new Date().toISOString(), champs: ch.join(', ') }] : [])] });
    oublierBrouillon(dk); toast('Fiche enregistrée'); go('animal/' + s.id);
  };
  const list = (k: 'traitements' | 'vaccins' | 'vermifuges', fields: [string, string, string?][]) => <>{(a.sante[k] || []).map((x: any, i: number) => <div key={i} className="card" style={{ marginBottom: 8, padding: 10 }}>
    <div className={fields.length === 3 ? 'g3' : 'g2'}>{fields.map(([f, l, t]) => <T key={f} label={l} type={t || 'text'} value={x[f]} onChange={(v: string) => us({ [k]: a.sante[k].map((y: any, j: number) => j === i ? { ...y, [f]: v } : y) })} />)}</div>
    <button className="lnk small" onClick={() => us({ [k]: a.sante[k].filter((_: any, j: number) => j !== i) })}>Retirer</button></div>)}
    <button className="btn sm ghost" onClick={() => us({ [k]: [...(a.sante[k] || []), {}] })}><Ic n="plus" s={16} />Ajouter</button></>;
  return <>
    <Top backTo title={ex ? `Modifier ${ex.nom}` : 'Nouvel animal'} />
    <div className="pad page" style={{ maxWidth: 760 }}>
      <div className="hero" style={{ marginBottom: 12 }}><AvaZoom a={a} s={84} /><div className="row"><button className="btn sm" onClick={() => photo(true)}><Ic n="cam" s={18} />Prendre une photo</button><button className="btn sm ghost" onClick={() => photo(false)}>Galerie</button>{a.photo && <button className="btn sm ghost" onClick={recadrer}><Ic n="edit" s={16} />Recadrer / zoomer</button>}</div></div>
      <T label="Nom *" value={a.nom} onChange={(v: string) => up({ nom: v })} />
      <div className="g2"><Sel label="Espèce" value={a.espece} onChange={v => { const r = lireRace(a.race, a.espece); up(r.mode === 'liste' && !racesDe(v).includes(r.race) ? { espece: v, race: '' } : { espece: v }); }} opts={ESPECES.map(e => [e[0], e[1]])} /><RaceField key={a.espece} espece={a.espece} value={a.race} onChange={v => up({ race: v })} /></div>
      <div className="g2"><Sel label="Sexe" value={a.sexe} onChange={v => up({ sexe: v })} opts={[['', '—'], ['Mâle', 'Mâle'], ['Femelle', 'Femelle']]} /><T label="Date de naissance" type="date" value={a.naissance} onChange={(v: string) => up({ naissance: v })} hint={a.naissance ? 'Âge : ' + age(a.naissance) : ''} /></div>
      <div className="g2"><Sel label="Stérilisé(e)" value={a.sterilise == null ? '' : a.sterilise ? '1' : '0'} onChange={v => up({ sterilise: v === '' ? null : v === '1' })} opts={[['', '—'], ['1', 'Oui'], ['0', 'Non']]} /><T label="N° de puce" value={a.puce} onChange={(v: string) => up({ puce: v })} inputMode="numeric" hint={a.puce ? 'Le code-barres est créé automatiquement.' : ''} /></div>
      <div className="g2"><T label="Date de castration" type="date" value={a.castration || ''} onChange={(v: string) => up(v && a.sterilise == null ? { castration: v, sterilise: true } : { castration: v })} hint="Facultatif." /></div>
      <div className="field"><span>Maître(s) *</span><div>{maitres().map(m => { const on = a.maitres.includes(m.id); return <button key={m.id} type="button" className={'tagc' + (on ? ' on' : '')} aria-pressed={on} onClick={() => up({ maitres: on ? a.maitres.filter((x: string) => x !== m.id) : [...a.maitres, m.id] })}>{nomMaitre(m)}</button>; })}
        <button type="button" className="tagc" onClick={() => go('maitre/new')}><Ic n="plus" s={16} />&nbsp;Nouveau maître</button></div></div>
      <div className="field"><span>Couleur dans l’agenda</span><button type="button" className="row" onClick={() => setCol(true)}><span className="chip" style={{ background: a.couleur, color: textOn(a.couleur), padding: '10px 16px' }}>{PALETTE.find(p => p[1] === a.couleur?.toUpperCase())?.[0] || a.couleur}</span><span className="lnk">Changer</span></button>
        {prochesDe(a.couleur, ex?.id).length > 0 && <small className="hint" style={{ color: 'var(--attt)' }}>⚠ proche de {prochesDe(a.couleur, ex?.id).map(p => p.nom).join(', ')}</small>}</div>
      <T label="Tempérament" type="textarea" value={a.temperament} onChange={(v: string) => up({ temperament: v })} />
      <div className="field"><span>Étiquettes</span><div>{toutesEtiq.map(e => { const on = (a.etiquettes || []).includes(e); return <button key={e} type="button" className={'tagc' + (on ? ' on' : '')} aria-pressed={on} onClick={() => up({ etiquettes: on ? a.etiquettes.filter((x: string) => x !== e) : [...(a.etiquettes || []), e] })}>{e}</button>; })}</div>
        <div className="row" style={{ marginTop: 4 }}><input placeholder="Nouvelle étiquette (ex. gourmand, voleur)" value={nouvelle} onChange={e => setNouvelle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); creerEtiq(); } }} aria-label="Nouvelle étiquette" style={{ flex: 1, minWidth: 180, minHeight: 44, border: '1.5px solid var(--bord)', borderRadius: 12, padding: '0 10px' }} />
          <button type="button" className="btn sm" onClick={creerEtiq}><Ic n="plus" s={16} />Créer</button>{etiquettesPerso().length > 0 && <button type="button" className="lnk small" onClick={() => setGerer(true)}>Gérer mes étiquettes</button>}</div></div>
      <T label="Assurance (compagnie, n° de contrat)" value={a.assurance} onChange={(v: string) => up({ assurance: v })} />
      <div className="sec" id="sante">Santé</div>
      <div className="g2"><T label="Vétérinaire" value={a.sante.veto?.nom} onChange={(v: string) => us({ veto: { ...a.sante.veto, nom: v } })} /><T label="Téléphone du vétérinaire" type="tel" value={a.sante.veto?.tel} onChange={(v: string) => us({ veto: { ...a.sante.veto, tel: v } })} /></div>
      <T label="Adresse du vétérinaire" value={a.sante.veto?.adresse} onChange={(v: string) => us({ veto: { ...a.sante.veto, adresse: v } })} />
      <div className="field"><span>Maladies</span><div>{toutesMal.map(e => { const on = mals.includes(e); return <button key={e} type="button" className={'tagc' + (on ? ' on' : '')} aria-pressed={on} onClick={() => us({ maladies: on ? mals.filter((x: string) => x !== e) : [...mals, e] })}>{e}</button>; })}</div>
        <div className="row" style={{ marginTop: 4 }}><input placeholder="Autre maladie (à écrire)" value={nouvMal} onChange={e => setNouvMal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); creerMal(); } }} aria-label="Autre maladie" style={{ flex: 1, minWidth: 180, minHeight: 44, border: '1.5px solid var(--bord)', borderRadius: 12, padding: '0 10px' }} />
          <button type="button" className="btn sm" onClick={creerMal}><Ic n="plus" s={16} />Ajouter</button>{maladiesPerso().length > 0 && <button type="button" className="lnk small" onClick={() => setGererMal(true)}>Gérer mes maladies</button>}</div></div>
      <T label="Remarques sur les maladies (suivi, symptômes…)" type="textarea" value={a.sante.maladiesNote} onChange={(v: string) => us({ maladiesNote: v })} />
      <T label="Allergies" value={a.sante.allergies} onChange={(v: string) => us({ allergies: v })} />
      <div className="field"><span>Traitements</span>{list('traitements', [['med', 'Médicament'], ['dose', 'Dose'], ['horaires', 'Horaires (ex. 8:00 20:00)']])}</div>
      <div className="g2"><T label="Croquettes / marque" value={a.alimentation?.marque} onChange={(v: string) => up({ alimentation: { ...a.alimentation, marque: v } })} /><T label="Quantité" value={a.alimentation?.quantite} onChange={(v: string) => up({ alimentation: { ...a.alimentation, quantite: v } })} /></div>
      <div className="g2"><T label="Horaires des repas" value={a.alimentation?.horaires} onChange={(v: string) => up({ alimentation: { ...a.alimentation, horaires: v } })} /><T label="Interdits" value={a.alimentation?.interdits} onChange={(v: string) => up({ alimentation: { ...a.alimentation, interdits: v } })} /></div>
      <div className="field"><span>Vaccins</span>{list('vaccins', [['nom', 'Vaccin'], ['date', 'Fait le', 'date'], ['echeance', 'Échéance', 'date']])}</div>
      <div className="field"><span>Vermifuges</span>{list('vermifuges', [['nom', 'Produit'], ['date', 'Fait le', 'date'], ['echeance', 'Échéance', 'date']])}</div>
      <div className="field"><span>Carnet de vaccination (photo)</span><div className="row">{a.sante.carnet && <Img id={a.sante.carnet} className="big-photo" />}<button className="btn sm ghost" onClick={async () => { const [f] = await pick('image/*', false, true); if (f) us({ carnet: await putBlob(await compress(f)) }); }}><Ic n="cam" s={18} />Photographier le carnet</button></div></div>
      <div className="row end" style={{ marginTop: 16 }}><button className="btn ghost" onClick={() => { oublierBrouillon(dk); back(); }}>Annuler</button><button className="btn" onClick={save}><Ic n="check" s={20} />Enregistrer</button></div>
    </div>
    {col && <Sheet title="Choix de la couleur" onClose={() => setCol(false)}><p className="small muted" style={{ marginTop: 0 }}>Les couleurs barrées sont déjà prises. La première libre est proposée par défaut.</p><ColorPicker value={a.couleur} selfId={ex?.id} onChange={c => up({ couleur: c })} />
      <button className="btn block" style={{ marginTop: 14 }} onClick={() => setCol(false)}>Valider</button></Sheet>}
    {crop && <Recadrage blob={crop.blob} initial={crop.initial} onCancel={() => setCrop(null)} onDone={finCrop} ok={crop.origId ? 'Valider' : 'Utiliser cette photo'} />}
    {gerer && <Sheet title="Mes étiquettes" onClose={() => setGerer(false)}><p className="small muted" style={{ marginTop: 0 }}>Supprimer une étiquette la retire de la liste ; les fiches qui l’ont déjà la gardent.</p>
      {all('etiquettes').sort((x: any, y: any) => x.nom.localeCompare(y.nom, 'fr')).map((e: any) => <div key={e.id} className="rel"><span className="tagc on">{e.nom}</span><span className="b" />
        <button className="ib" aria-label={'Supprimer ' + e.nom} onClick={async () => { try { await del('etiquettes', e.id); } catch (er: any) { toast(String(er?.message || er)); } }}><Ic n="x" s={18} /></button></div>)}
      <button className="btn block" style={{ marginTop: 12 }} onClick={() => setGerer(false)}>Fermer</button></Sheet>}
    {gererMal && <Sheet title="Mes maladies" onClose={() => setGererMal(false)}><p className="small muted" style={{ marginTop: 0 }}>Supprimer une maladie la retire de la liste ; les fiches qui l’ont déjà la gardent.</p>
      {all('maladies').sort((x: any, y: any) => x.nom.localeCompare(y.nom, 'fr')).map((e: any) => <div key={e.id} className="rel"><span className="tagc on">{e.nom}</span><span className="b" />
        <button className="ib" aria-label={'Supprimer ' + e.nom} onClick={async () => { try { await del('maladies', e.id); } catch (er: any) { toast(String(er?.message || er)); } }}><Ic n="x" s={18} /></button></div>)}
      <button className="btn block" style={{ marginTop: 12 }} onClick={() => setGererMal(false)}>Fermer</button></Sheet>}
  </>;
}
export function Urgence({ id }: { id: string }) {
  const a = animal(id); const s = settings(); const { toast } = useUI(); if (!a) return <Empty>Introuvable.</Empty>;
  const m = maitreDe(a); const sa = a.sante || {};
  const Call = ({ t, l }: { t?: string; l: string }) => t ? <a className="btn danger block" href={'tel:' + t} style={{ marginTop: 6 }}><Ic n="phone" s={20} />{l} · {t}</a> : null;
  return <>
    <Top backTo title={`Urgence · ${a.nom}`} actions={<button className="ib" aria-label="Exporter en PDF" onClick={async () => { const f = await (await import('../lib/pdf')).urgencePDF(a); await share({ title: f.name, files: [f] }); toast('PDF prêt'); }}><Ic n="download" /></button>} />
    <div className="pad stack page" style={{ maxWidth: 640 }}>
      <div className="hero"><AvaZoom a={a} s={120} /></div>
      <div className="card"><h2>{a.nom}</h2><div className="muted">{[a.espece, a.race, age(a.naissance)].filter(Boolean).join(' · ')}</div><Line k="Puce" v={a.puce || '—'} /><PuceCodeBarres puce={a.puce} nom={a.nom} /><Line k="Assurance" v={a.assurance || '—'} /></div>
      <div className="card" style={{ borderColor: 'var(--err)' }}><h3 style={{ color: 'var(--err)' }}><Ic n="alert" s={20} />Maladies, allergies et traitements</h3>{((sa.maladies || []).length > 0 || sa.maladiesNote) && <p style={{ margin: '0 0 6px' }}><b>Maladies :</b> {(sa.maladies || []).join(', ')}{sa.maladiesNote ? ((sa.maladies || []).length ? ' · ' : '') + sa.maladiesNote : ''}</p>}<p style={{ margin: '0 0 6px' }}><b>Allergies :</b> {sa.allergies || 'aucune connue'}</p>
        {(sa.traitements || []).map((t: any, i: number) => <div key={i}>• <b>{t.med}</b> {t.dose} {t.horaires}</div>)}{!(sa.traitements || []).length && <div className="muted">Aucun traitement</div>}</div>
      <div className="card"><h3>Appeler</h3><Call t={sa.veto?.tel} l={'Vétérinaire ' + (sa.veto?.nom || '')} /><Call t={m?.tels?.[0]} l={nomMaitre(m)} /><Call t={m?.urgence?.tel} l={'Urgence : ' + (m?.urgence?.nom || '')} />{autresContacts(m).map((c, i) => <Call key={i} t={c.tel} l={c.libelle || 'Autre contact'} />)}<Call t={s.clinique.tel} l={'Clinique de garde ' + (s.clinique.nom || '')} />
        {!sa.veto?.tel && !m?.tels?.[0] && <p className="muted small">Aucun numéro enregistré.</p>}{s.clinique.adresse && <p className="small muted">Clinique de garde : {s.clinique.adresse}</p>}</div>
    </div></>;
}
