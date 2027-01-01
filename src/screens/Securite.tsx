// Code de récupération, journal des actions et écran de verrouillage automatique
import { useEffect, useState, useSyncExternalStore } from 'react';
import * as db from '../lib/db';
import { faible, conseiller } from '../lib/mdp';
import * as verrou from '../lib/verrou';
import { Top, Ic, T, go, useUI, Empty } from '../ui/kit';
import { ThemeLogo } from '../ui/theme';
import { share, download, partageAnnule } from '../lib/files';

export function Verrou() {
  const ferme = useSyncExternalStore(verrou.subscribe, verrou.estFerme); const [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { setPw(''); setErr(''); }, [ferme]); if (!ferme) return null;
  const ouvrir = async (e: any) => { e.preventDefault(); setBusy(true); setErr(''); try { if (await db.verifier(pw)) { conseiller(faible(pw)); verrou.ouvrir(); } else setErr('Mot de passe incorrect'); } catch { setErr('Le téléphone n’arrive pas à lire les données. Réessaie.'); } setBusy(false); };
  return <div className="verrou" role="dialog" aria-modal="true" aria-label="Application verrouillée"><form className="lock" onSubmit={ouvrir}>
    <ThemeLogo s={120} /><h1>La Gardienne de vos Compagnons</h1>
    <div className="card"><h2 style={{ fontSize: 20, marginBottom: 6 }}>Application verrouillée</h2><p className="muted small" style={{ marginTop: 0 }}>Entre ton mot de passe pour reprendre où tu en étais.</p>
      <T label="Mot de passe" type="password" value={pw} onChange={setPw} autoFocus autoComplete="current-password" />
      {err && <div className="warn err" role="alert" style={{ marginBottom: 10 }}>{err}</div>}
      <button className="btn block" disabled={busy}>{busy ? 'Un instant…' : 'Ouvrir'}</button>
      {db.aCode && <button type="button" className="lnk small" style={{ marginTop: 12 }} onClick={() => location.reload()}>Mot de passe oublié ? Rouvrir avec le code de récupération (une saisie en cours sera perdue)</button>}</div></form></div>;
}

export function CodeRecup() {
  const { toast } = useUI(); const [pw, setPw] = useState(''), [code, setCode] = useState(''), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const creer = async (e: any) => { e.preventDefault(); setErr(''); setBusy(true); try { if (!(await db.verifier(pw))) setErr('Mot de passe incorrect'); else { setCode(await db.creerCode()); setPw(''); } } catch (x: any) { setErr(x.message); } setBusy(false); };
  const pdf = async () => { setBusy(true); try { const f = await (await import('../lib/pdf')).codePDF(code); if (!(await share({ title: f.name, files: [f] }))) download(f, f.name); if (!partageAnnule) toast('Document prêt. Imprime-le, puis range-le loin du téléphone.'); } catch (x: any) { toast(x.message); } setBusy(false); };
  return <><Top backTo title="Code de récupération" /><div className="pad stack page" style={{ maxWidth: 620 }}>
    {code ? <div className="card stack"><h3>Ton code de récupération</h3>
      <div className="code-recup" aria-label="Code de récupération">{code}</div>
      <p className="small" style={{ margin: 0 }}>Écris-le sur papier ou imprime-le, et garde-le chez toi, loin du téléphone. Il ne sera plus affiché. Toute personne qui a ce code et ton téléphone peut ouvrir tes fiches.</p>
      <button className="btn ghost block" disabled={busy} onClick={pdf}><Ic n="doc" s={18} />Imprimer ou enregistrer en PDF</button>
      <label className="row small"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} style={{ width: 22, height: 22 }} /> J’ai noté ce code en lieu sûr</label>
      <button className="btn block" disabled={!ok} onClick={() => go('accueil')}>Terminer</button></div>
    : <form className="card stack" onSubmit={creer}><h3>Si tu oublies ton mot de passe</h3>
      <p className="small" style={{ margin: 0 }}>Ce code ouvre l’application à la place du mot de passe, sur cet appareil seulement. Crée aussi un code sur ton autre appareil. Il ne remplace pas le mot de passe de synchronisation.</p>
      {db.aCode && <div className="warn small">Tu as déjà un code. En créer un nouveau rend l’ancien inutilisable.</div>}
      <T label="Ton mot de passe actuel" type="password" value={pw} onChange={setPw} autoComplete="current-password" />
      {err && <div className="warn err" role="alert">{err}</div>}
      <button className="btn block" disabled={busy || !pw}>{busy ? 'Un instant…' : db.aCode ? 'Créer un nouveau code' : 'Créer mon code'}</button>
      <button type="button" className="btn ghost block" onClick={() => go('accueil')}>Plus tard</button></form>}
  </div></>;
}

export function Actions() {
  const l = db.all('actions').sort((a, b) => b.updated.localeCompare(a.updated));
  return <><Top backTo title="Journal des actions" actions={l.length ? <button className="ib" aria-label="Partager le journal" onClick={() => share({ text: l.map(db.ligneAction).join('\n') })}><Ic n="share" /></button> : undefined} />
    <div className="pad stack page" style={{ maxWidth: 760 }}><p className="small muted" style={{ margin: 0 }}>Suppressions, imports, exports, changements de mot de passe et de synchronisation, sur tous tes appareils synchronisés. Gardé 12 mois, sans aucun nom.</p>
      {l.length ? <div className="list">{l.map(a => { const x = db.libelleAction(a); return <div key={a.id} className="item"><div className="b"><b>{x.titre}</b><small>{new Date(a.updated).toLocaleString('fr-BE', { dateStyle: 'medium', timeStyle: 'short' } as any)} · {a.appareil}{x.detail ? ' · ' + x.detail : ''}</small></div></div>; })}</div> : <Empty icon="list">Aucune action pour l’instant.</Empty>}</div></>;
}
