import { beforeEach, describe, expect, it, vi } from 'vitest'

// Le vrai : test-setup remplace ce module par une version immédiate pour les autres tests.
const charger = async () => {
  vi.resetModules()
  return (await vi.importActual<typeof import('./apresInteraction')>('./apresInteraction'))
    .apresInteraction
}

beforeEach(() => vi.resetModules())

describe('apresInteraction', () => {
  it('ne se résout pas tant que personne n’a touché la page', async () => {
    const apresInteraction = await charger()
    let fini = false
    void apresInteraction().then(() => (fini = true))
    await new Promise((r) => setTimeout(r, 100))
    expect(fini).toBe(false)
  })

  it.each(['pointerdown', 'pointermove', 'keydown', 'focusin', 'touchstart', 'scroll'])(
    'se résout au premier « %s »',
    async (evenement) => {
      const apresInteraction = await charger()
      let fini = false
      void apresInteraction().then(() => (fini = true))
      document.dispatchEvent(new Event(evenement, { bubbles: true }))
      await vi.waitFor(() => expect(fini).toBe(true))
    },
  )

  it('une fois la page touchée, les formulaires suivants n’attendent plus', async () => {
    const apresInteraction = await charger()
    const premier = apresInteraction()
    document.dispatchEvent(new Event('pointerdown'))
    await expect(premier).resolves.toBeUndefined()
    await expect(apresInteraction()).resolves.toBeUndefined()
  })
})
