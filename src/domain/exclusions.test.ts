import { describe, expect, it } from 'vitest'
import {
  ajouterExclusion,
  regrouperExclusions,
  retirerExclusionsDe,
  retirerLigne,
} from './exclusions'

describe('exclusions', () => {
  it('ajoute une exclusion dans un sens, ou dans les deux pour un couple, sans doublon', () => {
    let ex = ajouterExclusion([], 'Alice', 'Bob', false)
    expect(ex).toEqual([{ de: 'Alice', pour: 'Bob' }])
    ex = ajouterExclusion(ex, 'Alice', 'Bob', true)
    expect(ex).toEqual([
      { de: 'Alice', pour: 'Bob' },
      { de: 'Bob', pour: 'Alice' },
    ])
    expect(ajouterExclusion(ex, 'alice ', 'BOB', true)).toEqual(ex)
  })

  it('ignore une exclusion de soi-même', () => {
    expect(ajouterExclusion([], 'Alice', 'alice', true)).toEqual([])
  })

  it('retire les exclusions d’une personne qui quitte le groupe', () => {
    const ex = ajouterExclusion(ajouterExclusion([], 'A', 'B', true), 'C', 'D', false)
    expect(retirerExclusionsDe(ex, 'b')).toEqual([{ de: 'C', pour: 'D' }])
  })

  it('présente un couple en une seule ligne', () => {
    const ex = ajouterExclusion(ajouterExclusion([], 'A', 'B', true), 'C', 'D', false)
    expect(regrouperExclusions(ex)).toEqual([
      { de: 'A', pour: 'B', couple: true },
      { de: 'C', pour: 'D', couple: false },
    ])
  })

  it('retire une ligne : les deux sens pour un couple, un seul sens sinon', () => {
    const ex = ajouterExclusion(ajouterExclusion([], 'A', 'B', true), 'C', 'D', false)
    expect(retirerLigne(ex, { de: 'A', pour: 'B', couple: true })).toEqual([{ de: 'C', pour: 'D' }])
    expect(retirerLigne(ex, { de: 'C', pour: 'D', couple: false })).toEqual([
      { de: 'A', pour: 'B' },
      { de: 'B', pour: 'A' },
    ])
  })
})
