import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chiffrerChamp, genererCleGroupe, genererPaireMessagerie } from '../src/crypto/groupe'
import { definirClientMail } from './mail'
import { definirAppelTurnstile } from './turnstile'

const BASE = 'https://exemple.test/secretsanta/api'
let compteurIp = 0

interface Appel {
  secret: string
  response: string
  remoteip: string
}
const appelsVerif: Appel[] = []
const sansReponse = { echec: false }

async function appeler(
  methode: string,
  chemin: string,
  o: { jeton?: string; corps?: unknown; turnstile?: string | null } = {},
) {
  compteurIp += 1
  const en: Record<string, string> = {
    'CF-Connecting-IP': `10.7.${(compteurIp >> 8) & 255}.${compteurIp & 255}`,
  }
  if (o.jeton) en.Authorization = `Bearer ${o.jeton}`
  if (o.turnstile !== null) en['X-Turnstile'] = o.turnstile ?? 'bon'
  if (o.corps !== undefined) en['Content-Type'] = 'application/json'
  const r = await exports.default.fetch(`${BASE}${chemin}`, {
    method: methode,
    headers: en,
    ...(o.corps === undefined ? {} : { body: JSON.stringify(o.corps) }),
  })
  const texte = await r.text()
  return {
    statut: r.status,
    texte,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    json: (texte ? JSON.parse(texte) : null) as any,
    ip: en['CF-Connecting-IP'],
  }
}

beforeEach(() => {
  appelsVerif.length = 0
  sansReponse.echec = false
  definirClientMail(() => ({ envoyer: async () => {} }))
  definirAppelTurnstile(async (_url, init) => {
    if (sansReponse.echec) throw new Error('reseau')
    const p = new URLSearchParams(String(init.body))
    appelsVerif.push({
      secret: p.get('secret') ?? '',
      response: p.get('response') ?? '',
      remoteip: p.get('remoteip') ?? '',
    })
    return Response.json({ success: p.get('response') === 'bon', hostname: 'example.com' })
  })
})
afterEach(() => {
  definirAppelTurnstile(null)
  definirClientMail(null)
})

const JOUR = 86_400_000
const date = () => new Date(Date.now() + 20 * JOUR).toISOString().slice(0, 10)

async function creerGroupe() {
  const kg = await genererCleGroupe()
  const r = await appeler('POST', '/groupes', {
    corps: {
      evenement: await chiffrerChamp(kg, 'evenement', '{}'),
      dateEvenement: date(),
      reglages: { messagerie: true, maxParticipants: 10 },
    },
  })
  expect(r.statut).toBe(201)
  return { kg, groupe: r.json.id as string, organisateur: r.json.jetonOrganisateur as string }
}
async function corpsInscription(kg: CryptoKey, extra: Record<string, unknown> = {}) {
  const paire = await genererPaireMessagerie()
  return {
    prenom: await chiffrerChamp(kg, 'prenom', 'Alice'),
    clePublique: paire.publique,
    ...extra,
  }
}

describe('Turnstile sur les actions qui peuvent servir à abuser', () => {
  it('donne la clé publique du widget, sans rien d’autre', async () => {
    const r = await appeler('GET', '/config', { turnstile: null })
    expect(r.statut).toBe(200)
    expect(r.json).toEqual({
      turnstile: env.TURNSTILE_SITEKEY,
      telegram: 'SantaTestBot',
      discord: '1234567890',
    })
  })

  it('les bots non créés (variables vides) : null, rien à afficher', async () => {
    const t = env.TELEGRAM_BOT_NOM
    const d = env.DISCORD_APPLICATION_ID
    try {
      ;(env as { TELEGRAM_BOT_NOM: string }).TELEGRAM_BOT_NOM = ''
      ;(env as { DISCORD_APPLICATION_ID: string }).DISCORD_APPLICATION_ID = ''
      const r = await appeler('GET', '/config', { turnstile: null })
      expect(r.json).toMatchObject({ telegram: null, discord: null })
    } finally {
      ;(env as { TELEGRAM_BOT_NOM: string }).TELEGRAM_BOT_NOM = t
      ;(env as { DISCORD_APPLICATION_ID: string }).DISCORD_APPLICATION_ID = d
    }
  })

  it('un bot nommé mais sans jeton posé n’est pas annoncé (il ne pourrait pas répondre)', async () => {
    const e = env as {
      TELEGRAM_BOT_TOKEN?: string | undefined
      DISCORD_BOT_TOKEN?: string | undefined
    }
    const t = e.TELEGRAM_BOT_TOKEN
    const d = e.DISCORD_BOT_TOKEN
    try {
      e.TELEGRAM_BOT_TOKEN = ''
      e.DISCORD_BOT_TOKEN = ''
      const r = await appeler('GET', '/config', { turnstile: null })
      expect(r.json).toMatchObject({ telegram: null, discord: null })
    } finally {
      e.TELEGRAM_BOT_TOKEN = t
      e.DISCORD_BOT_TOKEN = d
    }
  })

  it('création de groupe : refusée sans jeton, avec un mauvais jeton ; acceptée avec un bon', async () => {
    const kg = await genererCleGroupe()
    const corps = {
      evenement: await chiffrerChamp(kg, 'evenement', '{}'),
      reglages: { messagerie: true, maxParticipants: 5 },
    }
    const sans = await appeler('POST', '/groupes', { corps, turnstile: null })
    expect(sans.statut).toBe(403)
    expect(sans.json).toEqual({ erreur: 'verification-echouee' })
    expect(appelsVerif).toHaveLength(0)
    expect((await appeler('POST', '/groupes', { corps, turnstile: 'mauvais' })).statut).toBe(403)
    expect((await appeler('POST', '/groupes', { corps })).statut).toBe(201)
  })

  it('interroge siteverify avec le secret, le jeton et l’adresse IP du visiteur', async () => {
    const kg = await genererCleGroupe()
    const r = await appeler('POST', '/groupes', {
      corps: {
        evenement: await chiffrerChamp(kg, 'evenement', '{}'),
        reglages: { messagerie: true, maxParticipants: 5 },
      },
    })
    expect(appelsVerif).toEqual([{ secret: env.TURNSTILE_SECRET, response: 'bon', remoteip: r.ip }])
  })

  it('inscription : refusée sans jeton valide, et rien n’est inscrit', async () => {
    const { kg, groupe, organisateur } = await creerGroupe()
    expect(
      (
        await appeler('POST', `/groupes/${groupe}/participants`, {
          corps: await corpsInscription(kg),
          turnstile: null,
        })
      ).statut,
    ).toBe(403)
    expect(
      (
        await appeler('POST', `/groupes/${groupe}/participants`, {
          corps: await corpsInscription(kg),
          turnstile: 'mauvais',
        })
      ).statut,
    ).toBe(403)
    expect(
      (await appeler('GET', `/groupes/${groupe}`, { jeton: organisateur })).json.inscrits,
    ).toBe(0)
    expect(
      (
        await appeler('POST', `/groupes/${groupe}/participants`, {
          corps: await corpsInscription(kg),
        })
      ).statut,
    ).toBe(201)
  })

  it('ajout d’une adresse mail : refusé sans jeton valide, aucun mail de confirmation ne part', async () => {
    const envoyes: string[] = []
    definirClientMail(() => ({ envoyer: async (m) => void envoyes.push(m.a) }))
    const { kg, groupe } = await creerGroupe()
    const a = await appeler('POST', `/groupes/${groupe}/participants`, {
      corps: await corpsInscription(kg),
    })
    const mail = `a.${Date.now()}@exemple.test`
    const url = `/groupes/${groupe}/moi/mail`
    expect(
      (await appeler('PUT', url, { jeton: a.json.jeton, corps: { mail }, turnstile: null })).statut,
    ).toBe(403)
    expect(
      (await appeler('PUT', url, { jeton: a.json.jeton, corps: { mail }, turnstile: 'mauvais' }))
        .statut,
    ).toBe(403)
    expect(envoyes).toEqual([])
    expect((await appeler('PUT', url, { jeton: a.json.jeton, corps: { mail } })).statut).toBe(200)
    expect(envoyes).toEqual([mail])
  })

  it('inscription avec une adresse : le mail de confirmation ne part pas sans vérification', async () => {
    const envoyes: string[] = []
    definirClientMail(() => ({ envoyer: async (m) => void envoyes.push(m.a) }))
    const { kg, groupe } = await creerGroupe()
    const mail = `b.${Date.now()}@exemple.test`
    const r = await appeler('POST', `/groupes/${groupe}/participants`, {
      corps: await corpsInscription(kg, { mail }),
      turnstile: 'mauvais',
    })
    expect(r.statut).toBe(403)
    expect(envoyes).toEqual([])
  })

  it('publication d’un tirage (liens courts) : refusée sans jeton valide', async () => {
    const kg = await genererCleGroupe()
    const corps = { missions: [await chiffrerChamp(kg, 'idee', '{}')] }
    expect((await appeler('POST', '/tirages', { corps, turnstile: null })).statut).toBe(403)
    expect((await appeler('POST', '/tirages', { corps, turnstile: 'mauvais' })).statut).toBe(403)
    expect((await appeler('POST', '/tirages', { corps })).statut).toBe(201)
  })

  it('ne demande rien pour lire, se désinscrire, confirmer, tirer ou écrire', async () => {
    const { kg, groupe, organisateur } = await creerGroupe()
    const a = await appeler('POST', `/groupes/${groupe}/participants`, {
      corps: await corpsInscription(kg),
    })
    const avant = appelsVerif.length
    expect(
      (await appeler('GET', `/groupes/${groupe}`, { jeton: a.json.jeton, turnstile: null })).statut,
    ).toBe(200)
    expect((await appeler('GET', `/groupes/${groupe}/ouverture`, { turnstile: null })).statut).toBe(
      200,
    )
    expect(
      (
        await appeler('PUT', `/groupes/${groupe}/moi/idee`, {
          jeton: a.json.jeton,
          corps: { idee: null },
          turnstile: null,
        })
      ).statut,
    ).toBe(200)
    expect(
      (
        await appeler('DELETE', `/groupes/${groupe}/moi/mail`, {
          jeton: a.json.jeton,
          turnstile: null,
        })
      ).statut,
    ).toBe(204)
    expect(organisateur).toBeTruthy()
    expect(appelsVerif).toHaveLength(avant)
  })

  it('siteverify injoignable : 503 clair, rien de créé', async () => {
    sansReponse.echec = true
    const kg = await genererCleGroupe()
    const r = await appeler('POST', '/groupes', {
      corps: {
        evenement: await chiffrerChamp(kg, 'evenement', '{}'),
        reglages: { messagerie: true, maxParticipants: 5 },
      },
    })
    expect(r.statut).toBe(503)
    expect(r.json).toEqual({ erreur: 'verification-indisponible' })
  })

  it('sans secret Turnstile sur le Worker : 500 générique, jamais d’accès libre', async () => {
    const secret = env.TURNSTILE_SECRET
    vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      env.TURNSTILE_SECRET = undefined
      const kg = await genererCleGroupe()
      const r = await appeler('POST', '/groupes', {
        corps: {
          evenement: await chiffrerChamp(kg, 'evenement', '{}'),
          reglages: { messagerie: true, maxParticipants: 5 },
        },
      })
      expect(r.statut).toBe(500)
      expect(r.json).toEqual({ erreur: 'interne' })
    } finally {
      env.TURNSTILE_SECRET = secret
      vi.restoreAllMocks()
    }
  })
})

describe('sel des empreintes d’adresses', () => {
  it('sans sel : les routes mail refusent (500 générique) et rien ne part', async () => {
    const envoyes: string[] = []
    definirClientMail(() => ({ envoyer: async (m) => void envoyes.push(m.a) }))
    const { kg, groupe } = await creerGroupe()
    const a = await appeler('POST', `/groupes/${groupe}/participants`, {
      corps: await corpsInscription(kg),
    })
    const sel = env.SEL_ADRESSES
    vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      env.SEL_ADRESSES = undefined
      const mail = `c.${Date.now()}@exemple.test`
      const r = await appeler('PUT', `/groupes/${groupe}/moi/mail`, {
        jeton: a.json.jeton,
        corps: { mail },
      })
      expect(r.statut).toBe(500)
      expect(r.json).toEqual({ erreur: 'interne' })
      const i = await appeler('POST', `/groupes/${groupe}/participants`, {
        corps: await corpsInscription(kg, { mail }),
      })
      expect(i.statut).toBe(500)
      expect(envoyes).toEqual([])
    } finally {
      env.SEL_ADRESSES = sel
      vi.restoreAllMocks()
    }
  })
})

describe('journal des erreurs internes', () => {
  it('ne contient aucun détail de l’erreur, seulement qu’il y en a eu une', async () => {
    const espion = vi.spyOn(console, 'error').mockImplementation(() => {})
    const sel = env.SEL_ADRESSES
    try {
      env.SEL_ADRESSES = undefined
      const { kg, groupe } = await creerGroupe()
      const a = await appeler('POST', `/groupes/${groupe}/participants`, {
        corps: await corpsInscription(kg),
      })
      await appeler('PUT', `/groupes/${groupe}/moi/mail`, {
        jeton: a.json.jeton,
        corps: { mail: 'secret.visible@exemple.test' },
      })
      const lignes = espion.mock.calls.map((c) => String(c[0]))
      expect(lignes).toEqual([JSON.stringify({ message: 'erreur-interne' })])
    } finally {
      env.SEL_ADRESSES = sel
      vi.restoreAllMocks()
    }
  })
})
