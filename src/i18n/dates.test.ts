import { describe, expect, it } from 'vitest'
import { formaterDateFr } from './dates'

describe('formaterDateFr', () => {
  it('écrit la date en toutes lettres', () => {
    expect(formaterDateFr('2026-12-24')).toBe('Le 24 décembre 2026')
  })
  it('signale une date absente', () => {
    expect(formaterDateFr('')).toBe('Non précisée')
    expect(formaterDateFr(undefined)).toBe('Non précisée')
  })
})
