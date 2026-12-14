import { describe, expect, it } from 'vitest'
import { melanger } from './santaLogic'

describe('melanger (comportement actuel)', () => {
  it('donne une paire par participant, sans auto-attribution, chacun reçoit une fois', () => {
    const noms = ['Alice', 'Bob', 'Chloé', 'David', 'Emma']
    for (let i = 0; i < 200; i++) {
      const paires = melanger(noms)
      expect(paires.map((p) => p.de)).toEqual(noms)
      expect([...paires.map((p) => p.pour)].sort()).toEqual([...noms].sort())
      for (const p of paires) expect(p.pour).not.toBe(p.de)
    }
  })
})
