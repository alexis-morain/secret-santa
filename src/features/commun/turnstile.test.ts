import { afterEach, describe, expect, it, vi } from 'vitest'
import { creerVerificateur, type ApiTurnstile } from './turnstile'

/** Une fausse API Turnstile : `render` garde les options pour que le test appuie sur les rappels. */
function faux() {
  const rendus: { el: HTMLElement; opts: Record<string, unknown> }[] = []
  const retires: string[] = []
  const api: ApiTurnstile = {
    render: (el, opts) => {
      rendus.push({ el, opts })
      return `w${rendus.length}`
    },
    remove: (id) => void retires.push(id),
    reset: () => {},
  }
  return { api, rendus, retires }
}

const cle = async () => '1x00000000000000000000AA'

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('verificateur Turnstile (navigateur)', () => {
  it('monte le widget avec la clé publique et rend le jeton validé', async () => {
    const { api, rendus } = faux()
    const v = creerVerificateur({ charger: async () => api, cle })
    const jeton = vi.fn()
    v.monter(document.createElement('div'), { jeton, expire: vi.fn(), echec: vi.fn() })
    await vi.waitFor(() => expect(rendus).toHaveLength(1))
    expect(rendus[0]?.opts.sitekey).toBe('1x00000000000000000000AA')
    ;(rendus[0]?.opts.callback as (t: string) => void)('jeton-valide')
    expect(jeton).toHaveBeenCalledWith('jeton-valide')
  })

  it('signale l’expiration et l’erreur du widget', async () => {
    const { api, rendus } = faux()
    const v = creerVerificateur({ charger: async () => api, cle })
    const r = { jeton: vi.fn(), expire: vi.fn(), echec: vi.fn() }
    v.monter(document.createElement('div'), r)
    await vi.waitFor(() => expect(rendus).toHaveLength(1))
    ;(rendus[0]?.opts['expired-callback'] as () => void)()
    ;(rendus[0]?.opts['error-callback'] as () => void)()
    expect(r.expire).toHaveBeenCalledOnce()
    expect(r.echec).toHaveBeenCalledOnce()
  })

  it('signale un échec si le script ne se charge pas, ou si la clé est introuvable', async () => {
    const r1 = { jeton: vi.fn(), expire: vi.fn(), echec: vi.fn() }
    creerVerificateur({ charger: () => Promise.reject(new Error('bloqué')), cle }).monter(
      document.createElement('div'),
      r1,
    )
    await vi.waitFor(() => expect(r1.echec).toHaveBeenCalledOnce())
    const r2 = { jeton: vi.fn(), expire: vi.fn(), echec: vi.fn() }
    creerVerificateur({
      charger: async () => faux().api,
      cle: () => Promise.reject(new Error('x')),
    }).monter(document.createElement('div'), r2)
    await vi.waitFor(() => expect(r2.echec).toHaveBeenCalledOnce())
  })

  it('sans clé du Worker, le script Cloudflare n’est même pas chargé', async () => {
    const charger = vi.fn(async () => faux().api)
    const r = { jeton: vi.fn(), expire: vi.fn(), echec: vi.fn() }
    creerVerificateur({ charger, cle: () => Promise.reject(new Error('pas d’API')) }).monter(
      document.createElement('div'),
      r,
    )
    await vi.waitFor(() => expect(r.echec).toHaveBeenCalledOnce())
    expect(charger).not.toHaveBeenCalled()
  })

  it('retire le widget au démontage, et n’appelle plus rien ensuite', async () => {
    const { api, rendus, retires } = faux()
    const v = creerVerificateur({ charger: async () => api, cle })
    const r = { jeton: vi.fn(), expire: vi.fn(), echec: vi.fn() }
    const nettoyer = v.monter(document.createElement('div'), r)
    await vi.waitFor(() => expect(rendus).toHaveLength(1))
    nettoyer()
    expect(retires).toEqual(['w1'])
    ;(rendus[0]?.opts.callback as (t: string) => void)('tard')
    expect(r.jeton).not.toHaveBeenCalled()
  })

  it('démonté avant le chargement du script : rien n’est monté', async () => {
    const { api, rendus } = faux()
    let ouvrir: (a: ApiTurnstile) => void = () => {}
    const v = creerVerificateur({ charger: () => new Promise((res) => (ouvrir = res)), cle })
    const nettoyer = v.monter(document.createElement('div'), {
      jeton: vi.fn(),
      expire: vi.fn(),
      echec: vi.fn(),
    })
    nettoyer()
    ouvrir(api)
    await new Promise((r) => setTimeout(r, 10))
    expect(rendus).toHaveLength(0)
  })

  it('jeton discret : un conteneur le temps de la vérification, retiré ensuite', async () => {
    const { api, rendus, retires } = faux()
    const v = creerVerificateur({ charger: async () => api, cle })
    const attente = v.jetonDiscret()
    await vi.waitFor(() => expect(rendus).toHaveLength(1))
    expect(document.body.contains(rendus[0]?.el ?? null)).toBe(true)
    ;(rendus[0]?.opts.callback as (t: string) => void)('jeton-discret')
    expect(await attente).toBe('jeton-discret')
    expect(document.body.contains(rendus[0]?.el ?? null)).toBe(false)
    expect(retires).toEqual(['w1'])
  })

  it('jeton discret : null si le script ne se charge pas, si le widget échoue ou si ça traîne', async () => {
    expect(
      await creerVerificateur({
        charger: () => Promise.reject(new Error('x')),
        cle,
      }).jetonDiscret(),
    ).toBeNull()
    const { api, rendus } = faux()
    const v = creerVerificateur({ charger: async () => api, cle })
    const e = v.jetonDiscret()
    await vi.waitFor(() => expect(rendus).toHaveLength(1))
    ;(rendus[0]?.opts['error-callback'] as () => void)()
    expect(await e).toBeNull()
    const lent = creerVerificateur({ charger: async () => faux().api, cle, delaiDiscret: 20 })
    expect(await lent.jetonDiscret()).toBeNull()
    expect(document.body.children).toHaveLength(0)
  })
})
