import { describe, expect, it } from 'vitest'
import { echeancesRappels, neufHeuresParis, rappelsPossibles } from './rappels'

const t = (iso: string) => Date.parse(iso)

describe('9 h, heure de Paris', () => {
  it('8 h UTC en hiver, 7 h UTC en été', () => {
    expect(neufHeuresParis('2026-12-24')).toBe(t('2026-12-24T08:00:00Z'))
    expect(neufHeuresParis('2026-07-14')).toBe(t('2026-07-14T07:00:00Z'))
  })

  it('suit les changements d’heure du dernier dimanche de mars et d’octobre', () => {
    expect(neufHeuresParis('2026-03-28')).toBe(t('2026-03-28T08:00:00Z'))
    expect(neufHeuresParis('2026-03-29')).toBe(t('2026-03-29T07:00:00Z'))
    expect(neufHeuresParis('2026-10-24')).toBe(t('2026-10-24T07:00:00Z'))
    expect(neufHeuresParis('2026-10-25')).toBe(t('2026-10-25T08:00:00Z'))
  })
})

describe('échéances des rappels', () => {
  it('J-7 et J-1 à 9 h à Paris', () => {
    expect(echeancesRappels('2026-12-24', t('2026-12-01T00:00:00Z'))).toEqual([
      { type: 'j7', echeance: t('2026-12-17T08:00:00Z') },
      { type: 'j1', echeance: t('2026-12-23T08:00:00Z') },
    ])
    expect(
      echeancesRappels('2026-07-14', t('2026-06-01T00:00:00Z')).map((e) => e.echeance),
    ).toEqual([t('2026-07-07T07:00:00Z'), t('2026-07-13T07:00:00Z')])
  })

  it('ne garde que les rappels à venir, et aucun sans date', () => {
    expect(echeancesRappels('2026-12-24', t('2026-12-18T00:00:00Z')).map((x) => x.type)).toEqual([
      'j1',
    ])
    expect(echeancesRappels('2026-12-24', t('2026-12-23T09:00:00Z'))).toEqual([])
    expect(echeancesRappels(null, 0)).toEqual([])
  })
})

describe('ce que l’inscrit peut encore attendre', () => {
  const maintenant = t('2026-12-01T10:00:00Z')

  it('les deux rappels quand l’événement est lointain', () => {
    expect(rappelsPossibles('2026-12-24', maintenant)).toEqual({ j7: true, j1: true, aucun: false })
  })

  it('seulement la veille quand J-7 est passé', () => {
    expect(rappelsPossibles('2026-12-05', maintenant)).toEqual({
      j7: false,
      j1: true,
      aucun: false,
    })
  })

  it('aucun quand l’événement est trop proche ou n’a pas de date', () => {
    expect(rappelsPossibles('2026-12-02', maintenant)).toEqual({
      j7: false,
      j1: false,
      aucun: true,
    })
    expect(rappelsPossibles(null, maintenant)).toEqual({ j7: false, j1: false, aucun: true })
  })
})
