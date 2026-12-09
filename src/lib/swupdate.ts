// Nouvelle version de l'application : proposée par un bandeau, appliquée sans toucher aux données (IndexedDB).
let apply: ((reload?: boolean) => Promise<void>) | null = null; let ready = false; const subs = new Set<() => void>();
export const nouvelleVersion = () => ready;
export const onVersion = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const appliquer = () => apply?.(true);
export function initSW() {
  import('virtual:pwa-register').then(({ registerSW }) => {
    apply = registerSW({ immediate: true, onNeedRefresh() { ready = true; subs.forEach(f => f()); },
      onRegisteredSW(_u, reg) { if (reg) setInterval(() => reg.update().catch(() => { }), 60 * 60 * 1000); } });
  }).catch(() => { });
}
