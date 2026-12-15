import { env } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enParallele, lireAction } from './commun'

const HEURE = 3_600_000
let n = 0
const garde = () => env.GARDE_BOTS.getByName(`test-${(n += 1)}`)

afterEach(() => vi.useRealTimers())

describe('garde des bots : déduplication', () => {
  it('une clé n’est « nouvelle » qu’une fois', async () => {
    const g = garde()
    expect(await g.nouveau('tg:1')).toBe(true)
    expect(await g.nouveau('tg:1')).toBe(false)
    expect(await g.nouveau('tg:2')).toBe(true)
  })

  it('oublie au bout de trois jours', async () => {
    const g = garde()
    await g.nouveau('tg:9')
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 4 * 24 * HEURE })
    await runDurableObjectAlarm(g)
    expect(await g.nouveau('tg:9')).toBe(true)
  })
})

describe('garde des bots : purge', () => {
  // Une alarme de Durable Object est unique : la repousser à chaque appel l'empêcherait de sonner
  // tant que le trafic continue, et les tables grossiraient sans fin.
  it('un nouvel appel ne repousse pas l’alarme déjà posée', async () => {
    const g = garde()
    const alarme = () => runInDurableObject(g, (_o, etat) => etat.storage.getAlarm())
    await g.nouveau('tg:1')
    const premiere = await alarme()
    expect(premiere).not.toBeNull()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 12 * HEURE })
    await g.nouveau('tg:2')
    expect(await alarme()).toBe(premiere)
    // Une échéance plus proche avance l'alarme ; jamais l'inverse.
    await g.autoriserCreation('tg:1', 5, HEURE)
    expect(await alarme()).toBeLessThanOrEqual(premiere!)
  })
})

describe('garde des bots : plafond de parties', () => {
  it('au plus `max` par clé et par fenêtre, les autres clés ne sont pas touchées', async () => {
    const g = garde()
    for (let i = 0; i < 5; i++) expect(await g.autoriserCreation('tg:1', 5, HEURE)).toBe(true)
    expect(await g.autoriserCreation('tg:1', 5, HEURE)).toBe(false)
    expect(await g.autoriserCreation('tg:2', 5, HEURE)).toBe(true)
    expect(await g.autoriserCreation('dc:1', 5, HEURE)).toBe(true)
  })

  it('un refus ne consomme rien, et la fenêtre se libère au bout d’une heure', async () => {
    const g = garde()
    for (let i = 0; i < 5; i++) await g.autoriserCreation('tg:1', 5, HEURE)
    for (let i = 0; i < 3; i++) expect(await g.autoriserCreation('tg:1', 5, HEURE)).toBe(false)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + HEURE + 5000 })
    expect(await g.autoriserCreation('tg:1', 5, HEURE)).toBe(true)
  })
})

describe('commun', () => {
  it('lireAction : seulement ss:<8 caractères>:<j|q|t|a|r>', () => {
    expect(lireAction('ss:Ab_-1234:t')).toEqual({ id: 'Ab_-1234', action: 't' })
    for (const x of [
      '',
      'ss',
      'ss:Ab_-1234:z',
      'ss:court:t',
      'xx:Ab_-1234:t',
      'ss:Ab_-12345:t',
      'ss:../../x1:t',
      12,
      null,
    ]) {
      expect(lireAction(x), String(x)).toBeNull()
    }
  })

  it('enParallele : au plus `limite` à la fois, résultats dans l’ordre, erreurs propagées', async () => {
    let actifs = 0
    let max = 0
    const r = await enParallele([1, 2, 3, 4, 5, 6, 7, 8, 9], 3, async (x) => {
      actifs += 1
      max = Math.max(max, actifs)
      await new Promise((ok) => setTimeout(ok, 3))
      actifs -= 1
      return x * 2
    })
    expect(r).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18])
    expect(max).toBe(3)
    expect(await enParallele([], 5, async (x) => x)).toEqual([])
    await expect(
      enParallele([1, 2], 2, async () => Promise.reject(new Error('x'))),
    ).rejects.toThrow('x')
  })
})
