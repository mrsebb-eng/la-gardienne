import { useState } from 'react';
import { Field } from './kit';
import { racesDe, lireRace, ecrireRace, CROISE, AUTRE, INCONNUE } from '../lib/races';

// Menu « Race » qui dépend de l'espèce, avec « Croisé » (2 menus) et « Autre / je l'écris ».
// Écrit toujours un simple texte dans a.race. À monter avec key={espece}.

type Part = { sel: string; txt: string };
const partDe = (r: string, liste: string[]): Part => !r ? { sel: '', txt: '' } : r === INCONNUE ? { sel: INCONNUE, txt: '' } : liste.includes(r) ? { sel: r, txt: '' } : { sel: AUTRE, txt: r };
const valPart = (p: Part) => p.sel === AUTRE ? p.txt : p.sel === INCONNUE ? '' : p.sel;

export function RaceField({ espece, value, onChange }: { espece: string; value: string; onChange: (v: string) => void }) {
  const liste = racesDe(espece);
  const init = lireRace(value, espece);
  const [sel, setSel] = useState<string>(init.mode === 'liste' ? init.race : init.mode === 'croise' ? CROISE : init.mode === 'autre' ? AUTRE : '');
  const [txt, setTxt] = useState(init.mode === 'autre' ? init.texte : '');
  const [p1, setP1] = useState<Part>(init.mode === 'croise' ? partDe(init.r1, liste) : { sel: '', txt: '' });
  const [p2, setP2] = useState<Part>(init.mode === 'croise' ? partDe(init.r2, liste) : { sel: '', txt: '' });

  if (!liste.length) return <Field label="Race"><input value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder="Écrire la race (facultatif)" /></Field>;

  const croise = (a: Part, b: Part) => onChange(ecrireRace({ mode: 'croise', r1: valPart(a), r2: valPart(b) }));
  const choisir = (v: string) => {
    setSel(v);
    if (v === '') onChange('');
    else if (v === AUTRE) onChange(txt);
    else if (v === CROISE) croise(p1, p2);
    else onChange(v);
  };
  const opts = (premier: string, avecInconnue: boolean) => <>
    <option value="">{premier}</option>
    {avecInconnue && <option value={INCONNUE}>{INCONNUE}</option>}
    {liste.map(r => <option key={r} value={r}>{r}</option>)}
    <option value={AUTRE}>Autre / je l'écris…</option>
  </>;
  const sousMenu = (label: string, p: Part, set: (p: Part) => void, autre: Part, ordre: 1 | 2) => {
    const maj = (np: Part) => { set(np); ordre === 1 ? croise(np, autre) : croise(autre, np); };
    return <div>
      <Field label={label}><select value={p.sel} onChange={e => maj({ ...p, sel: e.target.value })}>{opts('— Choisir —', true)}</select></Field>
      {p.sel === AUTRE && <Field label={`${label} (écrite)`}><input value={p.txt} onChange={e => maj({ ...p, txt: e.target.value })} placeholder="Écrire la race" autoFocus /></Field>}
    </div>;
  };

  return <>
    <Field label="Race"><select value={sel} onChange={e => choisir(e.target.value)} aria-label="Race">
      <option value="">—</option>
      <option value={CROISE}>Croisé (2 races)</option>
      {liste.map(r => <option key={r} value={r}>{r}</option>)}
      <option value={AUTRE}>Autre / je l'écris…</option>
    </select></Field>
    {sel === AUTRE && <div style={{ gridColumn: '1 / -1' }}><Field label="Race (écrite)"><input value={txt} onChange={e => { setTxt(e.target.value); onChange(e.target.value); }} placeholder="Écrire la race" autoFocus /></Field></div>}
    {sel === CROISE && <div className="g2" style={{ gridColumn: '1 / -1' }}>{sousMenu('1re race', p1, setP1, p2, 1)}{sousMenu('2e race', p2, setP2, p1, 2)}</div>}
  </>;
}
