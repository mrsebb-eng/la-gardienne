import { useEffect, useState } from 'react';
import * as db from '../lib/db';
import { faible, conseiller, REGLE } from '../lib/mdp';
import { T, useUI } from '../ui/kit';
import { ThemeLogo } from '../ui/theme';
const force = (p: string) => { let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^\w]/.test(p)) s++; return s; };
export function Lock({ mode, onOpen }: { mode: 'new' | 'locked'; onOpen: () => void }) {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ok, setOk] = useState(false), [show, setShow] = useState(false);
  const [code, setCode] = useState(''), [oubli, setOubli] = useState(false), [aCode, setACode] = useState(false);
  const { toast } = useUI(); const f = faible(pw) ? Math.min(1, force(pw)) : Math.max(4, force(pw)); const neuf = mode === 'new' || oubli;
  useEffect(() => { if (mode === 'locked') db.codePossible().then(setACode).catch(() => { }); }, []);
  const go = async (e: any) => {
    e.preventDefault(); setErr('');
    if (mode === 'new') {
      const r = faible(pw); if (r) return setErr(r); if (pw !== pw2) return setErr('Les deux mots de passe ne correspondent pas.'); if (!ok) return setErr('Coche la case pour confirmer que tu as bien noté ton mot de passe.');
      setBusy(true); try { await db.createPassword(pw); } catch (x: any) { setErr(x.message); setBusy(false); return; } try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* */ } toast('Mot de passe créé. Bienvenue !'); location.hash = '#/code'; onOpen();
    } else if (oubli) {
      const r = faible(pw); if (r) return setErr(r); if (pw !== pw2) return setErr('Les deux mots de passe ne correspondent pas.');
      setBusy(true); try { await db.ouvrirAvecCode(code, pw); toast('Nouveau mot de passe enregistré'); onOpen(); } catch (x: any) { setErr(x.message); setBusy(false); }
    } else {
      setBusy(true); try { await db.unlock(pw); conseiller(faible(pw)); onOpen(); } catch (x: any) { setErr(x.message); setBusy(false); }
    }
  };
  return <form className="lock" onSubmit={go}>
    <ThemeLogo s={120} /><h1>La Gardienne de vos Compagnons</h1>
    <div className="card">
      <h2 style={{ fontSize: 20, marginBottom: 6 }}>{mode === 'new' ? 'Crée ton mot de passe' : oubli ? 'Mot de passe oublié' : 'Bon retour !'}</h2>
      <p className="muted small" style={{ marginTop: 0 }}>{mode === 'new' ? "Il protège toutes les données de l'application, qui restent uniquement sur cet appareil. Il sera demandé à chaque ouverture." : oubli ? 'Entre ton code de récupération, puis choisis un nouveau mot de passe. Tes fiches ne changent pas.' : 'Entre ton mot de passe pour ouvrir l’application.'}</p>
      {mode === 'new' && <div className="warn err small" style={{ marginBottom: 10 }}><div><b>Tu avais déjà des fiches ici ?</b> Elles ne sont plus dans le stockage de cet appareil. Crée un mot de passe, puis récupère-les : Plus › Synchronisation (copie Google Drive) ou Plus › Sauvegarde, avec un fichier du dossier « Sauvegardes La Gardienne ».</div></div>}
      {oubli && <T label="Code de récupération" value={code} onChange={setCode} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" />}
      <T label={oubli ? 'Nouveau mot de passe' : 'Mot de passe'} hint={neuf ? REGLE : undefined} type={show ? 'text' : 'password'} value={pw} onChange={setPw} autoFocus autoComplete={neuf ? 'new-password' : 'current-password'} />
      {neuf && <><div className="pwbar" aria-hidden="true"><i style={{ width: `${f * 20}%`, background: f < 2 ? 'var(--err)' : f < 4 ? 'var(--att)' : 'var(--ok)' }} /></div>
        <T label="Confirme le mot de passe" type={show ? 'text' : 'password'} value={pw2} onChange={setPw2} autoComplete="new-password" />
        {mode === 'new' && <><div className="warn" style={{ marginBottom: 10 }}>Personne ne peut réinitialiser ce mot de passe à ta place. Juste après, l’application te propose un code de récupération à garder sur papier.</div>
        <label className="row small" style={{ marginBottom: 12 }}><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} style={{ width: 22, height: 22 }} /> J'ai noté mon mot de passe en lieu sûr</label></>}</>}
      <label className="row small" style={{ marginBottom: 12 }}><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} style={{ width: 22, height: 22 }} /> Afficher le mot de passe</label>
      {err && <div className="warn err" role="alert" style={{ marginBottom: 10 }}>{err}</div>}
      {mode === 'new' && <p className="tiny muted" style={{ marginTop: 0 }}>Deuxième appareil (tablette) ? Crée ton mot de passe, puis va dans Plus › Synchronisation pour récupérer toutes tes données.</p>}
      <button className="btn block" disabled={busy}>{busy ? 'Un instant…' : mode === 'new' ? 'Créer et commencer' : 'Ouvrir'}</button>
      {mode === 'locked' && aCode && <button type="button" className="lnk small" style={{ marginTop: 12 }} onClick={() => { setOubli(!oubli); setErr(''); setPw(''); setPw2(''); }}>{oubli ? 'Revenir au mot de passe' : 'Mot de passe oublié ?'}</button>}
    </div>
  </form>;
}
