import { beforeEach, describe, expect, it } from 'vitest'
import {
  CLE_STOCKAGE,
  echeanceLocale,
  lireSauvegarde,
  memoriser,
  oublier,
  purger,
  rattacherCible,
  type Entree,
} from './stockage'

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

describe('purge et expiration locales', () => {
  it('oublie le groupe entier quand il n’existe plus', () => {
    memoriser(localStorage, G, entree)
    purger(localStorage, G, 'introuvable', 'participant')
    expect(lireSauvegarde(localStorage)[G]).toBeUndefined()
  })

  it('oublie seulement l’inscription d’un participant retiré, et garde son groupe d’organisateur', () => {
    memoriser(localStorage, G, entree)
    purger(localStorage, G, 'jeton', 'participant')
    const reste = lireSauvegarde(localStorage)[G]
    expect(reste?.moi).toBeUndefined()
    expect(reste?.fil).toBeUndefined()
    expect(reste?.lus).toBeUndefined()
    expect(reste?.organisateur).toBe(entree.organisateur)
  })

  it('oublie tout le groupe d’un simple inscrit retiré', () => {
    memoriser(localStorage, G, { kg: entree.kg, ...(entree.moi && { moi: entree.moi }) })
    purger(localStorage, G, 'jeton', 'participant')
    expect(lireSauvegarde(localStorage)[G]).toBeUndefined()
  })

  it('oublie un groupe dont la date d’effacement est passée', () => {
    memoriser(localStorage, G, { ...entree, expire: Date.now() - 1000 })
    memoriser(localStorage, 'B'.repeat(22), { kg: entree.kg, expire: Date.now() + 86_400_000 })
    expect(Object.keys(lireSauvegarde(localStorage))).toEqual(['B'.repeat(22)])
  })

  it('calcule l’échéance comme le serveur : 30 jours après la fin du jour de l’événement', () => {
    expect(echeanceLocale('2026-12-24', 0)).toBe(
      Date.parse('2026-12-24T00:00:00Z') + 31 * 86_400_000,
    )
  })

  it('sans date d’événement : 90 jours après la première vue du groupe', () => {
    expect(echeanceLocale(null, 1000)).toBe(1000 + 90 * 86_400_000)
  })
})

describe('compteurs et clé du fil « à ma cible » rattachés à la cible', () => {
  const B = 'b'.repeat(24)
  const C = 'c'.repeat(24)

  it('garde tel quel un ancien stockage sans id de cible, et retient la cible', () => {
    expect(rattacherCible(entree, B)).toEqual({ ...entree, cibleLue: B })
  })

  it('ne touche à rien tant que la cible est la même', () => {
    const suivie: Entree = { ...entree, cibleLue: B }
    expect(rattacherCible(suivie, B)).toEqual(suivie)
  })

  it('repart de zéro et sans paire quand la cible change, sans toucher au fil reçu', () => {
    const r = rattacherCible({ ...entree, cibleLue: B, lus: { donne: 5, recu: 3 } }, C)
    expect(r.cibleLue).toBe(C)
    expect(r.lus).toEqual({ donne: 0, recu: 3 })
    expect(r.fil).toBeUndefined()
    expect(r.moi).toEqual(entree.moi)
  })

  it('garde l’id de cible à la relecture', () => {
    memoriser(localStorage, G, { ...entree, cibleLue: B })
    expect(lireSauvegarde(localStorage)[G]?.cibleLue).toBe(B)
    localStorage.setItem(
      CLE_STOCKAGE,
      JSON.stringify({ version: 1, groupes: { [G]: { ...entree, cibleLue: 'pas un id' } } }),
    )
    expect(lireSauvegarde(localStorage)[G]).toBeUndefined()
  })
})
