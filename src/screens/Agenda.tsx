import { useRef, useState } from 'react';
import { Top, Ic, go, replace, Seg, Sheet, Ava, Fab, Dot, Toggle, Empty } from '../ui/kit';
import { cap, monthGrid, today, holiday, dow, vacance, MOIS, JOURS_C, addDays, frLong, heure, toMin, parse, iso, fr } from '../lib/dates';
import { conflits } from '../lib/relations';
import { actives, covers, animal, typeOf, types, charge, settings, mouvements, presents, animaux, maitreDe, nomMaitre } from '../lib/store';
import { textOn } from '../lib/colors';
import { themeCase, ThemeStrip } from '../ui/theme';
import { img } from '../lib/themes';
const filt = { types: [] as string[], animaux: [] as string[] };
const pass = (r: any) => (!filt.types.length || filt.types.includes(r.typeId)) && (!filt.animaux.length || r.animaux?.some((a: string) => filt.animaux.includes(a)));
// Une réservation reste visible même si la fiche de l'animal manque
const INTROUVABLE = { nom: 'Fiche animal introuvable', couleur: '#576574' };
export const dayItems = (d: string) => { const o: { a: any; t: any; r: any }[] = []; for (const r of actives()) if (covers(r, d) && pass(r)) for (const id of r.animaux || []) { o.push({ a: animal(id) || INTROUVABLE, t: typeOf(r.typeId), r }); } return o; };
const cls = (d: string, m?: string) => ['day', holiday(d) ? 'fer' : dow(d) >= 5 ? 'we' : '', d === today() ? 'today' : '', m && d.slice(0, 7) !== m ? 'out' : ''].join(' ');
function Month({ d, onDay }: { d: string; onDay: (x: string) => void }) {
  const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1; const days = monthGrid(y, m); const s = settings(); const lp = useRef<any>();
  return <><div className="grid7" role="row">{JOURS_C.map(j => <div key={j} className="wd">{j}</div>)}</div>
    <div className="grid7" role="grid" aria-label={`${MOIS[m]} ${y}`}>{days.map(x => {
      const it = dayItems(x); const h = holiday(x); const th = themeCase(x); const v = vacance(x, s.vacancesExtra); const c = charge(x); const n = presents(x).length;
      return <button key={x} className={cls(x, d.slice(0, 7))} aria-label={`${frLong(x)}${h ? ', ' + h : ''}${v ? ', ' + v : ''}, ${n} ${n > 1 ? 'animaux' : 'animal'}`}
        onClick={() => onDay(x)} onPointerDown={() => { lp.current = setTimeout(() => { lp.current = 'done'; go('resa/new?d=' + x); }, 600); }} onPointerUp={() => lp.current !== 'done' && clearTimeout(lp.current)} onPointerLeave={() => clearTimeout(lp.current)}>
        {v && <i className="vac" title={v} />}{th && <i className="thm" style={{ background: `linear-gradient(90deg,${th.c1},${th.c2})` }} />}<span className="n">{+x.slice(8)}{th && <img className="thi" src={img(th.ic)} alt="" title={th.nom} />}{c === 'complet' && <span aria-label="au-delà du seuil" style={{ color: 'var(--err)' }}>⚠</span>}</span>
        <i className={'load ' + c} />{h && <span className="fn">{h}</span>}
        <span className="pills">{it.slice(0, 3).map((o, i) => <span key={i} className="pill" style={{ background: o.a.couleur, color: textOn(o.a.couleur) }} title={`${o.a.nom} · ${o.t.label}`}>{o.t.icon}</span>)}{it.length > 3 && <span className="pill" style={{ background: 'var(--txt)', color: '#fff' }}>+{it.length - 3}</span>}</span>
      </button>;
    })}</div>
    <div className="legend"><span><i className="sw" style={{ background: 'var(--we)' }} />Week-end</span><span><i className="sw" style={{ background: 'var(--fer)' }} />Férié</span><span><i className="sw" style={{ background: 'repeating-linear-gradient(90deg,#2A6CB0 0 4px,#fff 4px 6px)' }} />Vacances scolaires</span><span><Dot c="var(--att)" s={9} />Chargé</span><span><Dot c="var(--err)" s={9} />Complet</span>{types().map(t => <span key={t.id}>{t.icon} {t.label}</span>)}</div></>;
}
const H0 = 6, H1 = 23, PX = 44;
function Week({ d, onDay }: { d: string; onDay: (x: string) => void }) {
  const start = addDays(d, -dow(d)); const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const top = (t: string) => Math.max(0, (toMin(t) / 60 - H0) * PX);
  return <div className="pad" style={{ paddingTop: 0, overflowX: 'auto' }}>
    <div className="week" style={{ minWidth: 560 }}><div /> {days.map(x => <button key={x} className="wd" style={{ background: x === today() ? 'var(--we)' : '' }} onClick={() => onDay(x)}>{JOURS_C[dow(x)]} {+x.slice(8)}{holiday(x) && <div className="fn" style={{ color: 'var(--fert)', fontSize: 10 }}>{holiday(x)}</div>}
      <div className="row" style={{ justifyContent: 'center', gap: 2 }}>{dayItems(x).slice(0, 4).map((o, i) => <Dot key={i} c={o.a.couleur} s={9} />)}</div></button>)}</div>
    <div className="week" style={{ minWidth: 560 }}>
      <div className="hcol">{Array.from({ length: H1 - H0 }, (_, i) => <div key={i}>{H0 + i} h</div>)}</div>
      {days.map(x => <div key={x} className={'col ' + (holiday(x) ? 'fer' : dow(x) >= 5 ? 'we' : '')} onClick={() => onDay(x)}>
        {Array.from({ length: H1 - H0 }, (_, i) => <div key={i} className="hl" />)}
        {actives().filter(r => covers(r, x) && pass(r)).flatMap(r => {
          const t = typeOf(r.typeId); const a = animal(r.animaux?.[0]); const c = a?.couleur || '#576574'; const nm = (r.animaux || []).map((i: string) => animal(i)?.nom || 'animal introuvable').join(', ');
          const ev: [string, number, string][] = t.mode === 'creneau' ? [[r.hDebut, Math.max(30, toMin(r.hFin) - toMin(r.hDebut)), `${t.icon} ${nm}`]] :
            [...(r.debut === x ? [[r.hDebut, 30, `↘ ${t.icon} ${nm}`]] : []), ...((r.fin || r.debut) === x ? [[r.hFin, 30, `↗ ${t.icon} ${nm}`]] : [])] as any;
          return ev.map(([h, dur, l], i) => ({ h, dur, l, c, k: r.id + i }));
        }).map((e, i, arr) => { const same = arr.filter(o => Math.abs(toMin(o.h) - toMin(e.h)) < 30); const idx = same.indexOf(e); const w = 100 / same.length;
          return <div key={e.k} className="ev" style={{ top: top(e.h), height: e.dur / 60 * PX - 2, background: e.c, color: textOn(e.c), left: `calc(${idx * w}% + 1px)`, right: 'auto', width: `calc(${w}% - 2px)` }}>{heure(e.h)} {e.l}</div>; })}
      </div>)}
    </div></div>;
}
export function DayView({ d }: { d: string }) {
  const s = settings(); const mv = mouvements(d); const items = actives().filter(r => covers(r, d) && pass(r));
  const ev: { h: string; r: any; l: string }[] = [];
  for (const r of items) { const t = typeOf(r.typeId); if (t.mode === 'creneau') ev.push({ h: r.hDebut, r, l: `${t.icon} ${t.label} (${heure(r.hDebut)}–${heure(r.hFin)})${r.lieu === 'client' || r.typeId === 'deplacement' ? ' · chez le client' : ''}` });
    else { if (r.debut === d) ev.push({ h: r.hDebut, r, l: `Arrivée ${t.icon}` }); if ((r.fin || r.debut) === d) ev.push({ h: r.hFin, r, l: `Départ ${t.icon}` }); } }
  ev.sort((a, b) => toMin(a.h) - toMin(b.h)); const pr = presents(d).map(animal).filter(Boolean); const mal = conflits(pr.map(a => a.id)); const h = holiday(d), v = vacance(d, s.vacancesExtra);
  return <div className="pad stack">
    <div className="row">{h && <span className="badge" style={{ background: 'var(--fer)', color: 'var(--fert)' }}>Férié : {h}</span>}{v && <span className="badge info">{v}</span>}
      <span className={'badge ' + (charge(d) === 'complet' ? 'err' : charge(d) === 'charge' ? 'att' : 'ok')}>{pr.length} {pr.length > 1 ? 'animaux' : 'animal'} · {mv.length}/{s.maxMouvements} mouvements</span></div>
    {mal.map(([x, y]) => <div key={x + y} className="warn err"><Ic n="alert" s={18} />{animal(x)?.nom} et {animal(y)?.nom} ne s’entendent pas et sont présents ce jour-là.</div>)}
    <div className="card"><h3><Ic n="clock" s={20} />Frise de la journée</h3>
      {ev.length ? <div className="list">{ev.map((e, i) => { const a = animal(e.r.animaux?.[0]); return <button key={i} className="item" onClick={() => go('resa/' + e.r.id)}>
        <b className="num" style={{ width: 54 }}>{heure(e.h)}</b><Ava a={a} s={36} /><div className="b"><b>{(e.r.animaux || []).map((x: string) => animal(x)?.nom || 'Fiche animal introuvable').join(', ')}</b><small>{e.l} · {nomMaitre(maitreDe(a))}</small></div></button>; })}</div> : <Empty icon="cal">Rien de prévu ce jour-là.</Empty>}
    </div>
    <div className="card"><h3><Ic n="paw" s={20} />Animaux présents</h3>{pr.length ? <div className="list">{pr.map(a => <div key={a.id} className="item"><Ava a={a} s={38} /><button className="b" style={{ textAlign: 'left' }} onClick={() => go('animal/' + a.id)}><b>{a.nom}</b><small>{a.race || a.espece}</small></button>
      <button className="btn sm danger" onClick={() => go('urgence/' + a.id)}><Ic n="sos" s={18} />Urgence</button></div>)}</div> : <p className="muted small">Aucun.</p>}</div>
  </div>;
}
export function Agenda({ q }: { q: URLSearchParams }) {
  const v = q.get('v') || settings().vueDefaut || 'mois'; const d = q.get('d') || today(); const [f, setF] = useState(false); const [, re] = useState(0);
  const set = (nv: string, nd: string) => replace(`agenda?v=${nv}&d=${nd}`);
  const step = (n: number) => { if (v === 'mois') { const x = parse(d); x.setDate(1); x.setMonth(x.getMonth() + n); set(v, iso(x)); } else set(v, addDays(d, n * (v === 'semaine' ? 7 : 1))); };
  const title = cap(v === 'mois' ? `${MOIS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : v === 'semaine' ? `Semaine du ${fr(addDays(d, -dow(d))).slice(0, 5)}` : frLong(d));
  const nf = filt.types.length + filt.animaux.length;
  return <>
    <Top title="Agenda" sub={nf ? `${nf} filtre${nf > 1 ? 's' : ''} actif${nf > 1 ? 's' : ''}` : undefined} actions={<>
      <button className="ib" aria-label="Liste d’attente" onClick={() => go('attente')}><Ic n="wait" /></button>
      <button className="ib" aria-label="Filtres" onClick={() => setF(true)}><Ic n="filter" />{nf > 0 && <span className="cnt">{nf}</span>}</button></>} />
    <ThemeStrip />
    <div className="page">
      <div className="pad" style={{ paddingBottom: 0 }}><Seg label="Vue" value={v} onChange={x => set(x, d)} opts={[['mois', 'Mois'], ['semaine', 'Semaine'], ['jour', 'Jour']]} /></div>
      <div className="cal-h"><button className="ib" style={{ color: 'var(--vert)' }} aria-label="Précédent" onClick={() => step(-1)}><Ic n="left" /></button><h2>{title}</h2>
        <button className="ib" style={{ color: 'var(--vert)' }} aria-label="Suivant" onClick={() => step(1)}><Ic n="right" /></button>
        <button className="btn sm ghost" onClick={() => set(v, today())}>Aujourd’hui</button></div>
      {v === 'mois' ? <Month d={d} onDay={x => set('jour', x)} /> : v === 'semaine' ? <Week d={d} onDay={x => set('jour', x)} /> : <DayView d={d} />}
    </div>
    <Fab label="Nouvelle réservation" onClick={() => go('resa/new?d=' + (v === 'mois' && d.slice(0, 7) !== today().slice(0, 7) ? d.slice(0, 8) + '01' : d))} />
    {f && <Sheet title="Filtres" onClose={() => setF(false)}>
      <div className="sec">Types de prestation</div>{types().map(t => <Toggle key={t.id} label={`${t.icon} ${t.label}`} value={filt.types.includes(t.id)} onChange={c => { filt.types = c ? [...filt.types, t.id] : filt.types.filter(x => x !== t.id); re(x => x + 1); }} />)}
      <div className="sec">Animaux</div>{animaux().map(a => <Toggle key={a.id} label={a.nom} sub={nomMaitre(maitreDe(a))} value={filt.animaux.includes(a.id)} onChange={c => { filt.animaux = c ? [...filt.animaux, a.id] : filt.animaux.filter(x => x !== a.id); re(x => x + 1); }} />)}
      <div className="row end" style={{ marginTop: 12 }}><button className="btn ghost" onClick={() => { filt.types = []; filt.animaux = []; re(x => x + 1); }}>Tout effacer</button><button className="btn" onClick={() => setF(false)}>Voir l’agenda</button></div>
    </Sheet>}
  </>;
}
