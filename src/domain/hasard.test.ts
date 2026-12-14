import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasardCrypto, melanger } from './hasard'

describe('hasardCrypto', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reste dans [0, borne)', () => {
    for (let borne = 1; borne < 50; borne++) {
      for (let i = 0; i < 200; i++) {
        const n = hasardCrypto(borne)
        expect(Number.isInteger(n)).toBe(true)
        expect(n).toBeGreaterThanOrEqual(0)
        expect(n).toBeLessThan(borne)
      }
    }
  })

  it('rejette les tirages de la zone biaisée au lieu de faire un modulo', () => {
    // 2^32 = 4294967296. Pour borne 3, la limite sans biais est 4294967295 :
    // la valeur 4294967295 doit être rejetée, puis 4 donne 4 % 3 = 1.
    const valeurs = [4294967295, 4]
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((t) => {
      if (t instanceof Uint32Array) t[0] = valeurs.shift() ?? 0
      return t
    })
    expect(hasardCrypto(3)).toBe(1)
  })
})

describe('melanger', () => {
  it('rend les mêmes éléments, dans un autre ordre, sans toucher à la liste d’origine', () => {
    const liste = [1, 2, 3, 4, 5, 6, 7, 8]
    const copie = [...liste]
    const m = melanger(liste)
    expect(liste).toEqual(copie)
    expect([...m].sort()).toEqual(copie)
  })

  it('suit Fisher-Yates : avec un hasard fixé à 0, tout glisse d’un cran', () => {
    expect(melanger(['a', 'b', 'c', 'd', 'e'], () => 0)).toEqual(['b', 'c', 'd', 'e', 'a'])
  })

  it('ne laisse pas l’ordre d’origine en pratique (8 éléments, 40 essais)', () => {
    const liste = [0, 1, 2, 3, 4, 5, 6, 7]
    const identiques = Array.from({ length: 40 }, () => melanger(liste)).filter(
      (m) => m.join() === liste.join(),
    )
    expect(identiques.length).toBeLessThan(40)
  })

  it('gère une liste vide ou d’un élément', () => {
    expect(melanger([])).toEqual([])
    expect(melanger(['seul'])).toEqual(['seul'])
  })
})
