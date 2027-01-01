import { useState } from 'react';
import * as db from '../lib/db';
import { T, useUI } from '../ui/kit';
import { ThemeLogo } from '../ui/theme';
const force = (p: string) => { let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^\w]/.test(p)) s++; return s; };
export function Lock({ mode, onOpen }: { mode: 'new' | 'locked'; onOpen: () => void }) {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ok, setOk] = useState(false), [show, setShow] = useState(false);
  const { toast } = useUI(); const f = force(pw);
  const go = async (e: any) => {
    e.preventDefault(); setErr('');
    if (mode === 'new') {
      if (pw.length < 8) return setErr('8 caractères au minimum.'); if (pw !== pw2) return setErr('Les deux mots de passe ne correspondent pas.'); if (!ok) return setErr('Coche la case pour confirmer que tu as bien noté ton mot de passe.');
      setBusy(true); try { await db.createPassword(pw); } catch (x: any) { setErr(x.message); setBusy(false); return; } try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* */ } toast('Mot de passe créé. Bienvenue !'); onOpen();
    } else {
      setBusy(true); try { await db.unlock(pw); onOpen(); } catch (x: any) { setErr(x.message); setBusy(false); }
    }
  };
  return <form className="lock" onSubmit={go}>
    <ThemeLogo s={120} /><h1>La Gardienne de vos Compagnons</h1>
    <div className="card">
      <h2 style={{ fontSize: 20, marginBottom: 6 }}>{mode === 'new' ? 'Crée ton mot de passe' : 'Bon retour !'}</h2>
      <p className="muted small" style={{ marginTop: 0 }}>{mode === 'new' ? "Il protège toutes les données de l'application, qui restent uniquement sur cet appareil. Il sera demandé à chaque ouverture." : 'Entre ton mot de passe pour ouvrir l’application.'}</p>
      {mode === 'new' && <div className="warn err small" style={{ marginBottom: 10 }}><div><b>Tu avais déjà des fiches ici ?</b> Elles ne sont plus dans le stockage de cet appareil. Crée un mot de passe, puis récupère-les : Plus › Synchronisation (copie Google Drive) ou Plus › Sauvegarde, avec un fichier du dossier « Sauvegardes La Gardienne ».</div></div>}
      <T label="Mot de passe" type={show ? 'text' : 'password'} value={pw} onChange={setPw} autoFocus autoComplete={mode === 'new' ? 'new-password' : 'current-password'} />
      {mode === 'new' && <><div className="pwbar" aria-hidden="true"><i style={{ width: `${f * 20}%`, background: f < 2 ? 'var(--err)' : f < 4 ? 'var(--att)' : 'var(--ok)' }} /></div>
        <T label="Confirme le mot de passe" type={show ? 'text' : 'password'} value={pw2} onChange={setPw2} autoComplete="new-password" />
        <div className="warn" style={{ marginBottom: 10 }}>Si tu oublies ce mot de passe, les données sont irrécupérables : personne ne peut le réinitialiser. Seule une sauvegarde (avec son propre mot de passe) permet de repartir.</div>
        <label className="row small" style={{ marginBottom: 12 }}><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} style={{ width: 22, height: 22 }} /> J'ai noté mon mot de passe en lieu sûr</label></>}
      <label className="row small" style={{ marginBottom: 12 }}><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} style={{ width: 22, height: 22 }} /> Afficher le mot de passe</label>
      {err && <div className="warn err" role="alert" style={{ marginBottom: 10 }}>{err}</div>}
      {mode === 'new' && <p className="tiny muted" style={{ marginTop: 0 }}>Deuxième appareil (tablette) ? Crée ton mot de passe, puis va dans Plus › Synchronisation pour récupérer toutes tes données.</p>}
      <button className="btn block" disabled={busy}>{busy ? 'Un instant…' : mode === 'new' ? 'Créer et commencer' : 'Ouvrir'}</button>
    </div>
  </form>;
}
