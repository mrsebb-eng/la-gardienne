// Verrouillage de l'écran quand l'application reste en arrière-plan. Les fiches restent en mémoire : les rappels et la synchro continuent.
let ferme = false; const subs = new Set<() => void>();
export const estFerme = () => ferme;
export const subscribe = (l: () => void) => { subs.add(l); return () => { subs.delete(l); }; };
function regler(v: boolean) { ferme = v; document.documentElement.classList.toggle('ferme', v); subs.forEach(l => l()); } // la classe cache tout aussitôt, avant le prochain affichage
export const fermer = () => { if (!ferme) { (document.activeElement as any)?.blur?.(); regler(true); } };
export const ouvrir = () => regler(false);
export function surveiller(minutes: () => number) {
  let depuis = 0, t: any;
  const f = () => {
    clearTimeout(t); const d = Math.max(1, minutes()) * 6e4;
    if (document.visibilityState === 'hidden') { depuis = Date.now(); t = setTimeout(fermer, d); }
    else { if (depuis && Date.now() - depuis >= d) fermer(); depuis = 0; } // Android peut avoir gelé le minuteur
  };
  document.addEventListener('visibilitychange', f); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', f); };
}
