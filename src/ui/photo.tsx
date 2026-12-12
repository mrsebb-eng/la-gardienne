// Recadrage / zoom de la photo de profil, affichage en grand (appui long) et code-barres de la puce.
import { useEffect, useRef, useState } from 'react';
import { useBlob, Ava, Ic } from './kit';
import { barres, nettoyerPuce } from '../lib/barcode';

// --- Affichage en grand (une seule visionneuse pour toute l'appli) ---
type Vue = { id?: string; node?: React.ReactNode; titre?: string } | null;
let vue: Vue = null; const subs = new Set<() => void>();
export const voir = (v: Vue) => { vue = v; subs.forEach(f => f()); };
export function Visionneuse() {
  const [, re] = useState(0); useEffect(() => { const f = () => re(x => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  const arme = useRef(false); const v = vue; const u = useBlob(v?.id);
  useEffect(() => { arme.current = false; if (!v) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && voir(null); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [v]);
  if (!v) return null;
  // On ne ferme qu'après un nouveau toucher dans la visionneuse (le doigt de l'appui long ne la referme pas).
  return <div className="lightbox" role="dialog" aria-modal="true" aria-label={v.titre || 'Photo en grand'} onPointerDown={() => { arme.current = true; }} onClick={() => arme.current && voir(null)} onContextMenu={e => e.preventDefault()}>
    <button className="ib lb-x" aria-label="Fermer" onClick={() => voir(null)}><Ic n="x" /></button>
    {v.node ? <div className="lb-node">{v.node}</div> : u ? <img src={u} alt={v.titre || ''} draggable={false} /> : null}
    {v.titre && <div className="lb-t">{v.titre}</div>}
  </div>;
}
// --- Appui long ---
export function useLongPress(onLong: () => void, ms = 480) {
  const t = useRef<any>(); const fired = useRef(false); const p0 = useRef<[number, number] | null>(null);
  const stop = () => { clearTimeout(t.current); p0.current = null; };
  return {
    onPointerDown: (e: React.PointerEvent) => { fired.current = false; p0.current = [e.clientX, e.clientY]; clearTimeout(t.current); t.current = setTimeout(() => { fired.current = true; try { navigator.vibrate?.(25); } catch { /* */ } onLong(); }, ms); },
    onPointerMove: (e: React.PointerEvent) => { if (p0.current && Math.hypot(e.clientX - p0.current[0], e.clientY - p0.current[1]) > 10) stop(); },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } },
  };
}
/** Photo ronde de l'animal ; un appui long l'affiche en grand (photo d'origine, non recadrée). */
export function AvaZoom({ a, s = 44 }: { a: any; s?: number }) {
  const lp = useLongPress(() => { const id = a?.photoOrig || a?.photo; if (id) voir({ id, titre: a?.nom }); });
  return <span className="ava-zoom" {...lp}><Ava a={a} s={s} /></span>;
}
export function PhotoZoom({ id, titre, onTap, className }: { id: string; titre?: string; onTap?: () => void; className?: string }) {
  const lp = useLongPress(() => voir({ id, titre })); const u = useBlob(id);
  return <button type="button" className={'ava-zoom ' + (className || '')} {...lp} onClick={onTap}>{u && <img src={u} alt="" draggable={false} />}</button>;
}

// --- Recadrage ---
export type Cadrage = { x: number; y: number; z: number };
export function Recadrage({ blob, initial, onCancel, onDone, titre = 'Recadrer la photo', ok = 'Valider' }: { blob: Blob; initial?: Cadrage; onCancel: () => void; onDone: (b: Blob, c: Cadrage) => void; titre?: string; ok?: string }) {
  const F = Math.min(300, (typeof innerWidth === 'number' ? innerWidth : 360) - 64);
  const [url] = useState(() => URL.createObjectURL(blob)); useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const img = useRef<HTMLImageElement>(null); const [nat, setNat] = useState<[number, number] | null>(null);
  const [c, setC] = useState<Cadrage>(initial || { x: 0, y: 0, z: 1 });
  const base = nat ? F / Math.min(nat[0], nat[1]) : 1;
  const borne = (k: Cadrage): Cadrage => { if (!nat) return k; const z = Math.min(5, Math.max(1, k.z)); const s = base * z;
    const mx = Math.max(0, (nat[0] * s - F) / 2), my = Math.max(0, (nat[1] * s - F) / 2); return { z, x: Math.max(-mx, Math.min(mx, k.x)), y: Math.max(-my, Math.min(my, k.y)) }; };
  // Gestes : un doigt déplace, deux doigts zooment (pincer).
  const pts = useRef(new Map<number, [number, number]>()); const g0 = useRef<{ c: Cadrage; d?: number; m: [number, number] } | null>(null);
  const snap = () => { const p = [...pts.current.values()]; const m: [number, number] = p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; g0.current = { c, m, d: p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : undefined }; };
  const down = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); pts.current.set(e.pointerId, [e.clientX, e.clientY]); snap(); };
  const move = (e: React.PointerEvent) => { if (!pts.current.has(e.pointerId) || !g0.current) return; pts.current.set(e.pointerId, [e.clientX, e.clientY]);
    const p = [...pts.current.values()]; const g = g0.current; const m: [number, number] = p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0];
    let z = g.c.z; if (p.length > 1 && g.d) z = g.c.z * Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) / g.d;
    const r = z / g.c.z; setC(borne({ z, x: g.c.x * r + (m[0] - g.m[0]), y: g.c.y * r + (m[1] - g.m[1]) })); };
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); if (pts.current.size) snap(); else g0.current = null; };
  const zoom = (z: number) => setC(k => { const r = Math.min(5, Math.max(1, z)) / k.z; return borne({ z, x: k.x * r, y: k.y * r }); });
  const valider = async () => {
    if (!nat || !img.current) return; const s = base * c.z; const taille = F / s;
    const sx = nat[0] / 2 - c.x / s - taille / 2, sy = nat[1] / 2 - c.y / s - taille / 2; const out = 720;
    const cv = document.createElement('canvas'); cv.width = cv.height = out; const ctx = cv.getContext('2d')!; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.current, sx, sy, taille, taille, 0, 0, out, out);
    const b: Blob | null = await new Promise(r => cv.toBlob(x => r(x), 'image/webp', .86)) || await new Promise(r => cv.toBlob(x => r(x), 'image/jpeg', .86));
    if (b) onDone(b, c);
  };
  const s = base * c.z;
  return <div className="scrim" style={{ alignItems: 'center' }}><div className="sheet crop-sheet" role="dialog" aria-modal="true" aria-label={titre}>
    <div className="sheet-h"><h2>{titre}</h2><button className="ib" aria-label="Fermer" onClick={onCancel}><Ic n="x" /></button></div>
    <div className="sheet-b">
      <p className="small muted" style={{ marginTop: 0 }}>Fais glisser la photo avec un doigt, pince avec deux doigts pour zoomer.</p>
      <div className="crop" style={{ width: F, height: F }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={e => zoom(c.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))}>
        <img ref={img} src={url} alt="" draggable={false} onLoad={e => { const i = e.currentTarget; setNat([i.naturalWidth, i.naturalHeight]); }}
          style={nat ? { width: nat[0] * s, height: nat[1] * s, transform: `translate(calc(-50% + ${c.x}px), calc(-50% + ${c.y}px))` } : { opacity: 0 }} />
        <div className="crop-mask" />
      </div>
      <label className="row" style={{ marginTop: 14, gap: 10 }}><Ic n="search" s={18} /><input type="range" min={1} max={5} step={0.01} value={c.z} onChange={e => zoom(+e.target.value)} aria-label="Zoom" style={{ flex: 1 }} /></label>
      <div className="row end" style={{ marginTop: 14 }}><button className="btn ghost" onClick={() => setC({ x: 0, y: 0, z: 1 })}>Réinitialiser</button><button className="btn" disabled={!nat} onClick={valider}><Ic n="check" s={20} />{ok}</button></div>
    </div></div></div>;
}

// --- Code-barres ---
export function CodeBarres({ value, h = 64, texte = true }: { value: string; h?: number; texte?: boolean }) {
  const v = nettoyerPuce(value); const { bars, width } = barres(v); if (!bars.length) return null;
  return <svg className="barcode" viewBox={`0 0 ${width} ${h + (texte ? 16 : 0)}`} role="img" aria-label={'Code-barres de la puce ' + v} preserveAspectRatio="xMidYMid meet">
    <rect width={width} height={h + (texte ? 16 : 0)} fill="#fff" />{bars.map(([x, w], i) => <rect key={i} x={x} y={0} width={w} height={h} fill="#000" />)}
    {texte && <text x={width / 2} y={h + 13} textAnchor="middle" fontSize="12" fontFamily="monospace" fill="#000">{v}</text>}</svg>;
}
export function PuceCodeBarres({ puce, nom }: { puce?: string; nom?: string }) {
  if (!nettoyerPuce(puce)) return null;
  return <button type="button" className="barcode-btn" aria-label="Afficher le code-barres en grand" onClick={() => voir({ node: <CodeBarres value={puce!} h={90} />, titre: `Puce de ${nom || 'l’animal'}` })}><CodeBarres value={puce!} h={46} /></button>;
}
