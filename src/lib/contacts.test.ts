import { describe, it, expect } from 'vitest';
import { normContact, libelleContact, autresContacts } from './store';
describe('autres contacts', () => {
  it('relit un ancien contact « Fille » comme lien', () => {
    expect(normContact({ nom: 'fille', tel: '0470' })).toEqual({ lien: 'Fille', nom: '', tel: '0470' });
    expect(normContact({ nom: 'Paul', tel: '1' })).toEqual({ lien: '', nom: 'Paul', tel: '1' });
  });
  it('libellé', () => {
    expect(libelleContact({ lien: 'Fille', nom: 'Marie' })).toBe('Fille (Marie)');
    expect(libelleContact({ lien: 'Autre', nom: 'Nounou' })).toBe('Nounou');
    expect(libelleContact({ lien: 'Voisin(e)', nom: '' })).toBe('Voisin(e)');
  });
  it('filtre les vides', () => {
    expect(autresContacts({ contacts: [{ lien: '', nom: ' ', tel: '' }, { lien: 'Mère', nom: '', tel: '2' }] }).map(c => c.libelle)).toEqual(['Mère']);
  });
});
