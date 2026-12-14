import { describe, expect, it } from 'vitest'
import {
  dateAcceptee,
  echeanceServeur,
  fragmentCourt,
  lireFragmentCourt,
  rangEnTexte,
} from './liensCourts'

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

  it('n’envoie au serveur que des dates qu’il acceptera (hier à 790 jours), sinon aucune', () => {
    const maintenant = Date.parse('2026-12-14T10:00:00Z')
    expect(dateAcceptee('2026-12-24', maintenant)).toBe('2026-12-24')
    expect(dateAcceptee('2026-12-14', maintenant)).toBe('2026-12-14')
    expect(dateAcceptee('2026-12-13', maintenant)).toBe('2026-12-13')
    expect(dateAcceptee('2026-12-12', maintenant)).toBeUndefined()
    expect(dateAcceptee('2001-01-01', maintenant)).toBeUndefined()
    expect(dateAcceptee('2030-01-01', maintenant)).toBeUndefined()
    expect(dateAcceptee('', maintenant)).toBeUndefined()
    expect(dateAcceptee('2026-13-40', maintenant)).toBeUndefined()
    expect(dateAcceptee('24/12/2026', maintenant)).toBeUndefined()
  })

  it('connaît la date d’effacement du serveur : 30 jours après l’événement, ou 90 jours après sans date', () => {
    const maintenant = Date.parse('2026-12-14T10:00:00Z')
    expect(echeanceServeur('2026-12-24', maintenant)).toBe(Date.parse('2027-01-24T00:00:00Z'))
    expect(echeanceServeur(undefined, maintenant)).toBe(maintenant + 90 * 86_400_000)
  })
})
