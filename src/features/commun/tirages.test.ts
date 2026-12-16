import { describe, expect, it, vi } from 'vitest'
import { DELAIS_PAR_DEFAUT, ErreurTirages, creerClientTirages } from './tirages'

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
    ).resolves.toBe(false)
  })

  it('dit si la suppression a abouti : effacé ou déjà absent, oui ; refus, panne ou réseau, non', async () => {
    const supprimer = (r: Promise<Response>) =>
      creerClientTirages(() => r, '/api').supprimer('AbCdEfGh', 'j')
    expect(await supprimer(Promise.resolve(reponse(204)))).toBe(true)
    expect(await supprimer(Promise.resolve(reponse(404, { erreur: 'introuvable' })))).toBe(true)
    expect(await supprimer(Promise.resolve(reponse(401, { erreur: 'jeton' })))).toBe(false)
    expect(await supprimer(Promise.resolve(reponse(500, {})))).toBe(false)
    expect(await supprimer(Promise.resolve(reponse(429, {})))).toBe(false)
    expect(await supprimer(Promise.reject(new TypeError('hors ligne')))).toBe(false)
  })
})

describe('ajout après le tirage', () => {
  it('envoie le rang et les deux textes chiffrés avec le jeton, et rend le nouveau rang', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(200, { rang: 6 }))
    const rang = await creerClientTirages(appel, '/api').ajouter(
      'AbCdEfGh',
      'jeton',
      2,
      'aaa',
      'bbb',
    )
    expect(rang).toBe(6)
    const [url, init] = appel.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/tirages/AbCdEfGh/ajout')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jeton')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(init.body as string)).toEqual({ rang: 2, remplace: 'aaa', nouvelle: 'bbb' })
  })

  it('distingue tirage effacé, serveur injoignable et refus', async () => {
    const ajouter = (r: Promise<Response>) =>
      creerClientTirages(() => r, '/api').ajouter('AbCdEfGh', 'j', 0, 'a', 'b')
    const code = async (r: Promise<Response>) =>
      ajouter(r).then(
        () => 'ok',
        (e: unknown) => (e instanceof ErreurTirages ? e.code : 'autre'),
      )
    expect(await code(Promise.resolve(reponse(404, { erreur: 'introuvable' })))).toBe('introuvable')
    expect(await code(Promise.resolve(reponse(500, {})))).toBe('injoignable')
    expect(await code(Promise.resolve(reponse(429, {})))).toBe('injoignable')
    expect(await code(Promise.reject(new TypeError('hors ligne')))).toBe('injoignable')
    expect(await code(Promise.resolve(reponse(401, { erreur: 'jeton' })))).toBe('refuse')
    expect(await code(Promise.resolve(reponse(409, { erreur: 'complet' })))).toBe('complet')
    expect(await code(Promise.resolve(reponse(200, { rang: 'x' })))).toBe('injoignable')
  })
})

describe('délais d’attente', () => {
  /** Un réseau qui ne répond jamais : seule l'annulation par le signal le fait rendre la main. */
  const silence = (_u: string, init: RequestInit) =>
    new Promise<Response>((_resolve, rejeter) => {
      init.signal?.addEventListener('abort', () => rejeter(init.signal?.reason))
    })

  it('fixe 8 s pour publier, 10 s pour ouvrir, 8 s pour supprimer', () => {
    expect(DELAIS_PAR_DEFAUT).toEqual({
      publier: 8000,
      lire: 10000,
      supprimer: 8000,
      ajouter: 8000,
    })
  })

  it('passe un signal d’annulation à chaque appel', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(200, { mission: 'x' }))
    const api = creerClientTirages(appel, '/api')
    await api.lire('AbCdEfGh', 0)
    await api.supprimer('AbCdEfGh', 'j')
    appel.mockResolvedValue(reponse(201, { id: 'AbCdEfGh', jetonSuppression: 'j' }))
    await api.publier(['aaa'])
    for (const [, init] of appel.mock.calls as [string, RequestInit][]) {
      expect(init.signal).toBeInstanceOf(AbortSignal)
    }
  })

  it('une publication sans réponse échoue en « injoignable » au bout du délai', async () => {
    const api = creerClientTirages(silence, '/api', {
      publier: 20,
      lire: 20,
      supprimer: 20,
      ajouter: 20,
    })
    const debut = Date.now()
    await expect(api.publier(['aaa'])).rejects.toMatchObject({ code: 'injoignable' })
    expect(Date.now() - debut).toBeLessThan(2000)
  })

  it('une ouverture sans réponse échoue en « injoignable » (écran « Réessayer »)', async () => {
    const api = creerClientTirages(silence, '/api', {
      publier: 20,
      lire: 20,
      supprimer: 20,
      ajouter: 20,
    })
    await expect(api.lire('AbCdEfGh', 0)).rejects.toMatchObject({ code: 'injoignable' })
  })

  it('une suppression sans réponse rend false au bout du délai', async () => {
    const api = creerClientTirages(silence, '/api', {
      publier: 20,
      lire: 20,
      supprimer: 20,
      ajouter: 20,
    })
    expect(await api.supprimer('AbCdEfGh', 'j')).toBe(false)
  })

  it('un corps qui n’arrive jamais est aussi coupé par le délai', async () => {
    const appel = (_u: string, init: RequestInit) =>
      Promise.resolve({
        status: 200,
        ok: true,
        json: () =>
          new Promise((_r, rejeter) =>
            init.signal?.addEventListener('abort', () => rejeter(init.signal?.reason)),
          ),
      } as unknown as Response)
    const api = creerClientTirages(appel, '/api', {
      publier: 20,
      lire: 20,
      supprimer: 20,
      ajouter: 20,
    })
    await expect(api.lire('AbCdEfGh', 0)).rejects.toMatchObject({ code: 'injoignable' })
  })
})

describe('jeton Turnstile des liens courts', () => {
  it('part dans l’en-tête X-Turnstile à la publication', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(201, { id: 'AbCdEfGh', jetonSuppression: 'j' }))
    await creerClientTirages(appel, '/api').publier(['aaa'], undefined, 'JETON')
    expect(
      new Headers((appel.mock.calls[0] as [string, RequestInit])[1].headers).get('X-Turnstile'),
    ).toBe('JETON')
  })

  it('une vérification refusée (403) est un refus : le tirage se replie sur les liens longs', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(403, { erreur: 'verification-echouee' }))
    await expect(
      creerClientTirages(appel, '/api').publier(['aaa'], undefined, 'x'),
    ).rejects.toMatchObject({ code: 'refuse' })
  })
})
