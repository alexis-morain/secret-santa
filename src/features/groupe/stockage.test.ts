import { beforeEach, describe, expect, it } from 'vitest'
import { CLE_STOCKAGE, lireSauvegarde, memoriser, oublier, type Entree } from './stockage'

const G = 'AbCdEfGhIjKlMnOpQrStUv'
const entree: Entree = {
  kg: 'k'.repeat(43),
  organisateur: 'j'.repeat(43),
  moi: {
    id: '0123456789abcdef01234567',
    jeton: 'm'.repeat(43),
    privee: 'p'.repeat(184),
  },
  fil: { privee: 'e'.repeat(184), publique: 'f'.repeat(87) },
  lus: { donne: 2, recu: 0 },
}

beforeEach(() => localStorage.clear())

describe('sauvegarde du mode inscription', () => {
  it('relit ce qu’elle a gardé', () => {
    expect(memoriser(localStorage, G, entree)).toBe(true)
    expect(lireSauvegarde(localStorage)[G]).toEqual(entree)
  })

  it('garde plusieurs groupes et en oublie un', () => {
    memoriser(localStorage, G, entree)
    memoriser(localStorage, 'B'.repeat(22), { kg: entree.kg })
    oublier(localStorage, G)
    expect(Object.keys(lireSauvegarde(localStorage))).toEqual(['B'.repeat(22)])
  })

  it('repart de zéro devant un contenu abîmé ou d’une autre version', () => {
    for (const brut of ['pas du json', '[]', '{"version":9,"groupes":{}}', 'null']) {
      localStorage.setItem(CLE_STOCKAGE, brut)
      expect(lireSauvegarde(localStorage)).toEqual({})
    }
  })

  it('écarte une entrée mal formée sans perdre les autres', () => {
    localStorage.setItem(
      CLE_STOCKAGE,
      JSON.stringify({
        version: 1,
        groupes: { [G]: entree, ['C'.repeat(22)]: { kg: 12 }, 'trop-court': entree },
      }),
    )
    expect(Object.keys(lireSauvegarde(localStorage))).toEqual([G])
  })

  it('dit quand le navigateur refuse de garder', () => {
    const refuse = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    } as unknown as Storage
    expect(memoriser(refuse, G, entree)).toBe(false)
  })
})
