/* eslint-disable @typescript-eslint/no-explicit-any -- le JSON des interactions est inspecté librement */
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { definirClientsBots, type ClientDiscord } from './clients'
import { nomPartie } from './types'

const URL_DC = 'https://exemple.test/secretsanta/api/discord'
const JOUR = 86_400_000
const DATE = new Date(Date.now() + 20 * JOUR).toISOString().slice(0, 10)
const DATE_LISIBLE = new Date(`${DATE}T00:00:00Z`).toLocaleDateString('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

let paire: CryptoKeyPair
const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((o) => o.toString(16).padStart(2, '0')).join('')

beforeAll(async () => {
  paire = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  // La clé publique (une var du Worker) est celle de la paire de test.
  ;(env as { DISCORD_PUBLIC_KEY: string }).DISCORD_PUBLIC_KEY = hex(
    (await crypto.subtle.exportKey('raw', paire.publicKey)) as ArrayBuffer,
  )
})

async function signer(corps: string, horodatage = '1700000000') {
  const sig = await crypto.subtle.sign(
    { name: 'Ed25519' },
    paire.privateKey,
    new TextEncoder().encode(horodatage + corps),
  )
  return { 'X-Signature-Ed25519': hex(sig), 'X-Signature-Timestamp': horodatage }
}

async function envoyer(interaction: unknown, entetes?: Record<string, string>) {
  const corps = JSON.stringify(interaction)
  const r = await exports.default.fetch(URL_DC, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '10.9.1.1',
      ...(entetes ?? (await signer(corps))),
    },
    body: corps,
  })
  const texte = await r.text()
  return { statut: r.status, texte, json: texte ? (JSON.parse(texte) as any) : null }
}

interface Mp {
  a: string
  contenu: string
}
let mps: Mp[]
let refuses: Set<string>
let canal: string
let compteur = 0

beforeEach(() => {
  mps = []
  refuses = new Set()
  compteur += 1
  canal = `chan${compteur}`
  const client: ClientDiscord = {
    envoyerMp: async (a, contenu) => {
      mps.push({ a, contenu })
      return !refuses.has(a)
    },
  }
  definirClientsBots({ discord: () => client })
})
afterEach(() => definirClientsBots({}))

const user = (id: string, nom: string, extra: Record<string, unknown> = {}) => ({
  id,
  username: nom.toLowerCase(),
  global_name: nom,
  ...extra,
})

const commande = (
  options: { name: string; value: string }[] = [],
  de = user('1', 'Alice'),
  locale = 'fr',
) =>
  envoyer({
    type: 2,
    id: 'i1',
    token: 't',
    channel_id: canal,
    locale,
    member: { user: de },
    data: { name: 'secretsanta', options },
  })

const clic = (
  id: string,
  action: string,
  de: ReturnType<typeof user>,
  locale = 'fr',
  channel = canal,
) =>
  envoyer({
    type: 3,
    id: 'i2',
    token: 't',
    channel_id: channel,
    locale,
    member: { user: de },
    data: { custom_id: `ss:${id}:${action}`, component_type: 2 },
  })

const idPartie = (rep: any) =>
  /^ss:([A-Za-z0-9_-]{8}):j$/.exec(rep.json.data.components[0].components[0].custom_id)![1]!
const etat = (id: string) => env.PARTIES.getByName(nomPartie('dc', canal, id)).etat()

async function lancer(
  options: { name: string; value: string }[] = [
    { name: 'budget', value: '20 €' },
    { name: 'date', value: DATE },
  ],
) {
  const rep = await commande(options)
  return { rep, id: idPartie(rep) }
}

describe('endpoint d’interactions Discord : accès', () => {
  it('répond au PING (type 1) quand la signature est bonne', async () => {
    const r = await envoyer({ type: 1 })
    expect(r.statut).toBe(200)
    expect(r.json).toEqual({ type: 1 })
  })

  it('refuse (401) sans signature, avec une mauvaise, ou un corps modifié', async () => {
    expect((await envoyer({ type: 1 }, {})).statut).toBe(401)
    expect(
      (
        await envoyer(
          { type: 1 },
          { 'X-Signature-Ed25519': 'ab'.repeat(32), 'X-Signature-Timestamp': '1' },
        )
      ).statut,
    ).toBe(401)
    expect(
      (await envoyer({ type: 1 }, { 'X-Signature-Ed25519': 'zz', 'X-Signature-Timestamp': '1' }))
        .statut,
    ).toBe(401)
    const signe = await signer(JSON.stringify({ type: 1 }))
    expect((await envoyer({ type: 2 }, signe)).statut).toBe(401)
    const autre = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair
    const sig = await crypto.subtle.sign(
      { name: 'Ed25519' },
      autre.privateKey,
      new TextEncoder().encode('1' + JSON.stringify({ type: 1 })),
    )
    expect(
      (
        await envoyer(
          { type: 1 },
          { 'X-Signature-Ed25519': hex(sig), 'X-Signature-Timestamp': '1' },
        )
      ).statut,
    ).toBe(401)
    expect(mps).toEqual([])
  })

  it('503 proprement tant que la clé publique ou le jeton ne sont pas posés', async () => {
    const cle = env.DISCORD_PUBLIC_KEY
    try {
      env.DISCORD_PUBLIC_KEY = ''
      const r = await envoyer({ type: 1 })
      expect(r.statut).toBe(503)
      expect(r.json).toEqual({ erreur: 'bot-non-configure' })
    } finally {
      env.DISCORD_PUBLIC_KEY = cle
    }
    const jeton = env.DISCORD_BOT_TOKEN
    try {
      env.DISCORD_BOT_TOKEN = undefined
      expect((await envoyer({ type: 1 })).statut).toBe(503)
    } finally {
      env.DISCORD_BOT_TOKEN = jeton
    }
  })

  it('un corps qui n’est pas du JSON ou un type inconnu : 400, rien ne plante', async () => {
    const corps = 'pas du json'
    const r = await exports.default.fetch(URL_DC, {
      method: 'POST',
      headers: await signer(corps),
      body: corps,
    })
    expect(r.status).toBe(400)
    expect((await envoyer({ type: 99 })).statut).toBe(400)
  })
})

describe('/secretsanta', () => {
  it('répond avec le message, budget, date et les quatre boutons', async () => {
    const { rep, id } = await lancer()
    expect(rep.json.type).toBe(4)
    expect(rep.json.data.content).toContain('Budget : 20 €')
    expect(rep.json.data.content).toContain(DATE_LISIBLE)
    expect(rep.json.data.allowed_mentions).toEqual({ parse: [] })
    const boutons = rep.json.data.components.flatMap((l: any) => l.components)
    expect(boutons.map((b: any) => b.label)).toEqual([
      'Je participe',
      'Je me retire',
      'Tirer',
      'Annuler',
    ])
    expect(boutons.map((b: any) => b.custom_id)).toEqual(
      ['j', 'q', 't', 'a'].map((a) => `ss:${id}:${a}`),
    )
    expect(await etat(id)).toMatchObject({
      organisateur: { id: '1', nom: 'Alice' },
      budget: '20 €',
      date: DATE,
    })
  })

  it('« aide » : réponse visible de lui seul (flags 64), pas de partie', async () => {
    const rep = await commande([{ name: 'budget', value: 'aide' }])
    expect(rep.json.data.flags).toBe(64)
    expect(rep.json.data.content).toContain('Pas d’exclusions')
    expect(rep.json.data.components).toBeUndefined()
  })

  it('le nom vient du pseudo du serveur, sinon du nom affiché, sinon de l’identifiant', async () => {
    const a = await commande([], { id: '5', username: 'zed', global_name: null } as never)
    expect(a.json.data.content).toContain('Secret Santa')
    const ida = idPartie(a)
    expect((await etat(ida))!.organisateur.nom).toBe('zed')
  })

  it('en anglais pour une locale anglaise', async () => {
    const rep = await commande([], user('1', 'Alice'), 'en-US')
    const labels = rep.json.data.components
      .flatMap((l: any) => l.components)
      .map((b: any) => b.label)
    expect(labels).toEqual(['I’m in', 'Leave', 'Draw', 'Cancel'])
  })

  it('une date passée : créée sans date, et le dit à lui seul', async () => {
    const rep = await commande([{ name: 'date', value: '2020-01-01' }])
    expect(rep.json.data.content).not.toContain('Date :')
    expect(rep.json.data.content).toContain('date est passée ou invalide')
  })
})

describe('boutons', () => {
  it('Je participe : un message privé de confirmation, inscription, message mis à jour (type 7)', async () => {
    const { id } = await lancer()
    const r = await clic(id, 'j', user('2', 'Bob'))
    expect(r.json.type).toBe(7)
    expect(r.json.data.content).toContain('Inscrits (1) : Bob')
    expect(mps).toEqual([{ a: '2', contenu: expect.stringContaining('Tu es inscrit') }])
    const r2 = await clic(id, 'j', user('3', 'Chloé'))
    expect(r2.json.data.content).toContain('Inscrits (2) : Bob, Chloé')
    const r3 = await clic(id, 'q', user('2', 'Bob'))
    expect(r3.json.data.content).toContain('Inscrits (1) : Chloé')
  })

  it('messages privés fermés : dit comment faire, à lui seul, et ne l’inscrit pas', async () => {
    const { id } = await lancer()
    refuses.add('2')
    const r = await clic(id, 'j', user('2', 'Bob'))
    expect(r.json.type).toBe(4)
    expect(r.json.data.flags).toBe(64)
    expect(r.json.data.content).toContain('Autorise les messages privés')
    expect((await etat(id))!.inscrits).toEqual([])
  })

  it('les noms ne cassent pas le message : markdown neutralisé, aucune mention', async () => {
    const { id } = await lancer()
    const r = await clic(id, 'j', user('2', '**gras** @everyone'))
    expect(r.json.data.content).toContain('\\*\\*gras\\*\\*')
    expect(r.json.data.allowed_mentions).toEqual({ parse: [] })
  })

  it('une partie inconnue ou d’un autre salon : terminée, à lui seul', async () => {
    const r = await clic('zzzzzzzz', 'j', user('2', 'Bob'))
    expect(r.json.data.flags).toBe(64)
    expect(r.json.data.content).toContain('terminée ou n’existe plus')
    const { id } = await lancer()
    const autre = await clic(id, 'j', user('2', 'Bob'), 'fr', 'autre-salon')
    expect(autre.json.data.content).toContain('terminée ou n’existe plus')
  })

  it('des données de bouton mal formées : 400', async () => {
    for (const custom_id of ['', 'ss', 'ss:../x:j', 'zz:abcd1234:j', 'ss:abcd1234:z']) {
      const r = await envoyer({
        type: 3,
        channel_id: canal,
        member: { user: user('2', 'Bob') },
        data: { custom_id },
      })
      expect(r.statut).toBe(400)
    }
  })

  it('seul celui qui a lancé tire ou annule ; trois inscrits au moins', async () => {
    const { id } = await lancer()
    for (const [i, n] of ['Alice', 'Bob'].entries()) await clic(id, 'j', user(String(i + 1), n))
    const trop = await clic(id, 't', user('1', 'Alice'))
    expect(trop.json.data.flags).toBe(64)
    expect(trop.json.data.content).toContain('au moins 3')
    await clic(id, 'j', user('3', 'Chloé'))
    const non = await clic(id, 't', user('2', 'Bob'))
    expect(non.json.data.content).toBe('Seul·e Alice peut faire ça.')
    const non2 = await clic(id, 'a', user('2', 'Bob'))
    expect(non2.json.data.content).toBe('Seul·e Alice peut faire ça.')
    expect((await etat(id))!.etat).toBe('ouverte')
  })

  it('tirer : chacun reçoit sa cible en privé, le salon ne voit aucune paire', async () => {
    const { id } = await lancer()
    for (const [i, n] of ['Alice', 'Bob', 'Chloé', 'David'].entries())
      await clic(id, 'j', user(String(i + 1), n))
    mps.length = 0
    const r = await clic(id, 't', user('1', 'Alice'))
    expect(r.json.type).toBe(7)
    expect(r.json.data.content).toContain(
      'Tirage fait. 4 participants : chacun a reçu son message privé.',
    )
    expect(r.json.data.components).toEqual([])
    expect(r.json.data.content).not.toMatch(/tu offres/)
    expect(mps.map((m) => m.a).sort()).toEqual(['1', '2', '3', '4'])
    const noms = new Map([
      ['1', 'Alice'],
      ['2', 'Bob'],
      ['3', 'Chloé'],
      ['4', 'David'],
    ])
    const cibles = new Set<string>()
    for (const m of mps) {
      const x = /tu offres un cadeau à (.+)\./.exec(m.contenu)!
      expect(x[1]).not.toBe(noms.get(m.a))
      cibles.add(x[1]!)
      expect(m.contenu).toContain('Budget : 20 €.')
      expect(m.contenu).toContain('https://alexis.morain.fr/secretsanta/')
    }
    expect(cibles.size).toBe(4)
  })

  it('un message privé qui ne part pas : le dit, bouton Renvoyer, qui réessaie sans retirer', async () => {
    const { id } = await lancer()
    for (const [i, n] of ['Alice', 'Bob', 'Chloé'].entries())
      await clic(id, 'j', user(String(i + 1), n))
    refuses.add('3')
    const r = await clic(id, 't', user('1', 'Alice'))
    expect(r.json.data.content).toContain('Messages privés pas encore reçus : Chloé')
    const boutons = r.json.data.components.flatMap((l: any) => l.components)
    expect(boutons.map((b: any) => b.custom_id)).toEqual([`ss:${id}:r`])
    refuses.clear()
    mps.length = 0
    const r2 = await clic(id, 'r', user('1', 'Alice'))
    expect(mps.map((m) => m.a)).toEqual(['3'])
    expect(r2.json.data.content).toContain('chacun a reçu')
  })

  it('annuler : le message le dit, plus de boutons', async () => {
    const { id } = await lancer()
    const r = await clic(id, 'a', user('1', 'Alice'))
    expect(r.json.type).toBe(7)
    expect(r.json.data.content).toContain('Partie annulée')
    expect(r.json.data.components).toEqual([])
  })
})

describe('discrétion', () => {
  it('aucun journal ne contient de prénom', async () => {
    const espion = vi.spyOn(console, 'log').mockImplementation(() => {})
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { id } = await lancer()
    for (const [i, n] of ['Alice', 'Bob', 'Chloé'].entries())
      await clic(id, 'j', user(String(i + 1), n))
    await clic(id, 't', user('1', 'Alice'))
    expect([...espion.mock.calls, ...erreurs.mock.calls].flat().join(' ')).not.toMatch(
      /Alice|Bob|Chloé/,
    )
    espion.mockRestore()
    erreurs.mockRestore()
  })
})
