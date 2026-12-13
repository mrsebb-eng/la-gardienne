import { describe, it, expect } from 'vitest';
import { lireRace, ecrireRace, racesDe } from './races';
describe('races', () => {
  it('listes', () => { expect(racesDe('chien').length).toBeGreaterThan(100); expect(racesDe('chat')).toContain('Maine Coon'); expect(racesDe('autre')).toEqual([]); });
  it('croisé aller-retour', () => {
    const t = ecrireRace({ mode: 'croise', r1: 'Beagle', r2: 'Labrador Retriever' });
    expect(t).toBe('Croisé (Beagle × Labrador Retriever)');
    expect(lireRace(t, 'chien')).toEqual({ mode: 'croise', r1: 'Beagle', r2: 'Labrador Retriever' });
    expect(lireRace('Croisé (Berger de Brie (Briard) × Mon chien)', 'chien')).toEqual({ mode: 'croise', r1: 'Berger de Brie (Briard)', r2: 'Mon chien' });
    expect(ecrireRace({ mode: 'croise', r1: 'Beagle', r2: '' })).toBe('Croisé (Beagle × Race inconnue)');
  });
  it('anciennes fiches gardées telles quelles', () => {
    expect(lireRace('labrador retriever', 'chien')).toEqual({ mode: 'liste', race: 'Labrador Retriever' });
    expect(lireRace('Croisé labrador', 'chien')).toEqual({ mode: 'autre', texte: 'Croisé labrador' });
    expect(ecrireRace(lireRace('Croisé labrador', 'chien'))).toBe('Croisé labrador');
    expect(lireRace('', 'chat')).toEqual({ mode: 'vide' });
  });
});
