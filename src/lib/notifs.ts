// Rappels calculés (jamais stockés en double) : règles programmables + notifications ponctuelles des réservations.
import { all, get, put } from './db';
import { settings, actives, animal, maitre, nomMaitre, typeOf, maitreDe } from './store';
import { addDays, dt, today, fr, heure, range } from './dates';
export type Rappel = { key: string; at: Date; texte: string; ev?: string; resaId?: string; animalId?: string; etat: 'a_venir' | 'du' | 'reporte' | 'fait' };
const ms = (n: number, u: string) => n * (u === 'min' ? 6e4 : u === 'h' ? 36e5 : 864e5);
function when(base: Date, rule: any) {
  if (rule.heureFixe && rule.unite === 'j') { const d = new Date(base.getTime() - (rule.moment === 'apres' ? -1 : rule.moment === 'avant' ? 1 : 0) * ms(rule.delai, 'j')); const [h, m] = rule.heureFixe.split(':'); d.setHours(+h, +m, 0, 0); return d; }
  const sign = rule.moment === 'avant' ? -1 : rule.moment === 'apres' ? 1 : 0;
  return new Date(base.getTime() + sign * ms(rule.delai || 0, rule.unite || 'h'));
}
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const inScope = (rule: any, r: any, aId?: string) => rule.portee === 'toutes' || !rule.portee || (rule.portee === 'type' && r?.typeId === rule.porteeVal) || (rule.portee === 'animal' && (aId === rule.porteeVal || r?.animaux?.includes(rule.porteeVal)));
export function computeRappels(from = addDays(today(), -2), to = addDays(today(), 30)): Rappel[] {
  const out: Rappel[] = []; const rules = all('rules').filter(r => r.actif); const st = (k: string) => get('notifState', k);
  const add = (key: string, at: Date, texte: string, extra: any = {}) => {
    const s = st(key); const day = at.toISOString().slice(0, 10);
    if (day < from || day > to) return;
    let a = at, etat: Rappel['etat'] = at.getTime() <= Date.now() ? 'du' : 'a_venir';
    if (s?.etat === 'fait') etat = 'fait'; else if (s?.etat === 'reporte') { a = new Date(s.jusqua); etat = a.getTime() <= Date.now() ? 'du' : 'reporte'; }
    out.push({ key, at: a, texte, etat, ...extra });
  };
  for (const r of actives()) {
    const t = typeOf(r.typeId); const noms = (r.animaux || []).map((id: string) => animal(id)?.nom || '?').join(', ') || '—';
    const m = maitre(r.maitreId) || maitreDe(animal(r.animaux?.[0])); const v = { animal: noms, maitre: nomMaitre(m), type: t.label.toLowerCase() };
    const evs: [string, string, string][] = t.mode === 'jours' ? [['arrivee', r.debut, r.hDebut], ['depart', r.fin || r.debut, r.hFin]] : [['creneau', r.debut, r.hDebut]];
    for (const [ev, d, h] of evs) for (const rule of rules) if (rule.evenement === ev && inScope(rule, r)) {
      const base = dt(d, h); add(`${rule.id}|${r.id}|${ev}`, when(base, rule), fill(rule.texte, { ...v, heure: heure(h), date: fr(d) }), { resaId: r.id, ev });
    }
    if (r.acompte?.montant && !r.acompte.recu && r.acompte.limite) for (const rule of rules) if (rule.evenement === 'acompte' && inScope(rule, r))
      add(`${rule.id}|${r.id}|acompte`, when(dt(r.acompte.limite, rule.heureFixe || '09:00'), { ...rule, heureFixe: null }), fill(rule.texte, { ...v, date: fr(r.acompte.limite) }), { resaId: r.id, ev: 'acompte' });
    for (const [i, n] of (r.notifs || []).entries()) {
      const days = n.chaqueJour ? range(r.debut, r.fin || r.debut) : [n.date || r.debut];
      for (const d of days) add(`p|${r.id}|${i}|${d}`, dt(d, n.heure || '09:00'), fill(n.texte || 'Rappel', { ...v }), { resaId: r.id });
    }
  }
  for (const a of all('animaux').filter(a => !a.archive)) {
    for (const [kind, list] of [['vaccin', a.sante?.vaccins], ['vermifuge', a.sante?.vermifuges]] as [string, any[]][])
      for (const [i, x] of (list || []).entries()) if (x.echeance) for (const rule of rules) if ((rule.evenement === kind || (rule.evenement === 'vaccin' && kind === 'vermifuge')) && inScope(rule, null, a.id))
        add(`${rule.id}|${a.id}|${kind}${i}|${x.echeance}`, when(dt(x.echeance, rule.heureFixe || '09:00'), rule), fill(rule.texte, { animal: a.nom, date: fr(x.echeance), maitre: nomMaitre(maitreDe(a)) }) + (x.nom ? ` (${x.nom})` : ''), { animalId: a.id, ev: 'vaccin' });
    for (const [i, tr] of (a.sante?.traitements || []).entries()) for (const rule of rules) if (rule.evenement === 'medicament' && inScope(rule, null, a.id)) {
      const present = actives().filter(r => r.animaux?.includes(a.id)); for (const r of present) for (const d of range(r.debut, r.fin || r.debut)) for (const h of (tr.horaires || '').split(/[ ,;]+/).filter((x: string) => /^\d{1,2}[:h]\d{0,2}$/.test(x)))
        add(`${rule.id}|${a.id}|${i}|${d}|${h}`, when(dt(d, h.replace('h', ':').padEnd(5, '0')), rule), fill(rule.texte, { animal: a.nom, heure: h, maitre: '' }) + ` – ${tr.med} ${tr.dose || ''}`, { animalId: a.id, ev: 'medicament' });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
export const setEtat = (key: string, etat: 'fait' | 'reporte', minutes = 0) => put('notifState', { id: key, etat, jusqua: new Date(Date.now() + minutes * 6e4).toISOString() });
// Sans nom ni adresse : lisible par n'importe qui sur l'écran verrouillé du téléphone
const DISCRET: Record<string, string> = { arrivee: 'Arrivée à préparer', depart: 'Départ à préparer', creneau: 'Rendez-vous à venir', acompte: 'Échéance d’acompte', vaccin: 'Vaccin ou vermifuge à prévoir', medicament: 'Médicament à donner' };
export const texteNotif = (r: Rappel) => settings().notifsDiscretes ? `${DISCRET[r.ev || ''] || 'Rappel'}. Ouvre l’application pour le détail.` : r.texte;
const shown = new Set<string>();
export async function tick(onToast: (r: Rappel) => void) {
  const due = computeRappels(addDays(today(), -1), addDays(today(), 1)).filter(r => r.etat === 'du' && Date.now() - r.at.getTime() < 6 * 36e5);
  for (const r of due) {
    const sig = r.key + r.at.getTime(); if (shown.has(sig)) continue; shown.add(sig); onToast(r);
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker?.getRegistration?.();
        const opts: any = { body: texteNotif(r), icon: './icons/icon-192.png', badge: './icons/icon-96.png', tag: r.key, data: { key: r.key }, actions: [{ action: 'fait', title: 'Fait' }, { action: 'r10', title: 'Dans 10 min' }, { action: 'r60', title: 'Dans 1 h' }] };
        if (reg) await reg.showNotification('La Gardienne', opts); else new Notification('La Gardienne', opts);
      }
    } catch { /* */ }
  }
}
