import React, { useEffect, useState, useSyncExternalStore, createContext, useContext, useRef } from 'react';
import * as db from '../lib/db';
import { faceOf } from '../lib/store';
import { textOn } from '../lib/colors';
import { ThemeLogo } from './theme';

export const useData = () => useSyncExternalStore(db.subscribe, () => db.version);
// --- Router (hash) ---
const subs = new Set<() => void>();
window.addEventListener('hashchange', () => subs.forEach(s => s()));
export const useRoute = () => useSyncExternalStore(l => { subs.add(l); return () => subs.delete(l); }, () => location.hash.slice(2) || 'accueil');
export const go = (p: string) => { location.hash = '#/' + p; };
export const back = (fallback = 'accueil') => { if (history.length > 1) history.back(); else go(fallback); };
export const replace = (p: string) => { history.replaceState(null, '', '#/' + p); subs.forEach(s => s()); };
export const isWide = () => matchMedia('(min-width: 840px)').matches;
export function useWide() { const [w, s] = useState(isWide()); useEffect(() => { const m = matchMedia('(min-width: 840px)'); const f = () => s(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return w; }
// --- Icônes ---
const IC: Record<string, string> = {
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>', paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="9" r="2"/><path d="M8 17c0-3 2-5 4-5s4 2 4 5c0 2-2 3-4 2-2 1-4 0-4-2z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4 1.7 4.5 4.5"/>', doc: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5M9 12h7M9 16h7"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>', phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 006 6L16 13l5 2v4a2 2 0 01-2 2A17 17 0 013 5a2 2 0 012-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', map: '<path d="M12 21s-7-6-7-12a7 7 0 0114 0c0 6-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  cam: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>', check: '<path d="M5 12l5 5 9-10"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', euro: '<path d="M17 6a7 7 0 100 12M4 10h9M4 14h9"/>',
  car: '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7" cy="16.5" r="1.8"/><circle cx="17" cy="16.5" r="1.8"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  cloud: '<path d="M7 18a5 5 0 01-.5-10A6 6 0 0118 9a4.5 4.5 0 01-1 9z"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z"/>', sos: '<path d="M12 7v10M7 12h10"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>', note: '<path d="M5 3h14v18H5z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>', upload: '<path d="M12 20V9M7 14l5-5 5 5M4 4h16"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>', play: '<path d="M7 4l13 8-13 8z"/>',
  sign: '<path d="M3 17c3-6 5-6 6 0s3 0 5-3 3 0 4 2M3 21h18"/>', wait: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>', palette: '<path d="M12 3a9 9 0 100 18c1.5 0 2-1 2-2s-1-2 0-3 2-1 3-1a4 4 0 004-4c0-4.5-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.3"/><circle cx="10" cy="7" r="1.3"/><circle cx="15" cy="7.5" r="1.3"/>',
  tag: '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>', restore: '<path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.5M4 4v4h4"/>', msg: '<path d="M4 5h16v11H9l-5 4z"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>', home: '<path d="M3 11l9-8 9 8M5 9v12h14V9"/>', refresh: '<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>', wifi: '<path d="M2 8a15 15 0 0120 0M5 12a10 10 0 0114 0M8.5 15.5a5 5 0 017 0"/><circle cx="12" cy="19" r="1"/><path d="M3 3l18 18"/>',
  insta: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>', link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>',
};
export const Ic = ({ n, s = 22, c = '' }: { n: string; s?: number; c?: string }) =>
  <svg className={'ic ' + c} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: IC[n] || '' }} />;
export const Logo = ({ s = 40 }: { s?: number }) => <svg className="logo" width={s} height={s} role="img" aria-label="Logo La Gardienne de vos Compagnons"><use href="#logo" /></svg>;
export const Emoji = ({ id, s = 28 }: { id: string; s?: number }) => <svg width={s} height={s} aria-hidden="true"><use href={'#an-' + id} /></svg>;
export function useBlob(id?: string) { const [u, s] = useState(''); useEffect(() => { let ok = true; db.blobURL(id).then(x => ok && s(x)); return () => { ok = false; }; }, [id]); return u; }
export const Img = ({ id, alt = '', className = '' }: { id?: string; alt?: string; className?: string }) => { const u = useBlob(id); return u ? <img src={u} alt={alt} className={className} /> : null; };
export function Ava({ a, s = 44 }: { a: any; s?: number }) {
  const u = useBlob(a?.photo); const c = a?.couleur || '#576574';
  return <span className="ava" style={{ '--c': c, width: s, height: s } as any} aria-hidden="true">{u ? <img src={u} alt="" /> : <Emoji id={faceOf(a?.espece)} s={Math.round(s * .62)} />}</span>;
}
export const Dot = ({ c, s = 12 }: { c: string; s?: number }) => <i className="dot" style={{ background: c, width: s, height: s }} aria-hidden="true" />;
export const Chip = ({ a, icon }: { a: any; icon?: string }) => <span className="chip" style={{ background: a?.couleur, color: textOn(a?.couleur || '#576574') }}>{icon && <span>{icon}</span>}{a?.nom}</span>;
// --- Contexte UI (toast, confirmation, feuille) ---
type Confirm = { title: string; text?: string; ok?: string; danger?: boolean; resolve: (v: boolean) => void };
const UI = createContext<{ toast: (t: string) => void; confirm: (o: Omit<Confirm, 'resolve'>) => Promise<boolean> }>({ toast: () => { }, confirm: async () => true });
export const useUI = () => useContext(UI);
export function UIProvider({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState(''); const [c, setC] = useState<Confirm | null>(null); const tm = useRef<any>();
  const toast = (x: string) => { setT(x); clearTimeout(tm.current); tm.current = setTimeout(() => setT(''), 3200); };
  const confirm = (o: Omit<Confirm, 'resolve'>) => new Promise<boolean>(r => setC({ ...o, resolve: r }));
  return <UI.Provider value={{ toast, confirm }}>{children}
    <div className={'toast' + (t ? ' on' : '')} role="status" aria-live="polite">{t}</div>
    {c && <div className="scrim" onClick={() => { c.resolve(false); setC(null); }}><div className="dialog" role="alertdialog" aria-modal="true" onClick={e => e.stopPropagation()}>
      <h2>{c.title}</h2>{c.text && <p>{c.text}</p>}
      <div className="row end"><button className="btn ghost" onClick={() => { c.resolve(false); setC(null); }}>Annuler</button>
        <button className={'btn ' + (c.danger ? 'danger' : '')} onClick={() => { c.resolve(true); setC(null); }}>{c.ok || 'Confirmer'}</button></div></div></div>}
  </UI.Provider>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="scrim" onClick={onClose}><div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
    <div className="sheet-h"><h2>{title}</h2><button className="ib" aria-label="Fermer" onClick={onClose}><Ic n="x" /></button></div><div className="sheet-b">{children}</div></div></div>;
}
// --- En-tête ---
export function Top({ title, sub, backTo, actions }: { title: React.ReactNode; sub?: React.ReactNode; backTo?: string | true; actions?: React.ReactNode }) {
  return <header className="top">
    {backTo ? <button className="ib" aria-label="Retour" onClick={() => backTo === true ? back() : go(backTo)}><Ic n="back" /></button> : null}
    <button className="ib lg" aria-label="Accueil" onClick={() => go('accueil')}><ThemeLogo s={backTo ? 34 : 42} /></button>
    <div className="tt"><h1>{title}</h1>{sub && <small>{sub}</small>}</div>{actions}
  </header>;
}
// --- Champs ---
export const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) => <label className="field"><span>{label}</span>{children}{hint && <small className="hint">{hint}</small>}</label>;
export function T({ label, value, onChange, type = 'text', hint, ...p }: any) {
  return <Field label={label} hint={hint}>{type === 'textarea' ? <textarea value={value ?? ''} onChange={e => onChange(e.target.value)} rows={3} {...p} /> :
    <input type={type} value={value ?? ''} onChange={e => onChange(type === 'number' ? (e.target.value === '' ? null : +e.target.value) : e.target.value)} {...p} />}</Field>;
}
export const Sel = ({ label, value, onChange, opts, hint }: { label: string; value: any; onChange: (v: string) => void; opts: [string, string][]; hint?: string }) =>
  <Field label={label} hint={hint}><select value={value ?? ''} onChange={e => onChange(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>;
export const Toggle = ({ label, value, onChange, sub }: { label: string; value: boolean; onChange: (v: boolean) => void; sub?: string }) =>
  <label className="toggle"><span><b>{label}</b>{sub && <small>{sub}</small>}</span><input type="checkbox" role="switch" checked={!!value} onChange={e => onChange(e.target.checked)} /><i /></label>;
export const Seg = ({ value, onChange, opts, label }: { value: string; onChange: (v: string) => void; opts: [string, string][]; label: string }) =>
  <div className="seg" role="tablist" aria-label={label}>{opts.map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
export const Empty = ({ icon = 'paw', children }: { icon?: string; children: React.ReactNode }) => <div className="empty"><Ic n={icon} s={34} /><p>{children}</p></div>;
export const Fab = ({ onClick, label }: { onClick: () => void; label: string }) => <button className="fab" aria-label={label} onClick={onClick}><Ic n="plus" s={26} /></button>;
export const Badge = ({ k, children }: { k: string; children: React.ReactNode }) => <span className={'badge ' + k}>{children}</span>;
