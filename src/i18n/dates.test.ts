import { afterEach, describe, expect, it } from 'vitest'
import { formaterDateEn, formaterDateFr } from './dates'

describe('formaterDateFr', () => {
  const tzInitial = process.env.TZ
  afterEach(() => {
    process.env.TZ = tzInitial
  })

  it('écrit la date en toutes lettres', () => {
    expect(formaterDateFr('2026-12-24')).toBe('Le 24 décembre 2026')
  })

  it('écrit « 1er » pour le premier du mois', () => {
    expect(formaterDateFr('2026-12-01')).toBe('Le 1er décembre 2026')
  })

  it('garde le bon jour quel que soit le fuseau du téléphone', () => {
    for (const tz of ['America/Los_Angeles', 'Pacific/Kiritimati', 'Europe/Paris']) {
      process.env.TZ = tz
      expect(formaterDateFr('2026-12-24')).toBe('Le 24 décembre 2026')
    }
  })

  it('signale une date absente ou illisible', () => {
    expect(formaterDateFr('')).toBe('Non précisée')
    expect(formaterDateFr(undefined)).toBe('Non précisée')
    expect(formaterDateFr('bientôt')).toBe('Non précisée')
  })

  it('écrit la date à l’anglaise', () => {
    expect(formaterDateEn('2026-12-24')).toBe('December 24, 2026')
    expect(formaterDateEn('')).toBe('Not set yet')
  })
})
