// Fusion de deux états (cet appareil / Google Drive) : enregistrement par enregistrement, le plus récent gagne.
// Une suppression est une « pierre tombale » horodatée : elle gagne si elle est plus récente que la dernière modification.
export type Recs = Record<string, Record<string, any>>;
export type Snap = { recs: Recs; tomb: Record<string, string> };
export const TOMB_MAX_JOURS = 400;

const stamp = (r: any) => (r && typeof r.updated === 'string' ? r.updated : '');
const later = (a: any, b: any) => { // départage stable si même horodatage
  const sa = stamp(a), sb = stamp(b); if (sa !== sb) return sa > sb ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
};

export function merge(a: Snap, b: Snap, now = new Date()): Snap {
  const recs: Recs = {}; const tomb: Record<string, string> = {};
  const keys = new Set<string>();
  for (const s of [a, b]) { for (const c in s.recs) for (const id in s.recs[c]) keys.add(`${c}/${id}`); for (const k in s.tomb) keys.add(k); }
  for (const k of keys) {
    const i = k.indexOf('/'); const c = k.slice(0, i), id = k.slice(i + 1);
    const ra = a.recs[c]?.[id], rb = b.recs[c]?.[id];
    const r = ra && rb ? later(ra, rb) : ra || rb;
    const ta = a.tomb[k] || '', tb = b.tomb[k] || ''; const t = ta > tb ? ta : tb;
    if (t && (!r || t >= stamp(r))) tomb[k] = t;
    else if (r) (recs[c] ||= {})[id] = r;
  }
  const limite = new Date(now.getTime() - TOMB_MAX_JOURS * 864e5).toISOString();
  for (const k in tomb) if (tomb[k] < limite) delete tomb[k];
  return { recs, tomb };
}

// Ce qu'il faut changer sur cet appareil pour arriver à l'état fusionné
export function diff(local: Snap, merged: Snap) {
  const put: [string, any][] = []; const del: [string, string][] = [];
  for (const c in merged.recs) for (const id in merged.recs[c]) { const m = merged.recs[c][id], l = local.recs[c]?.[id]; if (!l || JSON.stringify(l) !== JSON.stringify(m)) put.push([c, m]); }
  for (const c in local.recs) for (const id in local.recs[c]) if (!merged.recs[c]?.[id]) del.push([c, id]);
  return { put, del };
}

// Comparaison indépendante de l'ordre des clés
const canon = (o: any): any => Array.isArray(o) ? o.map(canon) : o && typeof o === 'object' ? Object.keys(o).sort().reduce((x: any, k) => { x[k] = canon(o[k]); return x; }, {}) : o;
export const same = (a: Snap, b: Snap) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
