import { describe, expect, it, vi } from 'vitest'
import { ErreurApi, creerClient } from './api'

const reponse = (statut: number, corps?: unknown) =>
  new Response(corps === undefined ? null : JSON.stringify(corps), { status: statut })

describe('client de l’API', () => {
  it('envoie le jeton en Bearer et le corps en JSON', async () => {
    const fetchFactice = vi.fn().mockResolvedValue(reponse(200, { ok: true }))
    const api = creerClient(fetchFactice, '/secretsanta/api')
    await api.modifierIdee('G'.repeat(22), 'jeton', 'chiffre')
    const [url, options] = fetchFactice.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`/secretsanta/api/groupes/${'G'.repeat(22)}/moi/idee`)
    expect(options.method).toBe('PUT')
    expect(new Headers(options.headers).get('Authorization')).toBe('Bearer jeton')
    expect(new Headers(options.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(options.body as string)).toEqual({ idee: 'chiffre' })
  })

  it('rend null pour une réponse vide (204)', async () => {
    const api = creerClient(vi.fn().mockResolvedValue(reponse(204)), '/api')
    expect(await api.retirer('G'.repeat(22), 'jeton', 'a'.repeat(24))).toBeNull()
  })

  it('transforme une erreur du serveur en ErreurApi avec son code et sa raison', async () => {
    const api = creerClient(
      vi.fn().mockResolvedValue(reponse(422, { erreur: 'tirage-impossible', raison: 'blocage' })),
      '/api',
    )
    await expect(api.tirer('G'.repeat(22), 'jeton')).rejects.toMatchObject({
      statut: 422,
      code: 'tirage-impossible',
      raison: 'blocage',
    })
  })

  it('distingue une panne réseau', async () => {
    const api = creerClient(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')), '/api')
    const erreur = await api.tirer('G'.repeat(22), 'j').catch((e: unknown) => e)
    expect(erreur).toBeInstanceOf(ErreurApi)
    expect(erreur).toMatchObject({ statut: 0, code: 'reseau' })
  })

  it('traite une réponse qui n’est pas du JSON comme une erreur interne', async () => {
    const api = creerClient(
      vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })),
      '/api',
    )
    await expect(api.tirer('G'.repeat(22), 'j')).rejects.toMatchObject({
      statut: 502,
      code: 'interne',
    })
  })
})

describe('jeton Turnstile', () => {
  it('part dans l’en-tête X-Turnstile pour la création, l’inscription et l’adresse mail', async () => {
    const appel = vi.fn<(u: string, i: RequestInit) => Promise<Response>>(async () =>
      reponse(201, { id: 'x', jetonOrganisateur: 'y', participant: 'p', jeton: 'j', ok: true }),
    )
    const api = creerClient(appel, '/api')
    await api.creer({ evenement: 'e', reglages: { messagerie: true, maxParticipants: 5 } }, 'T1')
    await api.rejoindre('G'.repeat(22), { prenom: 'p', clePublique: 'c' }, 'T2')
    await api.modifierMail('G'.repeat(22), 'jeton', { mail: 'a@b.fr', langue: 'fr' }, 'T3')
    const jetons = appel.mock.calls.map((c) =>
      new Headers((c[1] as RequestInit).headers).get('X-Turnstile'),
    )
    expect(jetons).toEqual(['T1', 'T2', 'T3'])
  })

  it('n’en envoie pas pour les autres appels', async () => {
    const appel = vi.fn().mockResolvedValue(reponse(200, { ok: true }))
    await creerClient(appel, '/api').modifierIdee('G'.repeat(22), 'jeton', 'chiffre')
    expect(new Headers((appel.mock.calls[0]?.[1] as RequestInit).headers).has('X-Turnstile')).toBe(
      false,
    )
  })
})
