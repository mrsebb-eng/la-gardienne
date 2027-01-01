import { useEffect, useState } from 'react';
import * as db from './lib/db';
import { settings, ensureDefaults, archiveAttentes } from './lib/store';
import { tick } from './lib/notifs';
import { Splash } from './ui/Splash';
import { ThemeLogo, ThemeColors } from './ui/theme';
import { Visionneuse } from './ui/photo';
import { UIProvider, useRoute, go, Ic, Logo, useUI, useData, useWide } from './ui/kit';
import { Lock } from './screens/Lock';
import { Accueil } from './screens/Accueil';
import { Agenda } from './screens/Agenda';
import { ResaForm, ResaDetail, Attente, AttenteForm } from './screens/Resas';
import { Animaux, AnimalFiche, AnimalForm, Urgence } from './screens/Animaux';
import { Maitres, MaitreFiche, MaitreForm, Contrat } from './screens/Maitres';
import { JournalForm } from './screens/Journal';
import { Decomptes, DecompteForm, DecompteView, Modele, Tarifs } from './screens/Decomptes';
import { Compta, ComptaAnnee, PaiementForm, DepenseForm, Impayes, Km } from './screens/Compta';
import { Stats } from './screens/Stats';
import { Videos, VideoDetail, Instagram } from './screens/Videos';
import { Plus, Themes, Rappels, Parametres, Types, Sauvegarde, Synchro, SyncBandeau } from './screens/Reglages';
import { Verrou, CodeRecup, Actions } from './screens/Securite';
import { surveiller } from './lib/verrou';
import { demarrer as demarrerSync } from './lib/sync';
import { copier as copierDossier } from './lib/dossier';
import { preload as preloadGoogle } from './lib/google';

const NAV: [string, string, string, string[]][] = [
  ['agenda', 'cal', 'Agenda', ['agenda', 'resa', 'attente']], ['animaux', 'paw', 'Animaux', ['animaux', 'animal', 'urgence', 'journal']],
  ['maitres', 'users', 'Maîtres', ['maitres', 'maitre', 'contrat']], ['decomptes', 'doc', 'Décomptes', ['decomptes', 'decompte', 'modele', 'tarifs']],
  ['plus', 'dots', 'Plus', ['plus', 'compta', 'paiement', 'depense', 'impayes', 'km', 'stats', 'videos', 'video', 'instagram', 'rappels', 'themes', 'parametres', 'types', 'sauvegarde', 'sync', 'code', 'actions']],
];
function Routes() {
  useData(); const route = useRoute(); const wide = useWide();
  const [path, qs] = route.split('?'); const s = path.split('/'); const q = new URLSearchParams(qs || ''); const id = s[1];
  const R: Record<string, () => JSX.Element> = {
    accueil: () => <Accueil />, agenda: () => <Agenda q={q} />,
    resa: () => id === 'new' ? <ResaForm q={q} /> : s[2] === 'edit' ? <ResaForm id={id} q={q} /> : <ResaDetail id={id} />,
    attente: () => id === 'new' ? <AttenteForm q={q} /> : id ? <AttenteForm id={id} q={q} /> : <Attente />,
    animaux: () => <Animaux />,
    animal: () => id === 'new' ? <AnimalForm q={q} /> : s[2] === 'edit' ? <AnimalForm id={id} q={q} /> : wide ? <div className="split"><div className="col"><Animaux sel={id} /></div><div><AnimalFiche id={id} tab={q.get('tab') || 'infos'} /></div></div> : <AnimalFiche id={id} tab={q.get('tab') || 'infos'} />,
    urgence: () => <Urgence id={id} />,
    maitres: () => <Maitres />,
    maitre: () => id === 'new' ? <MaitreForm q={q} /> : s[2] === 'edit' ? <MaitreForm id={id} q={q} /> : wide ? <div className="split"><div className="col"><Maitres sel={id} /></div><div><MaitreFiche id={id} /></div></div> : <MaitreFiche id={id} />,
    contrat: () => <Contrat mid={id} />, journal: () => <JournalForm id={id === 'new' ? undefined : id} q={q} />,
    decomptes: () => <Decomptes />, decompte: () => id === 'new' ? <DecompteForm q={q} /> : s[2] === 'edit' ? <DecompteForm id={id} q={q} /> : <DecompteView id={id} />,
    modele: () => <Modele />, tarifs: () => <Tarifs />,
    compta: () => id === 'annee' ? <ComptaAnnee q={q} /> : <Compta q={q} />, paiement: () => <PaiementForm id={id === 'new' ? undefined : id} q={q} />,
    depense: () => <DepenseForm id={id === 'new' ? undefined : id} />, impayes: () => <Impayes />, km: () => <Km />, stats: () => <Stats />,
    videos: () => <Videos />, video: () => <VideoDetail id={id} />, instagram: () => <Instagram q={q} />,
    plus: () => <Plus />, themes: () => <Themes />, rappels: () => <Rappels q={q} />, parametres: () => <Parametres />, types: () => <Types />, sauvegarde: () => <Sauvegarde />, sync: () => <Synchro />, code: () => <CodeRecup />, actions: () => <Actions />,
  };
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  const page = (R[s[0]] || R.accueil)();
  const active = NAV.find(n => n[3].includes(s[0]))?.[0];
  return <div className="shell">
    <nav className="nav" aria-label="Navigation principale">
      <button className="navlogo" aria-label="Accueil" onClick={() => go('accueil')}><ThemeLogo s={52} /></button>
      {NAV.map(([k, i, l]) => <button key={k} className={active === k ? 'on' : ''} aria-current={active === k ? 'page' : undefined} onClick={() => go(k)}><Ic n={i} /><span>{l}</span></button>)}
    </nav>
    <main className="main">{db.memoire && <div className="offline" style={{ background: 'var(--info)' }}>Aperçu : ce navigateur ne conserve pas les données. Installe l’application pour l’utiliser pour de vrai.</div>}{db.readonly && <div className="offline" style={{ background: 'var(--info)' }}>Appareil en lecture seule : les données ont été transférées sur un autre appareil.</div>}
      {db.ecritureRatee && <div className="warn err" style={{ borderRadius: 0, justifyContent: 'center' }} role="alert"><Ic n="alert" s={18} />Ta dernière modification n’est pas enregistrée. Libère de la place sur le téléphone, puis recommence.</div>}
      {db.illisibles > 0 && <div className="warn err" style={{ borderRadius: 0, justifyContent: 'center' }} role="alert"><Ic n="alert" s={18} />{db.illisibles} élément{db.illisibles > 1 ? 's' : ''} impossible{db.illisibles > 1 ? 's' : ''} à lire. Le reste est intact.<button className="btn sm" onClick={() => go('sauvegarde')}>Restaurer</button></div>}
      <ChuteBandeau /><MajBandeau /><SyncBandeau /><Offline />{page}</main>
    <Visionneuse /><ThemeColors />
  </div>;
}
function MajBandeau() {
  const [v, s] = useState(false); useEffect(() => { import('./lib/swupdate').then(m => { s(m.nouvelleVersion()); m.onVersion(() => s(true)); }); }, []);
  if (!v) return null;
  return <div className="warn info" style={{ borderRadius: 0, justifyContent: 'center', alignItems: 'center' }} role="status"><Ic n="refresh" s={18} />Nouvelle version disponible (tes données sont conservées).
    <button className="btn sm" onClick={() => import('./lib/swupdate').then(m => m.appliquer())}>Mettre à jour</button></div>;
}
function Offline() { const [on, s] = useState(navigator.onLine); useEffect(() => { const f = () => s(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, []); return on ? null : <div className="offline" role="status">Hors connexion · tout fonctionne sauf les vidéos Instagram</div>; }
function Reminders() {
  const { toast } = useUI();
  useEffect(() => {
    const run = () => tick(r => toast('🔔 ' + r.texte)); run(); const t = setInterval(run, 30000);
    const v = () => document.visibilityState === 'visible' && run(); document.addEventListener('visibilitychange', v);
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'notif-action') import('./lib/notifs').then(m => m.setEtat(e.data.key, e.data.action === 'fait' ? 'fait' : 'reporte', e.data.action === 'r10' ? 10 : 60)); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    const refus = (e: PromiseRejectionEvent) => { if (e.reason instanceof db.LectureSeule) { e.preventDefault(); toast(e.reason.message); } }; addEventListener('unhandledrejection', refus); // bouton touché en lecture seule
    return () => { removeEventListener('unhandledrejection', refus); clearInterval(t); document.removeEventListener('visibilitychange', v); navigator.serviceWorker?.removeEventListener('message', onMsg); };
  }, []);
  return null;
}
// Beaucoup de fiches manquent par rapport à la dernière copie automatique
function ChuteBandeau() {
  const { toast, confirm } = useUI(); const c = db.chute; if (!c) return null;
  return <div className="warn err" style={{ borderRadius: 0, flexWrap: 'wrap' }} role="alert"><div style={{ flex: '1 1 100%' }}><b>Des fiches ont disparu.</b> Il y en avait {c.avant} dans ta dernière copie, il y en a {c.apres} maintenant.</div>
    <button className="btn sm" onClick={async () => { try { const n = await db.restaurer(await db.lireCopie(c.copie.id)); toast(`${n} éléments récupérés`); } catch (e: any) { toast(e.message); } }}>Récupérer</button>
    <button className="btn sm ghost" onClick={async () => { if (await confirm({ title: 'Ces suppressions sont voulues ?', text: 'Les prochaines copies automatiques partiront des fiches actuelles.', ok: 'Oui, c’est voulu' })) await db.copier('auto', true); }}>C’est normal</button></div>;
}
// Les fiches sont là mais la clé a disparu (et son double aussi) : ne jamais proposer une appli neuve sans prévenir
function SansCle({ onSauvegarde }: { onSauvegarde: () => void }) {
  const { confirm } = useUI();
  return <div className="lock"><ThemeLogo s={120} /><h1>La Gardienne de vos Compagnons</h1>
    <div className="card" role="alert"><h2 style={{ fontSize: 20, marginBottom: 6 }}>Tes fiches sont là, mais leur clé manque</h2>
      <p>L’application n’a rien effacé. <b>Ne la désinstalle pas</b> et n’efface pas les données de Chrome.</p>
      <p>Réessaie d’abord. Si le message revient, tu peux récupérer tes fiches depuis Google Drive ou un fichier de sauvegarde.</p>
      <button className="btn block" onClick={() => location.reload()}><Ic n="refresh" s={18} />Réessayer</button>
      <button className="btn ghost block" style={{ marginTop: 10 }} onClick={async () => { if (await confirm({ title: 'Repartir d’une sauvegarde ?', text: 'Tu vas créer un nouveau mot de passe, puis récupérer tes fiches depuis Google Drive ou un fichier. Sans l’un des deux, les fiches de cet appareil resteront illisibles.', ok: 'Continuer', danger: true })) onSauvegarde(); }}>Récupérer depuis une sauvegarde</button></div></div>;
}
function Panne() {
  return <div className="lock"><ThemeLogo s={120} /><h1>La Gardienne de vos Compagnons</h1>
    <div className="card" role="alert"><h2 style={{ fontSize: 20, marginBottom: 6 }}>Tes données ne répondent pas</h2>
      <p>Le téléphone n’arrive pas à les lire pour l’instant. L’application n’a rien effacé.</p>
      <p>Touche « Réessayer ». Si le message revient, libère un peu de place et redémarre le téléphone. <b>Ne désinstalle pas l’application</b> et n’efface pas les données de Chrome.</p>
      <button className="btn block" onClick={() => location.reload()}><Ic n="refresh" s={18} />Réessayer</button></div></div>;
}
export default function App() {
  const [boot, setBoot] = useState<'loading' | 'new' | 'locked' | 'panne' | 'cle'>('loading'); const [splash, setSplash] = useState(true); const [open, setOpen] = useState(false);
  useEffect(() => { db.canal?.addEventListener('message', () => location.reload()); /* mot de passe changé dans une autre fenêtre */ preloadGoogle(); Promise.all([db.hasPassword(), (document as any).fonts?.ready]).then(([h]) => setBoot(h ? 'locked' : 'new')).catch(e => setBoot(e instanceof db.CleManquante ? 'cle' : 'panne')) /* jamais « nouvelle appli » si la lecture échoue */; }, []);
  const unlocked = async () => { demarrerSync(); await ensureDefaults(); await archiveAttentes(); setOpen(true); surveiller(() => settings().verrouMin); db.demanderPersistance(); const copie = () => { if (document.visibilityState === 'visible') db.copier().catch(e => console.error('copie automatique', e)).then(copierDossier); }; copie(); document.addEventListener('visibilitychange', copie); if (location.hash.length < 3) location.hash = '#/accueil'; };
  return <UIProvider>
    {splash && <Splash ready={boot !== 'loading'} onDone={() => setSplash(false)} />}
    {boot !== 'loading' && (open ? <><Routes /><Reminders /><Verrou /></> : boot === 'panne' ? <Panne /> : boot === 'cle' ? <SansCle onSauvegarde={() => setBoot('new')} /> : <Lock mode={boot as 'new' | 'locked'} onOpen={unlocked} />)}
  </UIProvider>;
}
