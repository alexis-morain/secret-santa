import { describe, expect, it, vi } from 'vitest'
import { ErreurTirages, creerClientTirages } from './tirages'

const reponse = (statut: number, corps?: unknown) =>
  new Response(corps === undefined ? null : JSON.stringify(corps), { status: statut })

describe('client des liens courts', () => {
  it('publie les textes chiffrés et rien d’autre, avec la date d’événement si elle existe', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(201, { id: 'AbCdEfGh', jetonSuppression: 'j' }))
    const api = creerClientTirages(appel, '/secretsanta/api')
    const r = await api.publier(['aaa', 'bbb'], '2026-12-24')
    expect(r).toEqual({ id: 'AbCdEfGh', jetonSuppression: 'j' })
    const [url, init] = appel.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/secretsanta/api/tirages')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(init.body as string)).toEqual({
      missions: ['aaa', 'bbb'],
      dateEvenement: '2026-12-24',
    })
  })

  it('n’envoie pas de date quand il n’y en a pas', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(201, { id: 'AbCdEfGh', jetonSuppression: 'j' }))
    await creerClientTirages(appel, '/api').publier(['aaa'])
    expect(JSON.parse((appel.mock.calls[0] as [string, RequestInit])[1].body as string)).toEqual({
      missions: ['aaa'],
    })
  })

  it('lit une mission par id et rang en base 36', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(200, { mission: 'texte-chiffre' }))
    const api = creerClientTirages(appel, '/api')
    expect(await api.lire('AbCdEfGh', 35)).toBe('texte-chiffre')
    expect((appel.mock.calls[0] as [string])[0]).toBe('/api/tirages/AbCdEfGh/z')
  })

  it('distingue lien effacé, serveur injoignable et refus du serveur', async () => {
    const lire = (r: Promise<Response>) =>
      creerClientTirages(() => r, '/api')
        .lire('AbCdEfGh', 0)
        .catch((e: unknown) => e)
    expect(await lire(Promise.resolve(reponse(404, { erreur: 'introuvable' })))).toMatchObject({
      code: 'introuvable',
    })
    expect(await lire(Promise.reject(new TypeError('Failed to fetch')))).toMatchObject({
      code: 'injoignable',
    })
    expect(await lire(Promise.resolve(reponse(500, { erreur: 'interne' })))).toMatchObject({
      code: 'injoignable',
    })
    expect(await lire(Promise.resolve(reponse(429, { erreur: 'trop-de-requetes' })))).toMatchObject(
      { code: 'injoignable' },
    )
    expect(await lire(Promise.resolve(new Response('<html>', { status: 502 })))).toMatchObject({
      code: 'injoignable',
    })
    const e = await lire(Promise.resolve(reponse(404)))
    expect(e).toBeInstanceOf(ErreurTirages)
  })

  it('une publication refusée ou impossible lève une erreur, pour que l’organisateur garde ses liens longs', async () => {
    for (const r of [
      Promise.resolve(reponse(500, {})),
      Promise.reject(new TypeError('hors ligne')),
      Promise.resolve(reponse(429, {})),
      Promise.resolve(reponse(400, {})),
    ]) {
      await expect(creerClientTirages(() => r, '/api').publier(['aaa'])).rejects.toBeInstanceOf(
        ErreurTirages,
      )
    }
  })

  it('supprime avec le jeton en Bearer et ne lève jamais', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(204))
    await creerClientTirages(appel, '/api').supprimer('AbCdEfGh', 'jeton')
    const [url, init] = appel.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/tirages/AbCdEfGh')
    expect(init.method).toBe('DELETE')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jeton')
    await expect(
      creerClientTirages(() => Promise.reject(new Error('x')), '/api').supprimer('AbCdEfGh', 'j'),
    ).resolves.toBeUndefined()
  })
})
