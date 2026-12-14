import { describe, expect, it } from 'vitest'
import { verifierTurnstile } from './turnstile'

const env = { TURNSTILE_SECRET: 's3cret' } as unknown as Env
const reponse = (success: boolean) => async () => Response.json({ success })

describe('verifierTurnstile', () => {
  it('accepte quand Cloudflare dit success', async () => {
    await expect(verifierTurnstile(env, 'jeton', '1.2.3.4', reponse(true))).resolves.toBeUndefined()
  })

  it('envoie secret, jeton et IP en formulaire à siteverify', async () => {
    let vu: { url: string; corps: string } | null = null
    await verifierTurnstile(env, 'jeton', '1.2.3.4', async (url, init) => {
      vu = { url, corps: String(init.body) }
      return Response.json({ success: true })
    })
    expect(vu!.url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(Object.fromEntries(new URLSearchParams(vu!.corps))).toEqual({
      secret: 's3cret',
      response: 'jeton',
      remoteip: '1.2.3.4',
    })
  })

  it('refuse (403) sans jeton, avec un jeton vide ou démesuré, sans appeler Cloudflare', async () => {
    let appels = 0
    const compter = async () => (appels++, Response.json({ success: true }))
    for (const jeton of [null, '', 'x'.repeat(2049)]) {
      await expect(verifierTurnstile(env, jeton, 'ip', compter)).rejects.toMatchObject({
        statut: 403,
        code: 'verification-echouee',
      })
    }
    expect(appels).toBe(0)
  })

  it('refuse (403) quand Cloudflare dit non', async () => {
    await expect(verifierTurnstile(env, 'j', 'ip', reponse(false))).rejects.toMatchObject({
      statut: 403,
      code: 'verification-echouee',
    })
  })

  it('503 quand Cloudflare est injoignable, répond mal ou en erreur', async () => {
    const cas = [
      async () => {
        throw new Error('reseau')
      },
      async () => new Response('pas du json', { status: 200 }),
      async () => new Response('{}', { status: 500 }),
    ]
    for (const c of cas) {
      await expect(verifierTurnstile(env, 'j', 'ip', c)).rejects.toMatchObject({
        statut: 503,
        code: 'verification-indisponible',
      })
    }
  })

  it('sans secret : erreur interne, jamais un passage libre', async () => {
    await expect(verifierTurnstile({} as Env, 'j', 'ip', reponse(true))).rejects.not.toMatchObject({
      statut: expect.any(Number),
    })
  })
})
