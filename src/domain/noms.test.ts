import { describe, expect, it } from 'vitest'
import { ajouterParticipant, cleNom } from './noms'

describe('noms', () => {
  it('compare sans tenir compte de la casse, des espaces autour ni de la forme Unicode', () => {
    expect(cleNom('  Zoé ')).toBe(cleNom('zoé'))
  })

  it('ajoute un nom nettoyé de ses espaces', () => {
    expect(ajouterParticipant(['Alice'], '  Bob   ')).toEqual({
      ok: true,
      participants: ['Alice', 'Bob'],
    })
  })

  it('refuse un nom vide ou déjà présent, en disant pourquoi', () => {
    expect(ajouterParticipant(['Alice'], '   ')).toEqual({ ok: false, raison: 'vide' })
    expect(ajouterParticipant(['Alice'], ' ALICE')).toEqual({
      ok: false,
      raison: 'doublon',
      existant: 'Alice',
    })
  })

  it('réduit les espaces multiples à l’intérieur du nom', () => {
    expect(ajouterParticipant([], 'Marie   Claire')).toEqual({
      ok: true,
      participants: ['Marie Claire'],
    })
  })

  it('voit le doublon malgré un caractère invisible ou des espaces doublés', () => {
    expect(cleNom('Ali\u200Bce')).toBe(cleNom('alice'))
    expect(cleNom('Marie  Claire')).toBe(cleNom('Marie Claire'))
    expect(ajouterParticipant(['Marie Claire'], 'marie\u00a0 claire\uFEFF')).toEqual({
      ok: false,
      raison: 'doublon',
      existant: 'Marie Claire',
    })
  })
})
