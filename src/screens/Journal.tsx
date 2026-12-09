import { useState } from 'react';
import { Top, Ic, go, back, T, Sel, useUI, Img, Emoji, Ava, Empty } from '../ui/kit';
import { animal, maitreDe, nomMaitre, BODY } from '../lib/store';
import { get, put, putBlob, del, getBlob } from '../lib/db';
import { today, fr } from '../lib/dates';
import { compress, pick, share } from '../lib/files';
type Mark = { vue: 'g' | 'd'; x: number; y: number };
export function InjuryView({ espece, reperes = [], onAdd, onRemove }: { espece: string; reperes: Mark[]; onAdd?: (m: Mark) => void; onRemove?: (i: number) => void }) {
  const body = BODY[espece] || 'dog';
  const view = (v: 'g' | 'd') => <div className="grow"><div className="tiny muted" style={{ textAlign: 'center', fontWeight: 700 }}>Côté {v === 'g' ? 'gauche' : 'droit'}</div>
    <div className="body-pick" onClick={e => { if (!onAdd) return; const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); onAdd({ vue: v, x: (e.clientX - b.left) / b.width * 100, y: (e.clientY - b.top) / b.height * 100 }); }}>
      <svg viewBox="0 0 32 32" style={{ transform: v === 'd' ? 'scaleX(-1)' : undefined }} aria-label={`Schéma du corps, côté ${v === 'g' ? 'gauche' : 'droit'}`}><use href={'#an-' + body} /></svg>
      {reperes.map((m, i) => m.vue === v && <button key={i} className="mark" style={{ left: m.x + '%', top: m.y + '%' }} aria-label={`Repère ${i + 1}${onRemove ? ', toucher pour retirer' : ''}`} onClick={e => { e.stopPropagation(); onRemove?.(i); }} />)}
    </div></div>;
  return <div className="row" style={{ alignItems: 'stretch', flexWrap: 'nowrap' }}>{view('g')}{view('d')}</div>;
}
async function snapshot(espece: string, reperes: Mark[]) { // image du schéma pour le PDF
  const sym = document.getElementById('an-' + (BODY[espece] || 'dog')); if (!sym) return undefined;
  const defs = document.querySelector('svg defs')!.outerHTML;
  const one = (flip: boolean, dx: number) => `<g transform="translate(${dx} 0)"><g ${flip ? 'transform="translate(32 0) scale(-1 1)"' : ''}>${sym.innerHTML}</g></g>`;
  const marks = reperes.map(m => `<circle cx="${(m.vue === 'd' ? 36 : 0) + m.x / 100 * 32}" cy="${m.y / 100 * 32}" r="1.3" fill="#C23B2A" stroke="#fff" stroke-width=".5"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 68 32" width="1080" height="508">${defs}<rect width="68" height="32" fill="#fff"/>${one(false, 0)}${one(true, 36)}${marks}</svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode().catch(() => null);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 508; c.getContext('2d')!.drawImage(img, 0, 0); return c.toDataURL('image/png');
}
export function JournalForm({ id, q }: { id?: string; q: URLSearchParams }) {
  const ex = id ? get('journal', id) : null; const { toast, confirm } = useUI();
  const [j, setJ] = useState<any>(() => ex ? JSON.parse(JSON.stringify(ex)) : { animalId: q.get('a'), reservationId: q.get('r') || null, date: today(), heure: new Date().toTimeString().slice(0, 5), texte: '', photos: [], blessure: q.get('b') ? { reperes: [], type: '', gravite: 'Légère', circonstances: '', soins: '' } : null, suivi: [] });
  const a = animal(j.animalId); if (!a) return <><Top backTo title="Journal" /><Empty>Animal introuvable.</Empty></>;
  const up = (p: any) => setJ((x: any) => ({ ...x, ...p })); const ub = (p: any) => up({ blessure: { ...j.blessure, ...p } });
  const addPh = async (cap: boolean, target: 'main' | number) => { const fs = await pick('image/*', !cap, cap); const ids: string[] = []; for (const f of fs) ids.push(await putBlob(await compress(f)));
    if (target === 'main') up({ photos: [...j.photos, ...ids] }); else up({ suivi: j.suivi.map((s: any, i: number) => i === target ? { ...s, photos: [...(s.photos || []), ...ids] } : s) }); };
  const save = async () => { const s = await put('journal', j); toast('Enregistré'); return s; };
  const envoyer = async () => {
    const s = await save(); const m = maitreDe(a); const files: File[] = [];
    for (const p of [...s.photos, ...(s.suivi || []).flatMap((x: any) => x.photos || [])]) { const b = await getBlob(p); if (b) files.push(new File([b], `${a.nom}-${files.length + 1}.${b.type.split('/')[1] || 'jpg'}`, { type: b.type })); }
    const txt = `Bonjour ${m?.prenom || ''}, des nouvelles de ${a.nom} (${fr(s.date)} ${s.heure}) :\n${s.blessure ? `Petite blessure : ${s.blessure.type} (${s.blessure.gravite}). ${s.blessure.circonstances} Soins : ${s.blessure.soins}\n` : ''}${s.texte}`;
    if (!(await share({ title: a.nom, text: txt, files }))) await share({ text: txt });
  };
  const pdf = async () => { const s = await save(); const f = await (await import('../lib/pdf')).journalPDF(s, s.blessure ? await snapshot(a.espece, s.blessure.reperes) : undefined); await share({ title: f.name, files: [f] }); };
  return <><Top backTo title={j.blessure ? 'Blessure' : 'Journal de séjour'} sub={a.nom} actions={<button className="ib" aria-label="Exporter en PDF" onClick={pdf}><Ic n="download" /></button>} />
    <div className="pad page stack" style={{ maxWidth: 760 }}>
      <div className="hero"><Ava a={a} s={52} /><div><b>{a.nom}</b><div className="small muted">{nomMaitre(maitreDe(a))}</div></div></div>
      <div className="g2"><T label="Date" type="date" value={j.date} onChange={(v: string) => up({ date: v })} /><T label="Heure" type="time" value={j.heure} onChange={(v: string) => up({ heure: v })} /></div>
      {j.blessure && <div className="card"><h3>🩹 Où est la blessure ?</h3><p className="tiny muted" style={{ marginTop: 0 }}>Touche le schéma pour placer un ou plusieurs repères ; touche un repère pour le retirer.</p>
        <InjuryView espece={a.espece} reperes={j.blessure.reperes} onAdd={m => ub({ reperes: [...j.blessure.reperes, m] })} onRemove={i => ub({ reperes: j.blessure.reperes.filter((_: any, k: number) => k !== i) })} />
        <div className="g2" style={{ marginTop: 10 }}><T label="Type" value={j.blessure.type} onChange={(v: string) => ub({ type: v })} placeholder="Griffure, morsure, coupure…" /><Sel label="Gravité" value={j.blessure.gravite} onChange={v => ub({ gravite: v })} opts={[['Légère', 'Légère'], ['Moyenne', 'Moyenne'], ['Sérieuse', 'Sérieuse (vétérinaire)']]} /></div>
        <T label="Circonstances" type="textarea" value={j.blessure.circonstances} onChange={(v: string) => ub({ circonstances: v })} /><T label="Soins donnés" type="textarea" value={j.blessure.soins} onChange={(v: string) => ub({ soins: v })} /></div>}
      <T label="Commentaire" type="textarea" value={j.texte} onChange={(v: string) => up({ texte: v })} />
      <div className="photos">{j.photos.map((p: string) => <Img key={p} id={p} />)}<button className="add" aria-label="Prendre une photo" onClick={() => addPh(true, 'main')}><Ic n="cam" /></button><button className="add" aria-label="Ajouter depuis la galerie" onClick={() => addPh(false, 'main')}><Ic n="plus" /></button></div>
      {j.blessure && <div className="card"><h3>Suivi des jours suivants</h3>{j.suivi.map((s: any, i: number) => <div key={i} style={{ borderTop: '1px solid var(--bord)', paddingTop: 8 }}>
        <T label="Date" type="date" value={s.date} onChange={(v: string) => up({ suivi: j.suivi.map((x: any, k: number) => k === i ? { ...x, date: v } : x) })} />
        <T label="Évolution" type="textarea" value={s.texte} onChange={(v: string) => up({ suivi: j.suivi.map((x: any, k: number) => k === i ? { ...x, texte: v } : x) })} />
        <div className="photos">{(s.photos || []).map((p: string) => <Img key={p} id={p} />)}<button className="add" aria-label="Photo de suivi" onClick={() => addPh(true, i)}><Ic n="cam" /></button></div></div>)}
        <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => up({ suivi: [...j.suivi, { date: today(), texte: '', photos: [] }] })}><Ic n="plus" s={16} />Ajouter un suivi</button></div>}
      {!j.blessure && <button className="btn sm ghost" onClick={() => up({ blessure: { reperes: [], type: '', gravite: 'Légère', circonstances: '', soins: '' } })}>🩹 Signaler une blessure</button>}
      <div className="row end"><button className="btn ghost" onClick={envoyer}><Ic n="share" s={18} />Envoyer au maître</button><button className="btn" onClick={async () => { await save(); back(); }}><Ic n="check" s={20} />Enregistrer</button></div>
      {ex && <button className="lnk small" onClick={async () => { if (await confirm({ title: 'Supprimer cette entrée ?', danger: true, ok: 'Supprimer' })) { await del('journal', ex.id); back(); } }}>Supprimer l’entrée</button>}
    </div></>;
}
export { Emoji };
