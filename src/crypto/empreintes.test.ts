import { describe, expect, it } from 'vitest'
import { empreintesDesPaires, exclusionsDepuisEmpreintes, nouveauSel } from './empreintes'

const paires = [
  { de: 'Alice', pour: 'Bob' },
  { de: 'Bob', pour: 'Chloé' },
  { de: 'Chloé', pour: 'Alice' },
]

describe('empreintes des paires passées', () => {
  it('ne contiennent aucun prénom lisible', async () => {
    const sel = nouveauSel()
    const empreintes = await empreintesDesPaires(paires, sel)
    expect(empreintes).toHaveLength(3)
    for (const e of empreintes) expect(e).toMatch(/^[0-9a-f]{64}$/)
    expect(new Set(empreintes).size).toBe(3)
  })

  it('changent avec le sel, ne changent pas avec la casse ou les espaces', async () => {
    const sel = nouveauSel()
    const [a] = await empreintesDesPaires([{ de: 'Alice', pour: 'Bob' }], sel)
    const [b] = await empreintesDesPaires([{ de: ' alice', pour: 'BOB ' }], sel)
    const [c] = await empreintesDesPaires([{ de: 'Alice', pour: 'Bob' }], nouveauSel())
    expect(b).toBe(a)
    expect(c).not.toBe(a)
  })

  it('redonnent les paires passées comme exclusions, pour les participants de cette année', async () => {
    const sel = nouveauSel()
    const empreintes = await empreintesDesPaires(paires, sel)
    const exclusions = await exclusionsDepuisEmpreintes(['alice', 'Bob', 'Chloé', 'David'], {
      date: '2025-12-21',
      sel,
      empreintes,
    })
    expect(exclusions).toEqual([
      { de: 'alice', pour: 'Bob' },
      { de: 'Bob', pour: 'Chloé' },
      { de: 'Chloé', pour: 'alice' },
    ])
  })
})
