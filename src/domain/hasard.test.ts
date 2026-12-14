import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasardCrypto } from './hasard'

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
