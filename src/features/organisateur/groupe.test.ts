import { beforeEach, describe, expect, it } from 'vitest'
import { chargerGroupe, effacerGroupe, GROUPE_VIDE, sauverGroupe, type Groupe } from './groupe'

const groupe: Groupe = {
  evenement: { date: '2026-12-21', lieu: 'Chez Zoé', budget: '20 €', notes: '' },
  participants: ['Alice', 'Bob'],
  exclusions: [{ de: 'Alice', pour: 'Bob' }],
  tirage: {
    paires: [
      { de: 'Alice', pour: 'Bob', lien: 'https://x/secretsanta/#1.a.b' },
      { de: 'Bob', pour: 'Alice', lien: 'https://x/secretsanta/#1.c.d' },
    ],
    envoyes: ['Bob'],
    vus: ['Alice'],
    soiree: false,
    changes: [],
  },
  passes: [],
  eviterPasses: false,
  envies: [{ pour: 'Bob', texte: 'un pull' }],
}

describe('groupe conservé', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('relit exactement ce qui a été sauvé', () => {
    sauverGroupe(localStorage, groupe)
    expect(chargerGroupe(localStorage)).toEqual(groupe)
  })

  it('part d’un groupe vide sans rien de sauvé, ou après effacement', () => {
    expect(chargerGroupe(localStorage)).toEqual(GROUPE_VIDE)
    sauverGroupe(localStorage, groupe)
    effacerGroupe(localStorage)
    expect(chargerGroupe(localStorage)).toEqual(GROUPE_VIDE)
  })

  it('dit si le navigateur a refusé de garder le groupe', () => {
    expect(sauverGroupe(localStorage, groupe)).toBe(true)
    const plein = {
      ...localStorage,
      setItem: () => {
        throw new DOMException('plein', 'QuotaExceededError')
      },
    } as unknown as Storage
    expect(sauverGroupe(plein, groupe)).toBe(false)
  })

  it('complète un tirage sauvé avant l’ajout du mode soirée au lieu de le jeter', () => {
    const ancien = { ...groupe, tirage: { paires: groupe.tirage?.paires, envoyes: ['Bob'] } }
    localStorage.setItem('secret-santa:groupe:v1', JSON.stringify(ancien))
    expect(chargerGroupe(localStorage).tirage).toEqual({
      paires: groupe.tirage?.paires,
      envoyes: ['Bob'],
      vus: [],
      soiree: false,
      changes: [],
    })
  })

  it('garde les cibles changées après un ajout tardif, et refuse un champ mal formé', () => {
    const avec = { ...groupe, tirage: { ...groupe.tirage, changes: ['Alice'] } }
    localStorage.setItem('secret-santa:groupe:v1', JSON.stringify(avec))
    expect(chargerGroupe(localStorage).tirage?.changes).toEqual(['Alice'])
    localStorage.setItem(
      'secret-santa:groupe:v1',
      JSON.stringify({ ...groupe, tirage: { ...groupe.tirage, changes: 'Alice' } }),
    )
    expect(chargerGroupe(localStorage)).toEqual(GROUPE_VIDE)
  })

  it('ne laisse aucune trace pour un groupe vide', () => {
    sauverGroupe(localStorage, groupe)
    sauverGroupe(localStorage, GROUPE_VIDE)
    expect(localStorage.getItem('secret-santa:groupe:v1')).toBeNull()
  })

  it('ignore un contenu abîmé ou d’un autre format au lieu de planter', () => {
    for (const abime of [
      '{',
      '42',
      'null',
      '{"participants":"Alice"}',
      JSON.stringify({ ...groupe, tirage: { paires: 'x' } }),
      JSON.stringify({ ...groupe, participants: ['Alice', 'alice '] }),
    ]) {
      localStorage.setItem('secret-santa:groupe:v1', abime)
      expect(chargerGroupe(localStorage)).toEqual(GROUPE_VIDE)
    }
  })
})
