import { useEffect, useRef, useState } from 'react';
import { FILL, CRES, STROKES } from '../lib/logopaths';
// Écran de lancement : le logo se dessine à une vitesse calée sur le chargement (fin quand l'appli est prête).
export function Splash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || ((navigator as any).hardwareConcurrency || 4) <= 2;
  const svg = useRef<SVGSVGElement>(null); const readyRef = useRef(ready); readyRef.current = ready;
  const [out, setOut] = useState(false); const done = useRef(false);
  const finish = () => { if (done.current) return; done.current = true; setOut(true); setTimeout(onDone, 350); };
  useEffect(() => {
    if (reduce) return;
    const s = svg.current!; const lines = [...s.querySelectorAll<SVGPathElement>('.ln')]; const lens = lines.map(l => l.getTotalLength());
    lines.forEach((l, i) => { l.style.strokeDasharray = `${lens[i]} ${lens[i]}`; l.style.strokeDashoffset = String(lens[i]); });
    const fill = s.querySelector<SVGElement>('#sp-fill')!, cres = s.querySelector<SVGPathElement>('#sp-cres')!; const cl = cres.getTotalLength();
    cres.style.strokeDasharray = `${cl} ${cl}`;
    let p = 0, last = performance.now(), t0 = last, raf = 0; const D = 2200;
    const frame = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      if (readyRef.current && now - t0 > 500) p += dt / 380 * Math.max(.6, 1 - p + .4); else p += (0.93 - p) * dt / D * 2.2;
      p = Math.min(1, p);
      const draw = Math.min(1, p / .78); const n = lines.length;
      lines.forEach((l, i) => { const a = i / n * .55, b = a + .45; const q = Math.max(0, Math.min(1, (draw - a) / (b - a))); l.style.strokeDashoffset = String(lens[i] * (1 - q)); });
      cres.style.strokeDashoffset = String(cl * (1 - Math.min(1, p / .5)));
      const f = Math.max(0, (p - .62) / .38); fill.style.opacity = String(f); (s.querySelector('#sp-lines') as SVGElement).style.opacity = String(1 - f * .9);
      cres.style.fill = `rgba(155,184,53,${f})`;
      if (p >= 1) { finish(); return; } raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => { if (reduce && ready) { const t = setTimeout(finish, 400); return () => clearTimeout(t); } }, [ready]);
  return <div className={'splash' + (out ? ' out' : '')} onClick={() => readyRef.current && finish()} role="img" aria-label="La Gardienne de vos Compagnons">
    {reduce ? <img src="./logo-rond.jpg" alt="" style={{ width: 'min(70vw,50vh)', borderRadius: '50%' }} /> :
      <svg ref={svg} viewBox="160 150 1280 1280">
        <path id="sp-fill" d={FILL} fill="#9BB835" fillRule="evenodd" opacity="0" />
        <g id="sp-lines" fill="none" stroke="#9BB835" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">{STROKES.map((d, i) => <path key={i} className="ln" d={d} />)}</g>
        <path id="sp-cres" d={CRES} fill="rgba(155,184,53,0)" stroke="#9BB835" strokeWidth="5" />
      </svg>}
  </div>;
}
