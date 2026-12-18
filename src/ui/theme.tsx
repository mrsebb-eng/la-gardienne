import { useEffect, useState } from 'react';
import { get } from '../lib/db';
import { today, diffDays } from '../lib/dates';
import { periodeDuJour, img, PREFS_DEFAUT, memoriserPrefs, prefsLocales, type ThemePrefs, type Theme, type Periode } from '../lib/themes';
import { LOGODECO, LOGO_TRANSFORM } from '../lib/themeLogo';

// Avant le mot de passe, les réglages chiffrés ne sont pas lus : on prend alors la copie locale.
export const prefsThemes = (): ThemePrefs => { let st: any; try { st = get('settings', 'main'); } catch { st = null; } return st?.themes ? { ...PREFS_DEFAUT, ...st.themes } : prefsLocales(); };
/** Thème en cours aujourd'hui (null si aucun, ou si les thèmes sont coupés). */
export function useTheme(): (Periode & { theme: Theme }) | null { return periodeDuJour(today(), prefsThemes()); }

/** Couleurs du bandeau du haut (variable CSS) + copie locale des préférences pour l'écran de lancement. */
export function ThemeColors() {
  const p = useTheme(); const prefs = prefsThemes();
  useEffect(() => {
    memoriserPrefs(prefs);
    const r = document.documentElement.style;
    if (p) r.setProperty('--topbg', `linear-gradient(135deg,${p.theme.c1},${p.theme.c2})`); else r.removeProperty('--topbg');
  }, [p?.id, JSON.stringify(prefs)]);
  return null;
}

export const logoDecor = (id?: string | null) => id && LOGODECO[id] ? `<g transform="${LOGO_TRANSFORM}">${LOGODECO[id]()}</g>` : '';
/** Logo rond, décoré selon le thème du jour. */
export function ThemeLogo({ s = 40 }: { s?: number }) {
  const p = useTheme();
  return <svg className="logo" width={s} height={s} viewBox="3 20 1540 1540" role="img" aria-label="Logo La Gardienne de vos Compagnons" style={{ overflow: 'visible' }}>
    <use href="#logo" />{p && <g dangerouslySetInnerHTML={{ __html: logoDecor(p.id) }} />}
  </svg>;
}

/** Bande de décor sous le bandeau : animaux et objets du thème, sans recouvrir le texte. */
export function ThemeStrip() {
  const p = useTheme(); if (!p || prefsThemes().style === 'sobre') return null;
  const t = p.theme; const seq: [string, boolean][] = [];
  for (let i = 0; i < 9; i++) seq.push(i % 2 ? [t.deco[(i >> 1) % t.deco.length], false] : [t.masc[(i >> 1) % t.masc.length], true]);
  return <div className="tstrip" aria-hidden="true">{seq.map(([k, big], i) => <img key={i} className={big ? 'bg' : 'sm'} src={img(k)} alt="" />)}</div>;
}

/** Carte du thème sur l'accueil (masquable jusqu'au thème suivant). */
export function ThemeBanner() {
  const p = useTheme(); const key = p ? `gardienne-theme-vu-${p.id}-${p.debut}` : ''; const [vu, setVu] = useState(() => !!key && localStorage.getItem(key) === '1');
  useEffect(() => { setVu(!!key && localStorage.getItem(key) === '1'); }, [key]);
  if (!p || vu) return null; const t = p.theme; const reste = diffDays(today(), p.fin) + 1;
  return <div className="tbanner" style={{ background: `linear-gradient(135deg,${t.c1},${t.c2})` }}>
    <span className="tb-img">{t.masc.slice(0, 2).map(m => <img key={m} src={img(m)} alt="" />)}</span>
    <div className="grow"><b>{t.nom} · {reste > 1 ? `encore ${reste} jours` : 'dernier jour'}</b><small>{t.sous}</small></div>
    <button className="ib" aria-label="Masquer jusqu’au prochain thème" onClick={() => { localStorage.setItem(key, '1'); setVu(true); }}>✕</button>
  </div>;
}

/** Petit repère du thème dans une case de l'agenda. */
export function themeCase(j: string) { const p = periodeDuJour(j, prefsThemes()); return p ? p.theme : null; }
