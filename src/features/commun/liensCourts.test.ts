import { describe, expect, it } from 'vitest'
import { fragmentCourt, lireFragmentCourt, rangEnTexte } from './liensCourts'

const ID = 'AbCdEf_-'
const CLE = 'k'.repeat(22)

describe('format des liens courts « #2. »', () => {
  it('écrit id, rang en base 36 et clé', () => {
    expect(fragmentCourt({ id: ID, rang: 0, cle: CLE })).toBe(`2.${ID}0.${CLE}`)
    expect(fragmentCourt({ id: ID, rang: 35, cle: CLE })).toBe(`2.${ID}z.${CLE}`)
    expect(fragmentCourt({ id: ID, rang: 99, cle: CLE })).toBe(`2.${ID}2r.${CLE}`)
  })

  it('relit ce qu’il a écrit, rang compris', () => {
    for (const rang of [0, 1, 35, 36, 99]) {
      expect(lireFragmentCourt(fragmentCourt({ id: ID, rang, cle: CLE }))).toEqual({
        id: ID,
        rang,
        cle: CLE,
      })
    }
  })

  it('reste sous 80 caractères avec le domaine, le chemin anglais et le plus grand rang', () => {
    const url = `https://alexis.morain.fr/secretsanta/en/#${fragmentCourt({ id: ID, rang: 99, cle: CLE })}`
    expect(url.length).toBeLessThanOrEqual(80)
  })

  it('refuse tout ce qui n’est pas exactement un lien court', () => {
    for (const f of [
      '',
      `1.${ID}0.${CLE}`,
      `2.${ID}.${CLE}`,
      `2.${ID}0.court`,
      `2.court0.${CLE}`,
      `2.${ID}0.${CLE}.x`,
      `2.${ID}A.${CLE}`,
      `2.${ID}000.${CLE}`,
      `2.${ID}0`,
    ]) {
      expect(lireFragmentCourt(f), f).toBeNull()
    }
  })

  it('refuse un rang négatif ou trop grand pour l’écriture', () => {
    expect(() => rangEnTexte(-1)).toThrow()
    expect(() => rangEnTexte(1296)).toThrow()
  })
})
