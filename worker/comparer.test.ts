import { describe, expect, it } from 'vitest'
import { egalEnTempsConstant } from './comparer'

describe('comparaison en temps constant', () => {
  it('égale quand les textes sont identiques, différente sinon, y compris de longueurs différentes', async () => {
    const a = 'a'.repeat(64)
    expect(await egalEnTempsConstant(a, a)).toBe(true)
    expect(await egalEnTempsConstant(a, 'a'.repeat(63) + 'b')).toBe(false)
    expect(await egalEnTempsConstant(a, 'b'.repeat(64))).toBe(false)
    expect(await egalEnTempsConstant(a, 'a'.repeat(63))).toBe(false)
    expect(await egalEnTempsConstant('', '')).toBe(true)
    expect(await egalEnTempsConstant('é', 'e')).toBe(false)
  })
})
