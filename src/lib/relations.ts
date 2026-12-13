// Liens (famille, inséparables…) et ententes (bien / neutre / mal) entre animaux.
// Ils sont enregistrés des deux côtés (sur chaque fiche) pour rester cohérents avec la synchronisation.
import { get, put, all } from './db';
export const LIENS: [string, string][] = [['famille', 'Même famille'], ['inseparables', 'Inséparables'], ['foyer', 'Même foyer'], ['autre', 'Autre lien']];
export const ENTENTES: [string, string, string][] = [['bien', 'S’entend bien', '😊'], ['neutre', 'Neutre', '😐'], ['mal', 'Ne s’entend pas', '⚠️']];
export type Lien = { id: string; type: string; note?: string };
export type Entente = { n: 'bien' | 'neutre' | 'mal'; note?: string };
const existe = (id: string) => !!get('animaux', id);
export const liensDe = (a: any): Lien[] => (a?.liens || []).filter((l: Lien) => l?.id && l.id !== a.id && existe(l.id));
export const ententesDe = (a: any): [string, Entente][] => Object.entries((a?.ententes || {}) as Record<string, Entente>).filter(([id, e]) => id !== a.id && e?.n && existe(id));
const hist = (a: any, champs: string) => [...(a.historique || []), { date: new Date().toISOString(), champs }];
const nom = (id: string) => get('animaux', id)?.nom || '';
export async function setLien(aId: string, bId: string, type: string | null, note = '') {
  if (aId === bId) return;
  for (const [x, y] of [[aId, bId], [bId, aId]]) {
    const a = get('animaux', x); if (!a) continue;
    const autres = (a.liens || []).filter((l: Lien) => l.id !== y);
    await put('animaux', { ...a, liens: type ? [...autres, { id: y, type, ...(note ? { note } : {}) }] : autres, historique: hist(a, (type ? 'lien avec ' : 'lien retiré avec ') + nom(y)) });
  }
}
export async function setEntente(aId: string, bId: string, n: Entente['n'] | null, note = '') {
  if (aId === bId) return;
  for (const [x, y] of [[aId, bId], [bId, aId]]) {
    const a = get('animaux', x); if (!a) continue;
    const e = { ...(a.ententes || {}) }; if (n) e[y] = { n, ...(note ? { note } : {}) }; else delete e[y];
    await put('animaux', { ...a, ententes: e, historique: hist(a, (n ? 'entente avec ' : 'entente retirée avec ') + nom(y)) });
  }
}
/** Vrai si l'un des deux a noté qu'ils ne s'entendent pas. */
export const malEntente = (x: string, y: string) => get('animaux', x)?.ententes?.[y]?.n === 'mal' || get('animaux', y)?.ententes?.[x]?.n === 'mal';
/** Paires d'animaux qui ne s'entendent pas parmi une liste (au moins un des deux dans « parmi » si donné). */
export function conflits(ids: string[], parmi?: string[]): [string, string][] {
  const u = [...new Set(ids)]; const out: [string, string][] = [];
  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) {
    if (parmi && !parmi.includes(u[i]) && !parmi.includes(u[j])) continue;
    if (malEntente(u[i], u[j])) out.push([u[i], u[j]]);
  }
  return out;
}
/** Range les animaux liés l'un à côté de l'autre en gardant l'ordre de tri pour le premier de chaque groupe. */
export function grouperLies<T extends { id: string }>(list: T[]): { a: T; groupe: number; premier: boolean; dernier: boolean }[] {
  const byId = new Map(list.map(a => [a.id, a])); const vu = new Set<string>(); const out: { a: T; groupe: number; premier: boolean; dernier: boolean }[] = []; let g = 0;
  const voisins = (id: string) => { const a: any = byId.get(id); const s = new Set<string>(liensDe(a).map(l => l.id));
    for (const b of list) if ((b as any).liens?.some((l: Lien) => l.id === id)) s.add(b.id); return [...s].filter(x => byId.has(x)); };
  for (const a of list) {
    if (vu.has(a.id)) continue; const comp: string[] = []; const file = [a.id]; vu.add(a.id);
    while (file.length) { const x = file.shift()!; comp.push(x); for (const y of voisins(x)) if (!vu.has(y)) { vu.add(y); file.push(y); } }
    const ordre = [comp[0], ...list.filter(b => comp.includes(b.id) && b.id !== comp[0]).map(b => b.id)];
    const grp = ordre.length > 1 ? ++g : 0;
    ordre.forEach((id, i) => out.push({ a: byId.get(id)!, groupe: grp, premier: i === 0, dernier: i === ordre.length - 1 }));
  }
  return out;
}
/** Étiquettes personnalisées (collection synchronisée). */
export const etiquettesPerso = () => all('etiquettes').map((e: any) => e.nom as string).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'));
export const maladiesPerso = () => all('maladies').map((e: any) => e.nom as string).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'));
