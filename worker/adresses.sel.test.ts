import { describe, expect, it } from 'vitest'
import { selDe } from './adresses'

describe('sel des empreintes', () => {
  it('vient du secret du Worker', () => {
    expect(selDe({ SEL_ADRESSES: 'abc' } as unknown as Env)).toBe('abc')
  })
  it('n’a aucune valeur de repli : absent ou vide, c’est une erreur', () => {
    expect(() => selDe({} as Env)).toThrow()
    expect(() => selDe({ SEL_ADRESSES: '' } as unknown as Env)).toThrow()
  })
})
