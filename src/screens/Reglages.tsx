import { useEffect, useState, useSyncExternalStore } from 'react';
import * as sync from '../lib/sync';
import * as gg from '../lib/google';
import * as dossier from '../lib/dossier';
import { Top, Ic, go, T, Sel, Toggle, Seg, useUI, Empty, Sheet, Badge } from '../ui/kit';
import { appareil, nommerAppareil, APPAREILS, aCode, all, get, put, del, changePassword, setReadonly, readonly, copies, lireCopie, restaurer, diagnostic, persistant, type Copie } from '../lib/db';
import { faible, REGLE } from '../lib/mdp';
import { fermer } from '../lib/verrou';
import { settings, saveSettings, types, typeOf, animaux, DEFAULT_RULES } from '../lib/store';
import { computeRappels, setEtat } from '../lib/notifs';
import { today, addDays, fr, frLong, VACANCES } from '../lib/dates';
import { exportBackup, readBackup, importBackup, resume } from '../lib/backup';
import { share, download, pick, partageAnnule } from '../lib/files';
import { MajButton } from './Accueil';
import { igConnected } from '../lib/instagram';
import { THEMES, periodesPerso, periodes, periodeDuJour, img, clePerso, theme as themeDe, type ThemeId, type ThemePrefs, type Periode } from '../lib/themes';
import { prefsThemes } from '../ui/theme';
const M: [string, string, string, string][] = [
  ['compta', 'euro', 'Comptabilité', 'Encaissé, dépenses, solde du mois'], ['impayes', 'alert', 'Impayés', 'Acomptes et soldes en retard'], ['km', 'car', 'Kilométrage', 'Déplacements et promenades'], ['stats', 'chart', 'Rapports et statistiques', 'Revenus, occupation, meilleurs clients, export PDF / Excel'],
  ['videos', 'video', 'Vidéos pub', 'Tes vidéos et Reels Instagram'], ['attente', 'wait', 'Liste d’attente', 'Demandes à placer'], ['rappels', 'bell', 'Rappels et notifications', 'Du jour, à venir, programmés'],
  ['tarifs', 'euro', 'Tarifs', 'Prix et tranches horaires'], ['modele', 'doc', 'Modèle de décompte', 'Coordonnées, IBAN, mentions'], ['types', 'list', 'Types de prestation', 'Icônes et libellés'],
  ['themes', 'palette', 'Thèmes de l’année', 'Décor de Noël, Halloween, Pâques, saisons…'], ['parametres', 'gear', 'Paramètres', 'Agenda, seuils, clinique, mot de passe'], ['sync', 'refresh', 'Synchronisation', 'Mêmes données sur téléphone et tablette (Google Drive)'], ['sauvegarde', 'cloud', 'Sauvegarde, export et import', 'Fichier chiffré, changer d’appareil'],
  ['code', 'doc', 'Code de récupération', 'Pour ouvrir l’application si tu oublies le mot de passe'], ['actions', 'list', 'Journal des actions', 'Suppressions, imports, exports, mots de passe'],
];
export function Plus() {
  return <><Top title="Plus" />
    <div className="pad stack page" style={{ maxWidth: 760 }}><div className="list">{M.map(([k, i, l, s]) => <button key={k} className="item" onClick={() => go(k)}><span className="ava" style={{ '--c': 'var(--we)', width: 42, height: 42, color: 'var(--vert)', boxShadow: 'none' } as any}><Ic n={i} /></span><div className="b"><b>{l}</b><small>{s}</small></div><Ic n="right" s={18} /></button>)}</div>
      <button className="btn ghost block" onClick={fermer}>Verrouiller maintenant</button>
      <MajButton /><p className="tiny muted" style={{ textAlign: 'center' }}>La Gardienne de vos Compagnons · version 1.16.0 · données chiffrées, stockées sur cet appareil (et dans ton Google Drive si la synchronisation est activée).<br />Illustrations d’animaux : Fluent Emoji (Microsoft, licence MIT).</p></div></>;
}
const EVTS: [string, string][] = [['arrivee', 'Arrivée'], ['depart', 'Départ'], ['creneau', 'Début de promenade, déplacement ou rencontre'], ['acompte', 'Échéance d’acompte'], ['vaccin', 'Vaccin / vermifuge'], ['medicament', 'Médicament']];
function RuleEditor({ r, onClose }: { r: any; onClose: () => void }) {
  const [x, setX] = useState<any>(r); const up = (p: any) => setX((y: any) => ({ ...y, ...p })); const { toast } = useUI();
  return <Sheet title={r.id ? 'Modifier la règle' : 'Nouvelle règle'} onClose={onClose}>
    <Sel label="Événement" value={x.evenement} onChange={v => up({ evenement: v })} opts={EVTS} />
    <Seg label="Moment" value={x.moment} onChange={v => up({ moment: v })} opts={[['avant', 'Avant'], ['moment', 'Au moment'], ['apres', 'Après']]} />
    {x.moment !== 'moment' && <div className="g2" style={{ marginTop: 12 }}><T label="Délai" type="number" value={x.delai} onChange={(v: any) => up({ delai: v })} /><Sel label="Unité" value={x.unite} onChange={v => up({ unite: v })} opts={[['min', 'minutes'], ['h', 'heures'], ['j', 'jours']]} /></div>}
    {x.unite === 'j' && <T label="À heure fixe (facultatif)" type="time" value={x.heureFixe} onChange={(v: string) => up({ heureFixe: v })} hint="Par exemple la veille à 18 h : 1 jour avant, heure fixe 18:00." />}
    <Sel label="Portée" value={x.portee} onChange={v => up({ portee: v, porteeVal: '' })} opts={[['toutes', 'Toutes les réservations'], ['type', 'Un type de prestation'], ['animal', 'Un animal']]} />
    {x.portee === 'type' && <Sel label="Type" value={x.porteeVal} onChange={v => up({ porteeVal: v })} opts={[['', '—'], ...types().map(t => [t.id, `${t.icon} ${t.label}`] as [string, string])]} />}
    {x.portee === 'animal' && <Sel label="Animal" value={x.porteeVal} onChange={v => up({ porteeVal: v })} opts={[['', '—'], ...animaux().map(a => [a.id, a.nom] as [string, string])]} />}
    <T label="Texte" value={x.texte} onChange={(v: string) => up({ texte: v })} hint="Mots remplacés automatiquement : {animal} {maitre} {heure} {date} {type}" />
    <Toggle label="Active" value={x.actif} onChange={v => up({ actif: v })} />
    <div className="row end" style={{ marginTop: 12 }}>{r.id && <button className="btn ghost" onClick={async () => { await del('rules', r.id); onClose(); }}>Supprimer</button>}<button className="btn" onClick={async () => { await put('rules', x); toast('Règle enregistrée'); onClose(); }}>Enregistrer</button></div>
  </Sheet>;
}
export function Rappels({ q }: { q: URLSearchParams }) {
  const [tab, setTab] = useState(q.get('tab') || 'jour'); const [ed, setEd] = useState<any>(null); const { toast } = useUI();
  const d = today(); const list = tab === 'jour' ? computeRappels(d, d) : computeRappels(addDays(d, 1), addDays(d, 30));
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return <><Top backTo title="Rappels et notifications" />
    <div className="pad stack page" style={{ maxWidth: 760 }}>
      <Seg label="Onglets" value={tab} onChange={setTab} opts={[['jour', 'Aujourd’hui'], ['avenir', 'À venir'], ['programmees', 'Programmées']]} />
      {perm !== 'granted' && <div className="warn"><Ic n="bell" s={18} /><div>Notifications du téléphone {perm === 'denied' ? 'refusées (à réactiver dans les réglages de Chrome)' : 'pas encore autorisées'}. {perm === 'default' && <button className="lnk" onClick={async () => { await Notification.requestPermission(); toast('Merci !'); }}>Autoriser</button>}</div></div>}
      <div className="warn info small">Les rappels s’affichent quand l’application est ouverte ou en arrière-plan. Les rappels application fermée sont suspendus pour le moment ; ceux du jour restent sur le tableau de bord.</div>
      {tab !== 'programmees' ? (list.length ? <div className="list">{list.map(r => <div key={r.key} className="item" style={{ opacity: r.etat === 'fait' ? .5 : 1 }}><div className="b"><b style={{ fontWeight: 600 }}>{r.texte}</b><small>{tab === 'avenir' ? frLong(r.at.toISOString().slice(0, 10)) + ' · ' : ''}{r.at.toTimeString().slice(0, 5)} {r.etat === 'fait' ? '· fait' : r.etat === 'reporte' ? '· reporté' : ''}</small></div>
        {r.etat !== 'fait' && <><button className="ib" style={{ color: 'var(--ok)' }} aria-label="Fait" onClick={() => setEtat(r.key, 'fait')}><Ic n="check" /></button><button className="btn sm ghost" onClick={() => setEtat(r.key, 'reporte', 10)}>10 min</button><button className="btn sm ghost" onClick={() => setEtat(r.key, 'reporte', 60)}>1 h</button></>}</div>)}</div> : <Empty icon="bell">Aucun rappel.</Empty>)
        : <><div className="list">{all('rules').map(r => <div key={r.id} className="item"><button className="b" style={{ textAlign: 'left' }} onClick={() => setEd(r)}><b>{EVTS.find(e => e[0] === r.evenement)?.[1]} · {r.moment === 'moment' ? 'au moment' : `${r.delai} ${{ min: 'min', h: 'h', j: 'j' }[r.unite as 'h']} ${r.moment === 'avant' ? 'avant' : 'après'}`}{r.heureFixe && r.unite === 'j' ? ` à ${r.heureFixe}` : ''}</b><small>{r.texte}</small></button>
          <label className="toggle" style={{ border: 0, minHeight: 0 }}><input type="checkbox" role="switch" aria-label="Active" checked={r.actif} onChange={e => put('rules', { ...r, actif: e.target.checked })} /><i /></label></div>)}</div>
          <div className="row"><button className="btn" onClick={() => setEd({ evenement: 'arrivee', moment: 'avant', delai: 2, unite: 'h', portee: 'toutes', texte: '{animal} : ', actif: true })}><Ic n="plus" s={18} />Nouvelle règle</button>
            <button className="btn ghost sm" onClick={async () => { for (const r of DEFAULT_RULES) if (!get('rules', r.id)) await put('rules', r); toast('Règles par défaut rétablies'); }}>Rétablir les règles par défaut</button></div></>}
    </div>{ed && <RuleEditor r={ed} onClose={() => setEd(null)} />}</>;
}
export function Parametres() {
  const [s, setS] = useState<any>(settings()); const { toast } = useUI(); const up = (p: any) => setS((x: any) => ({ ...x, ...p })); const [pw, setPw] = useState({ a: '', b: '', c: '' });
  useEffect(() => { if (location.hash.includes('#contrat')) document.getElementById('contrat')?.scrollIntoView(); }, []);
  return <><Top backTo title="Paramètres" />
    <div className="pad page" style={{ maxWidth: 720 }}>
      <div className="sec">Décompte</div><T label="Nom" value={s.nom} onChange={(v: string) => up({ nom: v })} /><T label="Adresse" value={s.adresse} onChange={(v: string) => up({ adresse: v })} /><T label="Code postal et ville" value={s.ville} onChange={(v: string) => up({ ville: v })} /><T label="IBAN" value={s.iban} onChange={(v: string) => up({ iban: v.toUpperCase() })} />
      <div className="sec">Agenda</div><Sel label="Vue par défaut" value={s.vueDefaut} onChange={v => up({ vueDefaut: v })} opts={[['mois', 'Mois'], ['semaine', 'Semaine'], ['jour', 'Jour']]} />
      <div className="g2"><T label="Alerte : animaux présents le même jour" type="number" min={1} value={s.seuilCapacite} onChange={(v: any) => up({ seuilCapacite: v || 4 })} hint="Valeur provisoire : 4 (à confirmer)" /><T label="Arrivées + départs max par jour" type="number" min={1} value={s.maxMouvements} onChange={(v: any) => up({ maxMouvements: v || 3 })} /></div>
      <button className="lnk small" onClick={() => go('tarifs')}>Tranches horaires d’arrivée et de départ › Tarifs</button>
      <div className="sec">Vacances scolaires (Fédération Wallonie-Bruxelles)</div>
      <div className="small muted">Intégrées jusqu’à l’été {VACANCES.at(-1)![1].slice(0, 4)}. Ajoute ici les périodes suivantes dès qu’elles sont publiées.</div>
      {(s.vacancesExtra || []).map((v: any, i: number) => <div key={i} className="g3"><T label="Du" type="date" value={v[0]} onChange={(x: string) => up({ vacancesExtra: s.vacancesExtra.map((y: any, k: number) => k === i ? [x, y[1], y[2]] : y) })} /><T label="Au" type="date" value={v[1]} onChange={(x: string) => up({ vacancesExtra: s.vacancesExtra.map((y: any, k: number) => k === i ? [y[0], x, y[2]] : y) })} /><T label="Nom" value={v[2]} onChange={(x: string) => up({ vacancesExtra: s.vacancesExtra.map((y: any, k: number) => k === i ? [y[0], y[1], x] : y) })} /></div>)}
      <button className="btn sm ghost" onClick={() => up({ vacancesExtra: [...(s.vacancesExtra || []), ['', '', 'Vacances']] })}><Ic n="plus" s={16} />Ajouter une période</button>
      <div className="sec">Rappels</div><T label="Rappel de sauvegarde tous les (jours)" type="number" value={s.sauvegardeJours} onChange={(v: any) => up({ sauvegardeJours: v || 7 })} />
      <Toggle label="Notifications discrètes" sub="Aucun nom d’animal ni de client sur l’écran verrouillé du téléphone" value={s.notifsDiscretes} onChange={v => up({ notifsDiscretes: v })} />
      <button className="lnk small" onClick={() => go('rappels?tab=programmees')}>Délais des rappels (veille, 1 h avant…) › Rappels programmés</button>
      <div className="sec">Clinique vétérinaire de garde</div><T label="Nom" value={s.clinique.nom} onChange={(v: string) => up({ clinique: { ...s.clinique, nom: v } })} /><div className="g2"><T label="Téléphone" type="tel" value={s.clinique.tel} onChange={(v: string) => up({ clinique: { ...s.clinique, tel: v } })} /><T label="Adresse" value={s.clinique.adresse} onChange={(v: string) => up({ clinique: { ...s.clinique, adresse: v } })} /></div>
      <div className="sec">RGPD</div><T label="Signaler les clients inactifs depuis (années)" type="number" value={s.rgpdAns} onChange={(v: any) => up({ rgpdAns: v || 3 })} />
      <div className="sec" id="contrat">Modèle de contrat et décharge</div><T label="Texte ({gardienne}, {maitre}, {animaux} sont remplacés)" type="textarea" value={s.contratModele} onChange={(v: string) => up({ contratModele: v })} rows={10} />
      <div className="sec">Verrouillage</div><Sel label="Redemander le mot de passe après" value={String(s.verrouMin)} onChange={v => up({ verrouMin: +v })} opts={[['1', '1 minute hors de l’application'], ['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes']]} hint="Une saisie en cours n’est pas perdue." />
      <div className="sec">Instagram</div><button className="btn sm ghost" onClick={() => go('instagram')}><Ic n="insta" s={16} />{igConnected() ? 'Connecté · gérer' : 'Connecter mon compte'}</button>
      <button className="btn block" style={{ margin: '18px 0' }} onClick={async () => { await saveSettings(s); toast('Paramètres enregistrés'); }}><Ic n="check" s={20} />Enregistrer les paramètres</button>
      <div className="sec">Cet appareil</div><Sel label="Nom dans le journal des actions" value={appareil} onChange={nommerAppareil} opts={APPAREILS.map(a => [a, a] as [string, string])} />
      <button className="lnk small" onClick={() => go('code')}>{aCode ? 'Refaire mon code de récupération' : 'Créer un code de récupération'}</button>
      <div className="sec">Changer le mot de passe</div><p className="small muted" style={{ marginTop: 0 }}>Il change sur cet appareil seulement. Les fichiers déjà enregistrés gardent l’ancien mot de passe.</p><T label="Mot de passe actuel" type="password" value={pw.a} onChange={(v: string) => setPw({ ...pw, a: v })} /><T label="Nouveau mot de passe" hint={REGLE} type="password" value={pw.b} onChange={(v: string) => setPw({ ...pw, b: v })} /><T label="Confirme" type="password" value={pw.c} onChange={(v: string) => setPw({ ...pw, c: v })} />
      <button className="btn ghost" onClick={async () => { const r = faible(pw.b); if (r) return toast(r); if (pw.b !== pw.c) return toast('Les mots de passe ne correspondent pas'); try { await changePassword(pw.a, pw.b); toast('Mot de passe changé'); setPw({ a: '', b: '', c: '' }); } catch (e: any) { toast(e.message); } }}>Changer</button>
    </div></>;
}
export function Types() {
  const [ed, setEd] = useState<any>(null); const { toast } = useUI();
  return <><Top backTo title="Types de prestation" />
    <div className="pad stack page" style={{ maxWidth: 720 }}><div className="list">{types().map(t => <button key={t.id} className="item" onClick={() => setEd(t)}><span style={{ fontSize: 28 }}>{t.icon}</span><div className="b"><b>{t.label}</b><small>{t.mode === 'jours' ? 'Plusieurs jours' : 'Créneau horaire'}{t.mouvements ? ' · compte dans les arrivées/départs' : ''}</small></div><Ic n="edit" s={18} /></button>)}</div>
      <button className="btn" onClick={() => setEd({ label: '', icon: '🐾', mode: 'creneau', mouvements: false, ordre: types().length + 1 })}><Ic n="plus" s={18} />Ajouter un type</button></div>
    {ed && <Sheet title={ed.id ? 'Modifier le type' : 'Nouveau type'} onClose={() => setEd(null)}>
      <div className="g2"><T label="Icône (emoji)" value={ed.icon} onChange={(v: string) => setEd({ ...ed, icon: v })} /><T label="Libellé" value={ed.label} onChange={(v: string) => setEd({ ...ed, label: v })} /></div>
      <Sel label="Dans l’agenda" value={ed.mode} onChange={v => setEd({ ...ed, mode: v })} opts={[['jours', 'Plusieurs jours (arrivée / départ)'], ['creneau', 'Créneau horaire']]} />
      <Toggle label="Compte dans les arrivées et départs du jour" value={ed.mouvements} onChange={v => setEd({ ...ed, mouvements: v })} />
      <div className="row end" style={{ marginTop: 12 }}>{ed.id && !['garde-chien', 'garde-chat'].includes(ed.id) && <button className="btn ghost" onClick={async () => { await put('types', { ...ed, archive: true }); setEd(null); }}>Retirer</button>}
        <button className="btn" onClick={async () => { if (!ed.label) return toast('Libellé obligatoire'); const t = await put('types', ed); if (!all('tarifs').some(x => x.typeId === t.id)) await put('tarifs', { typeId: t.id, semaine: null, weekend: null, ferie: null, unite: 'passage', effet: today() }); setEd(null); toast('Enregistré'); }}>Enregistrer</button></div></Sheet>}</>;
}
export function Sauvegarde() {
  const { toast, confirm } = useUI(); const s = settings(); const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(''); const [imp, setImp] = useState<{ f: File; pw: string } | null>(null); const [rempl, setRempl] = useState(false); const [cop, setCop] = useState<Copie[]>([]);
  const lireCopies = () => copies().then(setCop).catch(() => { }); useEffect(() => { lireCopies(); }, []);
  const dos = useSyncExternalStore(dossier.subscribe, dossier.getEtat); const sy = useSync(); useEffect(() => { dossier.copier(); }, []);
  const faire = async (txt: string, f: () => Promise<any>) => { setBusy(txt); try { await f(); } catch (e: any) { if (e?.name !== 'AbortError') toast(e.message); } setBusy(''); };
  const [diag, setDiag] = useState(''); const [anc, setAnc] = useState<sync.Ancienne[] | null>(null);
  const reprendre = async (lire: () => Promise<any>, tout: boolean) => {
    setBusy('Lecture de la copie…'); try { const d = await lire(); const k = (c: string) => Object.keys(d[c] || {}).length; const quoi = `${k('animaux')} animaux, ${k('maitres')} maîtres, ${k('resas')} réservations`;
      if (await confirm(tout ? { title: 'Revenir exactement à cette copie ?', text: `Elle contient ${quoi}. Ce qui a été ajouté ou modifié depuis sera perdu, aussi sur tes autres appareils.`, ok: 'Revenir', danger: true } : { title: 'Récupérer ce qui manque ?', text: `Cette copie contient ${quoi}. Les fiches absentes reviennent, les autres ne changent pas.`, ok: 'Récupérer' })) { const n = await restaurer(d, tout); toast(tout ? 'Copie restaurée' : `${n} éléments récupérés`); }
    } catch (e: any) { toast(e.message || 'Cette version ne peut pas être lue.'); } setBusy(''); lireCopies(); };
  const ligne = (k: string, date: string, n: any, note: string, lire: () => Promise<any>, taille = 0) => <div key={k} className="item" style={{ flexWrap: 'wrap' }}><div className="b"><b style={{ fontWeight: 600 }}>{new Date(date).toLocaleDateString('fr-BE', { dateStyle: 'medium' } as any)}{date.length > 10 ? ' ' + new Date(date).toTimeString().slice(0, 5) : ''}</b><small>{n ? `${n.animaux} animaux · ${n.maitres} maîtres · ${n.resas} réservations` : `Ancienne version gardée par Google${taille ? ` · ${Math.max(1, Math.round(taille / 1024))} Ko` : ''}`}{note}</small></div>
    <div className="row"><button className="btn sm" disabled={!!busy || readonly} onClick={() => reprendre(lire, false)}>Récupérer ce qui manque</button><button className="btn sm ghost" disabled={!!busy || readonly} onClick={() => reprendre(lire, true)}>Tout remettre</button></div></div>;
  useEffect(() => { if (location.hash.includes('import=1')) choose(); }, []);
  const exp = async () => { const r = faible(pw); if (r) return toast(r); if (pw !== pw2) return toast('Les mots de passe ne correspondent pas');
    setBusy('Préparation du fichier chiffré…'); try { const b = await exportBackup(pw); const f = new File([b], `Gardienne-sauvegarde-${today()}.gardienne`, { type: 'application/octet-stream' });
      if (!(await share({ title: f.name, files: [f] }))) download(f, f.name); if (partageAnnule) { toast('Partage annulé : aucune sauvegarde enregistrée'); setBusy(''); return; } await saveSettings({ derniereSauvegarde: new Date().toISOString() }); toast('Sauvegarde prête'); setPw(''); setPw2(''); } catch (e: any) { toast(e.message); } setBusy(''); };
  async function choose() { const [f] = await pick('.gardienne,application/octet-stream,*/*'); if (f) setImp({ f, pw: '' }); }
  const doImport = async () => { if (!imp) return; setBusy('Lecture du fichier…'); try { const j = await readBackup(imp.f, imp.pw); const r = resume(j);
      if (await confirm({ title: rempl ? 'Remplacer toutes les données ?' : 'Ajouter cette sauvegarde à tes données ?', text: `Sauvegarde du ${new Date(r.date).toLocaleString('fr-BE')} : ${r.animaux} animaux, ${r.maitres} maîtres, ${r.resas} réservations, ${r.photos ? r.photos + ' photos' : 'sans les photos'}. ${rempl ? 'Tout ce qui n’est pas dans ce fichier sera supprimé, aussi sur tes autres appareils synchronisés.' : 'Rien n’est supprimé : pour chaque fiche, la version la plus récente est gardée.'}`, ok: rempl ? 'Tout remplacer' : 'Ajouter', danger: rempl })) {
        setBusy('Import en cours…'); await setReadonly(false); await importBackup(j, rempl); toast('Import terminé'); setImp(null); go('accueil'); } } catch (e: any) { toast(e.message); } setBusy(''); };
  return <><Top backTo title="Sauvegarde, export et import" />
    <div className="pad stack page" style={{ maxWidth: 680 }}>
      <div className="card row sb"><div><b>Dernière sauvegarde</b><div className="small muted">{s.derniereSauvegarde ? new Date(s.derniereSauvegarde).toLocaleString('fr-BE', { dateStyle: 'long', timeStyle: 'short' }) : 'Jamais'}</div></div><Badge k={s.derniereSauvegarde ? 'ok' : 'err'}>{s.derniereSauvegarde ? 'OK' : 'À faire'}</Badge></div>
      <div className="card"><h3><Ic n="archive" s={20} />Dossier « {dossier.NOM} »</h3>
        <p className="small muted" style={{ marginTop: 0 }}>Une sauvegarde datée par jour, les 15 dernières gardées, sans les photos. Cherche « Sauvegardes La Gardienne » dans ton téléphone ou dans Google Drive pour la retrouver.</p>
        <div className="sec">Sur ce téléphone</div>
        {dos.statut === 'ok' ? (dos.fichiers.length ? <div className="list">{dos.fichiers.map(n => <div key={n} className="item"><div className="b"><b style={{ fontWeight: 600 }}>Sauvegarde du {fr(n.match(/\d{4}-\d\d-\d\d/)![0])}</b><small>Mot de passe de l’application</small></div><button className="btn sm" disabled={!!busy || readonly} onClick={() => faire('Ouverture…', async () => { setImp({ f: await dossier.ouvrir(n), pw: '' }); setTimeout(() => document.getElementById('import')?.scrollIntoView({ behavior: 'smooth' }), 50); })}>Remettre</button></div>)}</div> : <p className="small muted">Dossier prêt. La première sauvegarde se fera dès qu’il y aura des fiches.</p>)
          : dos.statut === 'aucun' ? (dossier.possible() ? <button className="btn block" disabled={!!busy} onClick={() => faire('Création du dossier…', dossier.choisir)}>Créer le dossier sur ce téléphone</button> : <p className="small muted">Ce navigateur ne permet pas de créer un dossier sur le téléphone. Utilise Google Drive ci-dessous.</p>)
          : <><div className="warn small">{dos.statut === 'permission' ? 'Android demande de redonner l’accès au dossier.' : 'Le dossier est introuvable ou inaccessible.'}</div><div className="row" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => faire('Accès au dossier…', dossier.autoriser)}>Redonner l’accès</button><button className="btn sm ghost" onClick={() => faire('Création du dossier…', dossier.choisir)}>Choisir un autre endroit</button></div></>}
        <div className="sec">Dans Google Drive</div>
        {sy.statut === 'off' ? <button className="btn ghost block" onClick={() => go('sync')}>Activer la synchronisation</button> : sy.dossier ? <a className="btn ghost block" href={`https://drive.google.com/drive/folders/${sy.dossier}`} target="_blank" rel="noopener"><Ic n="cloud" s={18} />Ouvrir le dossier</a> : <button className="btn ghost block" disabled={!!busy} onClick={() => faire('Connexion à Google…', sync.autoriserDossier)}><Ic n="cloud" s={18} />Créer ou retrouver le dossier dans Google Drive</button>}
        <p className="tiny muted" style={{ marginBottom: 0 }}>Pour remettre un fichier de Google Drive : « Choisir le fichier » ci-dessous, puis Drive. Il s’ouvre avec le mot de passe de synchronisation.</p></div>
      <div className="card"><h3><Ic n="upload" s={20} />Exporter une sauvegarde</h3><p className="small muted" style={{ marginTop: 0 }}>Un seul fichier contient tout (fiches, photos, réservations, décomptes, comptabilité), chiffré avec le mot de passe que tu choisis ici. Enregistre-le où tu veux : Google Drive, e-mail à toi-même, clé USB…</p>
        <T label="Mot de passe du fichier" hint={REGLE} type="password" value={pw} onChange={setPw} autoComplete="new-password" /><T label="Confirme" type="password" value={pw2} onChange={setPw2} autoComplete="new-password" />
        <div className="warn small" style={{ marginBottom: 10 }}>Sans ce mot de passe, le fichier ne pourra pas être ouvert.</div>
        <button className="btn block" disabled={!!busy} onClick={exp}><Ic n="download" s={18} />Exporter et partager</button></div>
      <div className="card" id="import"><h3><Ic n="restore" s={20} />Importer une sauvegarde</h3><p className="small muted" style={{ marginTop: 0 }}>Pour passer à un autre appareil ou mettre la tablette à jour. L’import complète tes données sans rien supprimer, sauf si tu choisis de tout remplacer.</p>
        {!imp ? <button className="btn ghost block" disabled={!!busy || readonly} onClick={choose}><Ic n="upload" s={18} />Choisir le fichier</button> : <>
          <div className="small"><b>{imp.f.name}</b> ({Math.round(imp.f.size / 1024)} Ko)</div><T label="Mot de passe du fichier" type="password" value={imp.pw} onChange={(v: string) => setImp({ ...imp, pw: v })} />
          <Toggle label="Tout remplacer" sub="Supprime ce qui n’est pas dans le fichier" value={rempl} onChange={setRempl} />
          <div className="row end"><button className="btn ghost" onClick={() => setImp(null)}>Annuler</button><button className="btn" disabled={!!busy} onClick={doImport}>Importer</button></div></>}</div>
      <div className="card"><h3><Ic n="clock" s={20} />Copies automatiques</h3><p className="small muted" style={{ marginTop: 0 }}>Une copie des fiches est faite chaque jour où tu ouvres l’application, sans les photos. Les 15 dernières sont gardées. Dès que 5 fiches disparaissent, l’application te prévient.</p>
        {cop.length ? <div className="list">{cop.map(c => ligne(c.id, c.date, c.n, c.motif === 'avant' ? ' · avant un changement' : '', () => lireCopie(c.id)))}</div> : <p className="small muted">Aucune copie pour l’instant.</p>}
        <div className="sec">Dans Google Drive</div><p className="small muted" style={{ marginTop: 0 }}>Même principe si la synchronisation est active : ces copies survivent à la perte du téléphone.</p>
        {anc ? (anc.length ? <div className="list">{anc.map(a => ligne(a.id + (a.rev || ''), a.date, a.n, '', () => sync.lireAncienne(a), a.taille))}</div> : <p className="small muted">Aucune ancienne version trouvée.</p>) : <button className="btn ghost block" disabled={!!busy} onClick={async () => { setBusy('Recherche dans Google Drive…'); try { setAnc(await sync.anciennes()); } catch (e: any) { toast(e.message); } setBusy(''); }}><Ic n="cloud" s={18} />Chercher dans Google Drive</button>}
        <p className="small" style={{ marginBottom: 0 }}>{persistant ? 'Protection contre le nettoyage automatique : active.' : 'Protection contre le nettoyage automatique : refusée par le navigateur. Installe l’application et autorise les notifications, puis rouvre-la.'}</p></div>
      <div className="card"><h3><Ic n="alert" s={20} />Diagnostic</h3><p className="small muted" style={{ marginTop: 0 }}>À envoyer si des fiches ont disparu. Il ne contient aucun nom.</p>
        {diag ? <><pre className="small" style={{ whiteSpace: 'pre-wrap', font: 'inherit', margin: '0 0 10px' }}>{diag}</pre><button className="btn sm ghost" onClick={() => share({ text: diag })}><Ic n="share" s={16} />Envoyer</button></> : <button className="btn ghost block" onClick={() => setDiag(diagnostic() + `\nDernière synchronisation : ${sync.getEtat().derniere ? new Date(sync.getEtat().derniere!).toLocaleString('fr-BE') : 'jamais'} (${sync.getEtat().statut})`)}>Afficher le diagnostic</button>}</div>
      <div className="card"><h3>Ancien appareil</h3><p className="small muted" style={{ marginTop: 0 }}>Après avoir importé tes données sur le nouvel appareil, passe celui-ci en lecture seule pour éviter de modifier deux versions.</p>
        <Toggle label="Cet appareil est en lecture seule" value={readonly} onChange={async v => { if (v && !(await confirm({ title: 'Passer en lecture seule ?', text: 'Tu pourras consulter les données mais plus les modifier (sauf en important une nouvelle sauvegarde).', ok: 'Lecture seule' }))) return; await setReadonly(v); }} /></div>
      {busy && <div className="warn info">{busy}</div>}
    </div></>;
}
export { typeOf, fr };

// --- Synchronisation Google Drive ---
export const useSync = () => useSyncExternalStore(sync.subscribe, sync.getEtat);
const quand = (d?: string) => d ? new Date(d).toLocaleString('fr-BE', { dateStyle: 'long', timeStyle: 'short' }) : 'Jamais';
const LIB: Record<string, [string, string]> = { ok: ['ok', 'À jour'], encours: ['info', 'En cours…'], auth: ['att', 'Reconnexion Google'], erreur: ['err', 'Erreur'], horsligne: ['mute', 'Hors connexion'], lecture: ['mute', 'En pause'], off: ['mute', 'Désactivée'], cle: ['att', 'Mot de passe à entrer'] };
export function Synchro() {
  const e = useSync(); const { toast, confirm } = useUI();
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [show, setShow] = useState(false), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const [cid, setCid] = useState(gg.clientId()), [tech, setTech] = useState(!gg.clientId());
  const on = e.statut !== 'off'; const [chg, setChg] = useState(false); const saisie = <>
        <T label={chg ? 'Nouveau mot de passe de synchronisation' : 'Mot de passe de synchronisation'} hint={e.statut === 'cle' ? undefined : REGLE} type={show ? 'text' : 'password'} value={pw} onChange={setPw} autoComplete="new-password" />
        <T label="Confirme" type={show ? 'text' : 'password'} value={pw2} onChange={setPw2} autoComplete="new-password" />
        <label className="row small" style={{ marginBottom: 12 }}><input type="checkbox" checked={show} onChange={x => setShow(x.target.checked)} style={{ width: 22, height: 22 }} /> Afficher le mot de passe</label></>;
  const changer = async () => { setErr(''); const r = faible(pw); if (r) return setErr(r); if (pw2 !== pw) return setErr('Les deux mots de passe ne correspondent pas.');
    try { await sync.changerCle(pw, setBusy); setPw(''); setPw2(''); setChg(false); toast('Nouveau mot de passe de synchronisation actif'); } catch (x: any) { setErr(x.message); } setBusy(''); };
  const connect = async () => {
    setErr(''); if (pw.length < 8) return setErr('8 caractères au minimum.'); if (pw2 !== pw) return setErr('Les deux mots de passe ne correspondent pas.');
    try { await sync.connecter(pw, setBusy); setPw(''); setPw2(''); toast('Synchronisation activée'); } catch (x: any) { setErr(x.message); }
    setBusy('');
  };
  const now = async () => { setErr(''); try { await sync.synchroniser({ force: true, interactif: true, onStep: setBusy }); toast('Synchronisation terminée'); } catch (x: any) { setErr(x.message); } setBusy(''); };
  const off = async () => { if (await confirm({ title: 'Arrêter la synchronisation sur cet appareil ?', text: 'Les données restent sur cet appareil et sur Google Drive. Les modifications ne seront plus partagées avec ton autre appareil.', ok: 'Déconnecter' })) { await sync.deconnecter(); toast('Synchronisation arrêtée sur cet appareil'); } };
  const [k, l] = LIB[e.statut] || LIB.off;
  return <><Top backTo title="Synchronisation" />
    <div className="pad stack page" style={{ maxWidth: 680 }}>
      <div className="card"><h3><Ic n="refresh" s={20} />Mêmes données sur le téléphone et la tablette</h3>
        <p className="small muted" style={{ marginTop: 0 }}>Les données (fiches, photos, réservations, décomptes, comptabilité) sont copiées dans un espace caché de <b>ton Google Drive</b>, réservé à l’application et chiffré : Google ne peut pas les lire. Chaque appareil connecté récupère automatiquement les modifications des autres : à l’ouverture, quelques secondes après chaque modification, au retour dans l’application, et dès que la connexion Internet revient.</p></div>
      {on ? <div className="card stack">
        <div className="row sb"><div><b>{e.email || 'Compte Google'}</b><div className="small muted">Dernière synchronisation : {quand(e.derniere)}</div></div><Badge k={k}>{l}</Badge></div>
        {e.attente && e.statut !== 'encours' && <div className="warn info small">Des modifications de cet appareil attendent d’être envoyées.</div>}
        {e.progres && <div className="small muted">{e.progres}</div>}
        {e.message && e.statut !== 'ok' && <div className={'warn small ' + (e.statut === 'erreur' ? 'err' : '')}>{e.message}</div>}
        {!!e.abimees && <div className="warn small">{e.abimees} photo{e.abimees > 1 ? 's' : ''} ou document{e.abimees > 1 ? 's' : ''} impossible{e.abimees > 1 ? 's' : ''} à lire. Tes fiches et les autres photos sont bien synchronisées.</div>}
        {e.statut === 'cle' && <div>{saisie}<button className="btn block" disabled={!!busy || readonly} onClick={connect}>Valider le nouveau mot de passe</button></div>}
        <button className="btn block" disabled={!!busy || readonly || e.statut === 'cle'} onClick={now}><Ic n="refresh" s={18} />Synchroniser maintenant</button>
        <button className="btn ghost block" disabled={!!busy} onClick={off}>Se déconnecter sur cet appareil</button>
      </div> : <div className="card">
        <h3>Activer sur cet appareil</h3>
        <ol className="small" style={{ paddingLeft: 20, marginTop: 0 }}>
          <li>Choisis un <b>mot de passe de synchronisation</b>. Sur ton deuxième appareil, il faudra entrer <b>exactement le même</b>.</li>
          <li>Touche « Se connecter à Google » et choisis ton compte Google. Si Google affiche « application non validée », touche <i>Continuer</i>.</li>
          <li>Le premier appareil envoie ses données ; le second les récupère toutes (les deux se complètent, rien n’est effacé).</li></ol>
        {saisie}
        <div className="warn small" style={{ marginBottom: 10 }}>Note-le bien : sans lui, un nouvel appareil ne pourra pas récupérer les données de Google Drive.</div>
        <button className="btn block" disabled={!!busy || !gg.clientId()} onClick={connect}><Ic n="cloud" s={18} />Se connecter à Google</button>
        {!gg.clientId() && <p className="tiny muted">L’identifiant Google de l’application n’est pas encore réglé (voir « Réglage technique » ci-dessous).</p>}
      </div>}
      {on && e.statut !== 'cle' && !readonly && <div className="card"><h3>Appareil perdu, ou nouveau mot de passe</h3>
        {!chg ? <><p className="small muted" style={{ marginTop: 0 }}>Un appareil perdu ne recevra plus rien de nouveau. Il garde ce qu’il avait déjà, protégé par le mot de passe de l’application.</p><button className="btn ghost block" disabled={!!busy} onClick={() => { setChg(true); setErr(''); }}>Changer le mot de passe de synchronisation</button></> : <>
          <ol className="small" style={{ paddingLeft: 20, marginTop: 0 }}><li>Si l’appareil est perdu ou volé, déconnecte-le d’abord de ton compte Google : <a href="https://myaccount.google.com/device-activity" target="_blank" rel="noopener">voir mes appareils</a>.</li><li>Choisis un nouveau mot de passe de synchronisation.</li><li>Entre ce nouveau mot de passe sur tes autres appareils.</li></ol>
          {saisie}<div className="row end"><button className="btn ghost" onClick={() => { setChg(false); setPw(''); setPw2(''); setErr(''); }}>Annuler</button><button className="btn" disabled={!!busy} onClick={changer}>Changer</button></div></>}</div>}
      {busy && <div className="warn info" role="status">{busy}</div>}
      {err && <div className="warn err" role="alert">{err}</div>}
      <div className="card"><button className="row sb" style={{ width: '100%', background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit' }} onClick={() => setTech(!tech)}><b>Réglage technique</b><span aria-hidden="true">{tech ? '▴' : '▾'}</span></button>
        {tech && <><p className="small muted">ID client OAuth de l’application (Google Cloud › Google Auth Platform › Clients). Il se termine par « .apps.googleusercontent.com ».</p>
          <T label="ID client Google" value={cid} onChange={setCid} />
          <button className="btn ghost sm" onClick={() => { gg.setClientId(cid); setCid(gg.clientId()); toast(cid.trim() ? 'ID client enregistré' : 'ID client par défaut rétabli'); }}>Enregistrer</button></>}</div>
    </div></>;
}
export function SyncBandeau() {
  const e = useSync(); const { confirm } = useUI(); const [b, setB] = useState(false);
  if (e.statut === 'cle') return <div className="warn err" style={{ borderRadius: 0, flexWrap: 'wrap' }} role="alert"><div style={{ flex: '1 1 100%' }}>{e.message}</div><button className="btn sm" onClick={() => go('sync')}>Entrer le mot de passe</button></div>;
  if (e.statut !== 'auth' && e.statut !== 'erreur') return null;
  const go2 = async () => { setB(true); try { await sync.synchroniser({ interactif: true }); } catch { /* message affiché */ } setB(false); };
  if (e.suppressions) return <div className="warn err" style={{ borderRadius: 0, flexWrap: 'wrap' }} role="alert"><div style={{ flex: '1 1 100%' }}>{e.message}</div>
    <button className="btn sm" disabled={b} onClick={async () => { setB(true); try { await sync.garderMesFiches(); } catch { /* message affiché */ } setB(false); }}>Garder mes fiches</button>
    <button className="btn sm ghost" disabled={b} onClick={async () => { if (!(await confirm({ title: 'Supprimer ces fiches ici aussi ?', text: 'Une copie est faite juste avant.', ok: 'Supprimer', danger: true }))) return; setB(true); try { await sync.synchroniser({ force: true, interactif: true, accepter: true }); } catch { /* message affiché */ } setB(false); }}>Accepter</button></div>;
  return <div className="warn info" style={{ borderRadius: 0, justifyContent: 'center', alignItems: 'center' }} role="status"><Ic n="refresh" s={18} />
    {e.statut === 'auth' ? 'Copie vers Google Drive en pause. Tes fiches restent sur cet appareil.' : 'Synchronisation en échec : ' + (e.message || '')}
    <button className="btn sm" disabled={b} onClick={go2}>Synchroniser</button></div>;
}
export function Themes() {
  const { toast } = useUI(); const p = prefsThemes(); const y = +today().slice(0, 4); const auj = periodeDuJour(today(), p);
  const save = async (x: Partial<ThemePrefs>) => { await saveSettings({ themes: { ...p, ...x } } as any); };
  // Les prochaines périodes, à partir d'aujourd'hui (sur 12 mois)
  const proch = [...periodesPerso(y - 1, p.perso), ...periodesPerso(y, p.perso), ...periodesPerso(y + 1, p.perso)].filter(x => x.fin >= today());
  const prochDe = (id: ThemeId) => proch.find(z => z.id === id);
  const quand = (id: ThemeId) => { const x = prochDe(id); return x ? `${frCourtTh(x.debut)} → ${frCourtTh(x.fin)}${x.perso ? ' (tes dates)' : ''}` : ''; };
  const [ed, setEd] = useState<{ cle: string; id: ThemeId; auto: Periode; debut: string; fin: string } | null>(null);
  const ouvrir = (id: ThemeId) => { const x = prochDe(id)!; const auto = [...periodes(y - 1), ...periodes(y), ...periodes(y + 1)].find(z => z.id === id && clePerso(z) === clePerso(x))!; setEd({ cle: clePerso(x), id, auto, debut: x.debut, fin: x.fin }); };
  return <><Top backTo title="Thèmes de l’année" sub="Décor de l’appli selon la période" />
    <div className="pad stack page" style={{ maxWidth: 720 }}>
      {auj ? <div className="tbanner" style={{ background: `linear-gradient(135deg,${auj.theme.c1},${auj.theme.c2})` }}><span className="tb-img">{auj.theme.masc.slice(0, 2).map(m => <img key={m} src={img(m)} alt="" />)}</span><div className="grow"><b>En ce moment : {auj.theme.nom}</b><small>Jusqu’au {frCourtTh(auj.fin)}</small></div></div>
        : <p className="small muted">Aucun thème en ce moment.</p>}
      <div className="card"><Toggle label="Thèmes automatiques" sub="Le décor change tout seul selon la date" value={p.actif} onChange={v => save({ actif: v })} /></div>
      <div className="sec">Style du décor</div>
      <Seg label="Style du décor" value={p.style} onChange={v => save({ style: v as any })} opts={[['complet', 'Complet (avec animaux)'], ['sobre', 'Sobre (couleurs seules)']]} />
      <div className="sec">Événements</div>
      <div className="card" style={{ paddingTop: 0, paddingBottom: 0 }}>{THEMES.map(t => <div key={t.id} className="row" style={{ gap: 10 }}><img className="timg" src={img(t.masc[0])} alt="" /><div className="grow">
        <Toggle label={t.nom} sub={`${quand(t.id)} · ${t.duree}`} value={!p.off.includes(t.id)} onChange={v => save({ off: v ? p.off.filter(x => x !== t.id) : [...p.off, t.id] })} /></div>
        <button className="ib" style={{ color: 'var(--vert)' }} aria-label={`Changer les dates : ${t.nom}`} onClick={() => ouvrir(t.id)}><Ic n="cal" s={20} /></button></div>)}</div>
      <p className="tiny muted">Touche le calendrier à droite d’un thème pour choisir toi-même ses dates. Sinon, elles sont calculées automatiquement chaque année.</p>
      {ed && <Sheet title={`Dates : ${themeDe(ed.id).nom}`} onClose={() => setEd(null)}>
        <p className="small muted">Dates automatiques : du {frCourtTh(ed.auto.debut)} au {frCourtTh(ed.auto.fin)} ; avec tes dates, le thème s’affiche tout seul entre les deux dates choisies.</p>
        <div className="g2"><T label="Du" type="date" value={ed.debut} onChange={(v: string) => setEd({ ...ed, debut: v })} /><T label="Au" type="date" value={ed.fin} onChange={(v: string) => setEd({ ...ed, fin: v })} /></div>
        <div className="row end" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
          <button className="btn ghost" onClick={async () => { const perso = { ...p.perso }; delete perso[ed.cle]; await save({ perso }); setEd(null); toast('Dates automatiques rétablies'); }}>Dates automatiques</button>
          <button className="btn" onClick={async () => { if (!ed.debut || !ed.fin || ed.debut > ed.fin) return toast('La date de fin doit suivre la date de début'); await save({ perso: { ...p.perso, [ed.cle]: { debut: ed.debut, fin: ed.fin } } }); setEd(null); toast('Dates enregistrées'); }}>Enregistrer</button></div>
      </Sheet>}
      <p className="tiny muted">Quand deux thèmes tombent les mêmes jours, le plus important gagne : Nouvel an, Noël, Halloween, Pâques, Carnaval, Grandes vacances, puis les saisons. Les couleurs des animaux, des week-ends et des jours fériés ne changent jamais.</p>
      <p className="tiny muted">L’icône de l’appli sur l’écran du téléphone reste le logo habituel : Android ne permet pas à une appli installée depuis Chrome de la changer toute seule.</p>
    </div></>;
}
const frCourtTh = (s: string) => { const [, m, d] = s.split('-'); return `${+d} ${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][+m - 1]}`; };
