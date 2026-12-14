import { describe, expect, it } from 'vitest'
import { verifierTurnstile } from './turnstile'

const env = { TURNSTILE_SECRET: 's3cret', TURNSTILE_HOTE: 'alexis.morain.fr' } as unknown as Env
const reponse =
  (success: boolean, hostname = 'alexis.morain.fr') =>
  async () =>
    Response.json({ success, hostname })

describe('verifierTurnstile', () => {
  it('accepte quand Cloudflare dit success', async () => {
    await expect(verifierTurnstile(env, 'jeton', '1.2.3.4', reponse(true))).resolves.toBeUndefined()
  })

  it('envoie secret, jeton et IP en formulaire à siteverify', async () => {
    let vu: { url: string; corps: string } | null = null
    await verifierTurnstile(env, 'jeton', '1.2.3.4', async (url, init) => {
      vu = { url, corps: String(init.body) }
      return Response.json({ success: true, hostname: 'alexis.morain.fr' })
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

  it('refuse (403) un jeton obtenu sur un autre site que le nôtre', async () => {
    await expect(
      verifierTurnstile(env, 'j', 'ip', reponse(true, 'ailleurs.example')),
    ).rejects.toMatchObject({ statut: 403, code: 'verification-echouee' })
  })

  it('sans hôte attendu configuré : erreur interne, jamais un passage libre', async () => {
    const sansHote = { TURNSTILE_SECRET: 's3cret' } as unknown as Env
    await expect(verifierTurnstile(sansHote, 'j', 'ip', reponse(true))).rejects.toThrow(
      'turnstile-non-configure',
    )
  })

  it('une clé de test de Cloudflare est refusée hors développement', async () => {
    for (const secret of [
      '1x0000000000000000000000000000000AA',
      '2x0000000000000000000000000000000AA',
      '3x0000000000000000000000000000000AA',
    ]) {
      const enProd = {
        TURNSTILE_SECRET: secret,
        TURNSTILE_HOTE: 'alexis.morain.fr',
      } as unknown as Env
      await expect(verifierTurnstile(enProd, 'j', 'ip', reponse(true))).rejects.toThrow(
        'turnstile-cle-de-test',
      )
    }
    // En développement, les clés de test répondent pour l'hôte « example.com ».
    const enDev = {
      TURNSTILE_SECRET: '1x0000000000000000000000000000000AA',
      TURNSTILE_HOTE: 'example.com',
    } as unknown as Env
    await expect(
      verifierTurnstile(enDev, 'j', 'ip', reponse(true, 'example.com')),
    ).resolves.toBeUndefined()
  })
})
