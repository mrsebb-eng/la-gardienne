import { useEffect, useState } from 'react';
import { Top, Ic, go, T, useUI, Empty, Sheet, Badge } from '../ui/kit';
import { all, get, put, del } from '../lib/db';
import { settings, saveSettings, animaux } from '../lib/store';
import { fr, today } from '../lib/dates';
import { igConnected, igConnect, igDisconnect, igConfigured } from '../lib/instagram';
import { share } from '../lib/files';
import { MajButton } from './Accueil';
export function Videos() {
  const [q, setQ] = useState(''); const [tag, setTag] = useState(''); const [add, setAdd] = useState(false); const [lien, setLien] = useState(''); const [leg, setLeg] = useState(''); const { toast } = useUI();
  const vids = all('videos').filter(v => (!q || (v.legende + ' ' + (v.tags || []).join(' ')).toLowerCase().includes(q.toLowerCase())) && (!tag || v.tags?.includes(tag))).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const tags = [...new Set(all('videos').flatMap(v => v.tags || []))];
  return <><Top backTo="plus" title="Vidéos pub" sub={igConnected() ? 'Instagram connecté · @' + (settings().instagram.compte || '') : 'Instagram non connecté'} actions={<button className="ib" aria-label="Connexion Instagram" onClick={() => go('instagram')}><Ic n="insta" /></button>} />
    <div className="pad stack page">
      {!igConnected() && <button className="warn info" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('instagram')}><Ic n="insta" />Connecte ton compte Instagram pour voir ici tes vidéos et Reels publiés.</button>}
      <MajButton />
      <div className="field" style={{ margin: 0 }}><input type="search" placeholder="Rechercher dans les légendes ou étiquettes…" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher une vidéo" /></div>
      {tags.length > 0 && <div>{tags.map(t => <button key={t} className={'tagc' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>)}</div>}
      {vids.length ? <div className="vgrid">{vids.map(v => <button key={v.id} className="vcard" onClick={() => go('video/' + v.id)}><div className="th" style={{ backgroundImage: v.thumb ? `url(${v.thumb})` : undefined }}>{!v.thumb && <Ic n="video" s={36} />}</div>
        <div className="c"><b>{v.type || 'Vidéo'}</b> · {fr(v.date)}{v.supprimee && <> <Badge k="err">Supprimée</Badge></>}<div className="muted" style={{ overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' } as any}>{v.legende}</div></div></button>)}</div> : <Empty icon="video">Aucune vidéo pour l’instant.</Empty>}
      <button className="btn ghost sm" onClick={() => setAdd(true)}><Ic n="link" s={16} />Ajouter une vidéo par lien</button>
    </div>
    {add && <Sheet title="Ajouter par lien" onClose={() => setAdd(false)}><p className="small muted" style={{ marginTop: 0 }}>Colle le lien de la vidéo (Instagram, Facebook, YouTube…). Rien n’est copié sur l’appareil.</p>
      <T label="Lien" type="url" value={lien} onChange={setLien} /><T label="Légende" value={leg} onChange={setLeg} />
      <button className="btn block" onClick={async () => { if (!/^https?:\/\//.test(lien)) return toast('Lien invalide'); await put('videos', { source: 'lien', type: 'Lien', lien, legende: leg, date: today(), tags: [] }); setAdd(false); setLien(''); setLeg(''); toast('Vidéo ajoutée'); }}>Ajouter</button></Sheet>}
  </>;
}
export function VideoDetail({ id }: { id: string }) {
  const v = get('videos', id); const { toast, confirm } = useUI(); const [t, setT] = useState(''); const [on, setOn] = useState(navigator.onLine); useEffect(() => { const f = () => setOn(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, []);
  if (!v) return <Empty>Introuvable.</Empty>;
  return <><Top backTo="videos" title={v.type || 'Vidéo'} sub={fr(v.date)} actions={<button className="ib" aria-label="Partager" onClick={() => share({ title: 'Vidéo', text: v.legende, ...(v.lien ? { url: v.lien } : {}) } as any)}><Ic n="share" /></button>} />
    <div className="pad stack page" style={{ maxWidth: 640 }}>
      {v.supprimee && <div className="warn err">Cette vidéo a été supprimée sur Instagram.</div>}
      {on && v.media && !v.supprimee ? <video src={v.media} poster={v.thumb} controls playsInline style={{ width: '100%', borderRadius: 18, background: '#000', maxHeight: '70vh' }} /> :
        <div className="vcard"><div className="th" style={{ backgroundImage: v.thumb ? `url(${v.thumb})` : undefined, aspectRatio: '9/12' }}>{!v.thumb && <Ic n="video" s={48} />}</div></div>}
      {!on && <div className="warn">Lecture impossible hors connexion.</div>}
      {on && !v.media && v.lien && <div className="small muted">Instagram ne fournit pas le fichier de cette vidéo (musique protégée ou lien externe).</div>}
      {v.lien && <a className="btn" href={v.lien} target="_blank" rel="noreferrer"><Ic n="insta" s={18} />Ouvrir dans {v.source === 'instagram' ? 'Instagram' : 'le navigateur'}</a>}
      <div className="card"><p style={{ whiteSpace: 'pre-wrap', marginTop: 0 }}>{v.legende || <span className="muted">Pas de légende</span>}</p></div>
      <div className="card"><h3><Ic n="tag" s={18} />Étiquettes</h3><div>{(v.tags || []).map((x: string) => <button key={x} className="tagc on" onClick={() => put('videos', { ...v, tags: v.tags.filter((y: string) => y !== x) })}>#{x} ✕</button>)}</div>
        <div className="row"><input list="vtags" className="grow" style={{ minHeight: 44, border: '1.5px solid var(--bord)', borderRadius: 12, padding: '0 10px' }} placeholder="Animal, thème…" value={t} onChange={e => setT(e.target.value)} /><datalist id="vtags">{animaux().map(a => <option key={a.id} value={a.nom} />)}</datalist>
          <button className="btn sm" onClick={() => { if (t.trim()) { put('videos', { ...v, tags: [...new Set([...(v.tags || []), t.trim()])] }); setT(''); } }}>Ajouter</button></div></div>
      {v.source !== 'instagram' && <button className="lnk small" onClick={async () => { if (await confirm({ title: 'Retirer cette vidéo ?', danger: true, ok: 'Retirer' })) { await del('videos', id); go('videos'); toast('Retirée'); } }}>Retirer de la liste</button>}
    </div></>;
}
export function Instagram({ q }: { q: URLSearchParams }) {
  const { toast, confirm } = useUI(); const ig: any = settings().instagram; const [svc, setSvc] = useState(ig.service || '');
  useEffect(() => { const s = q.get('session'); if (s) { saveSettings({ instagram: { ...ig, connecte: true, session: s, compte: q.get('compte') || '' } }).then(() => { toast('Instagram connecté'); history.replaceState(null, '', '#/videos'); dispatchEvent(new HashChangeEvent('hashchange')); }); } if (q.get('erreur')) toast('Connexion refusée : ' + q.get('erreur')); }, []);
  return <><Top backTo="videos" title="Connexion à Instagram" />
    <div className="pad stack page" style={{ maxWidth: 640 }}>
      <div className="card"><h3><Ic n="insta" s={22} />{igConnected() ? `Connecté : @${ig.compte}` : 'Ton compte Instagram'}</h3>
        <p className="small" style={{ marginTop: 0 }}>La connexion se fait sur la page officielle d’Instagram : l’application ne voit jamais ton mot de passe. Autorisation demandée : lecture de ton profil et de tes publications, rien d’autre. Les vidéos ne sont jamais copiées ; seules les miniatures sont gardées pour l’affichage hors connexion.</p>
        <p className="small muted">Compte professionnel requis (Créateur ou Entreprise). L’autorisation dure 60 jours et se renouvelle automatiquement.</p>
        {igConnected() ? <button className="btn ghost" onClick={async () => { if (await confirm({ title: 'Déconnecter Instagram ?', text: 'Les vidéos Instagram disparaissent de l’application.', ok: 'Déconnecter', danger: true })) { await igDisconnect(); toast('Instagram déconnecté'); } }}>Déconnecter</button>
          : <button className="btn" disabled={!igConfigured() || !navigator.onLine} onClick={igConnect}><Ic n="insta" s={18} />Connecter mon compte Instagram</button>}
        {!igConfigured() && <div className="warn" style={{ marginTop: 10 }}>Le service de connexion Instagram n’est pas encore installé. Il faut créer l’application Meta et mettre en ligne le petit service (voir la notice livrée avec l’application), puis coller son adresse ci-dessous.</div>}</div>
      <details className="card"><summary><b>Réglage technique</b></summary><T label="Adresse du service de connexion" value={svc} onChange={setSvc} placeholder="https://gardienne-instagram.exemple.workers.dev" />
        <button className="btn sm" onClick={async () => { await saveSettings({ instagram: { ...ig, service: svc.trim() } }); toast('Adresse enregistrée'); }}>Enregistrer</button></details>
    </div></>;
}
