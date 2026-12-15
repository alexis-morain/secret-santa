/* eslint-disable @typescript-eslint/no-explicit-any -- le JSON des interactions est inspecté librement */
import { env, exports } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { definirClientsBots, type ClientDiscord, type ResultatEnvoi } from './clients'
import { attendreTaches } from './taches'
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

const maintenant = () => String(Math.floor(Date.now() / 1000))

async function signer(corps: string, horodatage = maintenant()) {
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
interface Maj {
  application: string
  jeton: string
  corps: { content: string; components: any[]; allowed_mentions: unknown }
}
let mps: Mp[]
let majs: Maj[]
let refuses: Set<string>
let erreurs: Set<string>
let blocage: Promise<void> | null
let canal: string
let compteur = 0

beforeEach(async () => {
  await runInDurableObject(env.GARDE_BOTS.getByName('central'), (_i, e) => {
    e.storage.sql.exec('DELETE FROM creations')
  })
  mps = []
  majs = []
  refuses = new Set()
  erreurs = new Set()
  blocage = null
  compteur += 1
  canal = `chan${compteur}`
  const client: ClientDiscord = {
    envoyerMp: async (a, contenu): Promise<ResultatEnvoi> => {
      if (blocage) await blocage
      mps.push({ a, contenu })
      if (refuses.has(a)) return { ok: false, raison: 'ferme' }
      if (erreurs.has(a)) return { ok: false, raison: 'erreur' }
      return { ok: true }
    },
    mettreAJour: async (application, jeton, corps) => {
      majs.push({ application, jeton, corps })
    },
  }
  definirClientsBots({ discord: () => client })
})
afterEach(() => definirClientsBots({}))

const user = (id: string, nom: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  username: (nom ?? 'anonyme').toLowerCase(),
  global_name: nom,
  ...extra,
})

const commande = (
  options: { name: string; value: string }[] = [],
  de: any = user('1', 'Alice'),
  locale = 'fr',
  membre: Record<string, unknown> = {},
) =>
  envoyer({
    type: 2,
    id: 'i1',
    token: 't',
    application_id: '1234567890',
    channel_id: canal,
    locale,
    member: { user: de, ...membre },
    data: { name: 'secretsanta', options },
  })

const clic = (
  id: string,
  action: string,
  de: any,
  locale = 'fr',
  channel = canal,
  permissions = '0',
) =>
  envoyer({
    type: 3,
    id: 'i2',
    token: 'jeton-suivi',
    application_id: '1234567890',
    channel_id: channel,
    locale,
    member: { user: de, permissions },
    data: { custom_id: `ss:${id}:${action}`, component_type: 2 },
  })

const idPartie = (rep: any) =>
  /^ss:([A-Za-z0-9_-]{8}):j$/.exec(rep.json.data.components[0].components[0].custom_id)![1]!
const etat = (id: string) => env.PARTIES.getByName(nomPartie('dc', canal, id)).etat()
const libelles = (rep: any) =>
  rep.json.data.components.flatMap((l: any) => l.components).map((b: any) => b.label)

async function lancer(
  options: { name: string; value: string }[] = [
    { name: 'budget', value: '20 €' },
    { name: 'date', value: DATE },
  ],
) {
  const rep = await commande(options)
  return { rep, id: idPartie(rep) }
}
const inscrire = async (id: string, ...noms: string[]) => {
  for (const [i, n] of noms.entries()) await clic(id, 'j', user(String(i + 1), n))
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
          { 'X-Signature-Ed25519': 'ab'.repeat(32), 'X-Signature-Timestamp': maintenant() },
        )
      ).statut,
    ).toBe(401)
    expect(
      (
        await envoyer(
          { type: 1 },
          { 'X-Signature-Ed25519': 'zz', 'X-Signature-Timestamp': maintenant() },
        )
      ).statut,
    ).toBe(401)
    const signe = await signer(JSON.stringify({ type: 1 }))
    expect((await envoyer({ type: 2 }, signe)).statut).toBe(401)
    const autre = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair
    const h = maintenant()
    const sig = await crypto.subtle.sign(
      { name: 'Ed25519' },
      autre.privateKey,
      new TextEncoder().encode(h + JSON.stringify({ type: 1 })),
    )
    expect(
      (await envoyer({ type: 1 }, { 'X-Signature-Ed25519': hex(sig), 'X-Signature-Timestamp': h }))
        .statut,
    ).toBe(401)
    expect(mps).toEqual([])
  })

  it('rejeu : une requête bien signée mais vieille (ou du futur) de plus de 5 minutes est refusée', async () => {
    const corps = JSON.stringify({ type: 1 })
    const il = (secondes: number) => String(Math.floor(Date.now() / 1000) + secondes)
    for (const decalage of [-301, -3600, 301, 86_400]) {
      const r = await envoyer({ type: 1 }, await signer(corps, il(decalage)))
      expect(r.statut, `décalage ${decalage}`).toBe(401)
    }
    // Dans la fenêtre : accepté.
    expect((await envoyer({ type: 1 }, await signer(corps, il(-250)))).statut).toBe(200)
    expect((await envoyer({ type: 1 }, await signer(corps, il(250)))).statut).toBe(200)
    // Un horodatage qui n'est pas un nombre de secondes : refusé aussi.
    for (const h of ['1700000000abc', '', '-5', '1e12', '17000000000000']) {
      expect((await envoyer({ type: 1 }, await signer(corps, h))).statut, h).toBe(401)
    }
  })

  it('un message rejoué à l’identique, tard, ne crée aucune partie', async () => {
    const corps = JSON.stringify({
      type: 2,
      channel_id: canal,
      locale: 'fr',
      member: { user: user('1', 'Alice') },
      data: { name: 'secretsanta', options: [] },
    })
    const vieux = String(Math.floor(Date.now() / 1000) - 3600)
    const r = await exports.default.fetch(URL_DC, {
      method: 'POST',
      headers: await signer(corps, vieux),
      body: corps,
    })
    expect(r.status).toBe(401)
  })

  it('503 proprement tant que la clé publique ou le jeton ne sont pas posés', async () => {
    // La clé est une var publique : ses types générés sont littéraux, d'où l'écriture élargie.
    const modifiable = env as { DISCORD_PUBLIC_KEY: string }
    const cle = modifiable.DISCORD_PUBLIC_KEY
    try {
      modifiable.DISCORD_PUBLIC_KEY = ''
      const r = await envoyer({ type: 1 })
      expect(r.statut).toBe(503)
      expect(r.json).toEqual({ erreur: 'bot-non-configure' })
    } finally {
      modifiable.DISCORD_PUBLIC_KEY = cle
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
    expect(libelles(rep)).toEqual(['Je participe', 'Je me retire', 'Tirer', 'Annuler'])
    const ids = rep.json.data.components
      .flatMap((l: any) => l.components)
      .map((b: any) => b.custom_id)
    expect(ids).toEqual(['j', 'q', 't', 'a'].map((a) => `ss:${id}:${a}`))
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

  it('la langue se choisit au lancement (option « langue »), défaut : celle du lanceur', async () => {
    const choisie = await commande([{ name: 'langue', value: 'en' }])
    expect(libelles(choisie)).toEqual(['I’m in', 'Leave', 'Draw', 'Cancel'])
    const defaut = await commande([], user('1', 'Alice'), 'en-US')
    expect(libelles(defaut)).toEqual(['I’m in', 'Leave', 'Draw', 'Cancel'])
    const francais = await commande([{ name: 'langue', value: 'fr' }], user('1', 'Alice'), 'en-GB')
    expect(libelles(francais)).toEqual(['Je participe', 'Je me retire', 'Tirer', 'Annuler'])
  })

  it('une date passée : créée sans date, et le dit', async () => {
    const rep = await commande([{ name: 'date', value: '2020-01-01' }])
    expect(rep.json.data.content).not.toContain('Date :')
    expect(rep.json.data.content).toContain('date est passée ou invalide')
  })

  it('plafond : 5 parties par heure et par utilisateur, la sixième est refusée à lui seul', async () => {
    const de = user('42', 'Zoé')
    for (let i = 0; i < 5; i++) expect((await commande([], de)).json.data.components).toBeDefined()
    const sixieme = await commande([], de)
    expect(sixieme.json.data.flags).toBe(64)
    expect(sixieme.json.data.content).toContain('Trop de parties lancées')
    expect(sixieme.json.data.components).toBeUndefined()
    expect((await commande([], user('43', 'Bob'))).json.data.components).toBeDefined()
  })

  it('noms : pseudo du serveur, nom affiché, identifiant ; sans rien « Participant n »', async () => {
    const { id } = await lancer()
    await clic(id, 'j', { ...user('2', 'Bob'), id: '2' })
    await clic(id, 'j', { id: '3', username: 'zed', global_name: null })
    await clic(id, 'j', { id: '4', username: '', global_name: null })
    expect((await etat(id))!.inscrits.map((i) => i.nom)).toEqual(['Bob', 'zed', 'Participant 3'])
  })

  it('homonymes : « Nom (@identifiant) » plutôt que « (2) »', async () => {
    const { id } = await lancer()
    await clic(id, 'j', { id: '2', username: 'alexd', global_name: 'Alex' })
    await clic(id, 'j', { id: '3', username: 'alexm', global_name: 'Alex' })
    expect((await etat(id))!.inscrits.map((i) => i.nom)).toEqual(['Alex', 'Alex (@alexm)'])
  })
})

describe('boutons rapides (réponse tout de suite)', () => {
  it('Je participe : aucun message privé de test, inscription, message mis à jour (type 7)', async () => {
    const { id } = await lancer()
    const r = await clic(id, 'j', user('2', 'Bob'))
    expect(r.json.type).toBe(7)
    expect(r.json.data.content).toContain('Inscrits (1) : Bob')
    expect(mps).toEqual([])
    const r2 = await clic(id, 'j', user('3', 'Chloé'))
    expect(r2.json.data.content).toContain('Inscrits (2) : Bob, Chloé')
    const r3 = await clic(id, 'q', user('2', 'Bob'))
    expect(r3.json.data.content).toContain('Inscrits (1) : Chloé')
    expect(mps).toEqual([])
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

  it('seul celui qui a lancé ou un administrateur tire ou annule ; trois participants au moins', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob')
    const trop = await clic(id, 't', user('1', 'Alice'))
    expect(trop.json.data.flags).toBe(64)
    expect(trop.json.data.content).toContain('au moins 3')
    await clic(id, 'j', user('3', 'Chloé'))
    const non = await clic(id, 't', user('2', 'Bob'))
    expect(non.json.data.content).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
    const non2 = await clic(id, 'a', user('2', 'Bob'))
    expect(non2.json.data.content).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
    expect((await etat(id))!.etat).toBe('ouverte')
  })

  it('un administrateur (MANAGE_GUILD, MANAGE_MESSAGES, ADMINISTRATOR) peut annuler ; sans permission, non', async () => {
    for (const permissions of ['32', '8192', '8']) {
      const { id } = await lancer()
      const r = await clic(id, 'a', user('9', 'Admin'), 'fr', canal, permissions)
      expect(r.json.type, permissions).toBe(7)
      expect(r.json.data.content).toContain('Partie annulée')
      expect(r.json.data.components).toEqual([])
    }
    const { id } = await lancer()
    for (const permissions of ['0', '1024', 'pas-un-nombre']) {
      const r = await clic(id, 'a', user('9', 'Admin'), 'fr', canal, permissions)
      expect(r.json.data.flags, permissions).toBe(64)
    }
  })

  it('annuler : le message le dit, plus de boutons', async () => {
    const { id } = await lancer()
    const r = await clic(id, 'a', user('1', 'Alice'))
    expect(r.json.type).toBe(7)
    expect(r.json.data.content).toContain('Partie annulée')
    expect(r.json.data.components).toEqual([])
  })
})

describe('échappement des noms', () => {
  it('markdown, mentions, salons, emojis et liens de prénom sont neutralisés ; aucune mention ne passe', async () => {
    const { id } = await lancer()
    const noms = [
      '**gras** @everyone',
      '<@123456>',
      '<#98765>',
      '<:blob:555>',
      '[clique](https://exemple.test)',
      '<t:1700000000>',
    ]
    let dernier: any
    for (const [i, n] of noms.entries())
      dernier = await clic(id, 'j', { id: String(10 + i), username: `u${i}`, global_name: n })
    const c: string = dernier.json.data.content
    expect(c).toContain('\\*\\*gras\\*\\*')
    expect(c).not.toMatch(/<@|<#|<:|<t:/)
    expect(c).not.toMatch(/(?<!\\)\]\(/)
    expect(c).toContain('\\[clique\\]\\(https://exemple.test\\)')
    expect(c).not.toContain('@everyone')
    expect(dernier.json.data.allowed_mentions).toEqual({ parse: [] })
  })

  it('le nom de l’organisateur est neutralisé dans les messages à lui seul', async () => {
    const rep = await commande([], { id: '1', username: 'orga', global_name: '<@999> **boss**' })
    const id = idPartie(rep)
    const r = await clic(id, 't', user('2', 'Bob'))
    expect(r.json.data.flags).toBe(64)
    expect(r.json.data.content).not.toMatch(/<@/)
    expect(r.json.data.content).toContain('\\*\\*boss\\*\\*')
    expect(r.json.data.allowed_mentions).toEqual({ parse: [] })
  })

  it('les cibles des messages privés sont aussi neutralisées', async () => {
    const { id } = await lancer()
    await clic(id, 'j', user('1', 'Alice'))
    await clic(id, 'j', user('2', '<@777>'))
    await clic(id, 'j', user('3', 'Chloé'))
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
    expect(mps.map((m) => m.contenu).join('\n')).not.toMatch(/<@/)
  })
})

describe('tirer et renvoyer : acquittement, puis messages privés, puis mise à jour', () => {
  it('répond tout de suite (type 6) sans attendre les messages privés, puis met le message à jour par le webhook de suivi', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé', 'David')
    let debloquer: () => void = () => {}
    blocage = new Promise<void>((r) => (debloquer = r))
    const r = await clic(id, 't', user('1', 'Alice'))
    expect(r.json).toEqual({ type: 6 })
    // Les messages privés attendent encore, rien n'est mis à jour.
    expect(mps).toEqual([])
    expect(majs).toEqual([])
    debloquer()
    await attendreTaches()
    expect(mps.map((m) => m.a).sort()).toEqual(['1', '2', '3', '4'])
    expect(majs).toHaveLength(1)
    expect(majs[0]).toMatchObject({ application: '1234567890', jeton: 'jeton-suivi' })
    expect(majs[0]!.corps.content).toContain(
      'Tirage fait. 4 participants : chacun a reçu son message privé.',
    )
    expect(majs[0]!.corps.components).toEqual([])
    expect(majs[0]!.corps.allowed_mentions).toEqual({ parse: [] })
    expect(majs[0]!.corps.content).not.toMatch(/tu offres/)
  })

  it('chacun reçoit sa cible en privé : jamais soi-même, jamais deux fois la même, avec budget et site', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé', 'David')
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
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

  it('le refus (pas autorisé, pas assez de monde) reste immédiat, sans acquittement ni message privé', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob')
    const r = await clic(id, 't', user('1', 'Alice'))
    expect(r.json.type).toBe(4)
    await attendreTaches()
    expect(mps).toEqual([])
    expect(majs).toEqual([])
  })

  it('un administrateur tire quand le lanceur est absent', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé')
    const r = await clic(id, 't', user('9', 'Admin'), 'fr', canal, '32')
    expect(r.json).toEqual({ type: 6 })
    await attendreTaches()
    expect((await etat(id))!.etat).toBe('tiree')
    expect(mps).toHaveLength(3)
  })

  it('messages privés fermés : le public dit lesquels, pourquoi, quoi faire ; Renvoyer réessaie sans retirer', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé')
    refuses.add('3')
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
    const c = majs[0]!.corps.content
    expect(c).toContain('Messages privés pas reçus : Chloé (messages privés fermés).')
    expect(c).toContain('ouvre ses messages privés pour ce serveur')
    expect(c).toContain('« Renvoyer les messages »')
    expect(
      majs[0]!.corps.components.flatMap((l: any) => l.components).map((b: any) => b.custom_id),
    ).toEqual([`ss:${id}:r`])
    expect((await etat(id))!.inscrits.find((i) => i.id === '3')!.echec).toBe('ferme')
    refuses.clear()
    mps.length = 0
    majs.length = 0
    const r2 = await clic(id, 'r', user('1', 'Alice'))
    expect(r2.json).toEqual({ type: 6 })
    await attendreTaches()
    expect(mps.map((m) => m.a)).toEqual(['3'])
    expect(majs[0]!.corps.content).toContain('chacun a reçu')
    expect((await etat(id))!.etat).toBe('tiree')
  })

  it('une erreur d’envoi (pas « fermé ») est dite comme telle', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé')
    erreurs.add('2')
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
    expect(majs[0]!.corps.content).toContain('Bob (erreur d’envoi)')
  })

  it('Renvoyer : lanceur ou administrateur seulement, et pas avant le tirage', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé')
    expect((await clic(id, 'r', user('1', 'Alice'))).json.data.content).toContain('pas encore fait')
    refuses.add('3')
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
    const non = await clic(id, 'r', user('2', 'Bob'))
    expect(non.json.data.content).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
  })

  it('un second appui sur Tirer : « déjà fait », sans nouveau message privé', async () => {
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé')
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
    mps.length = 0
    const r = await clic(id, 't', user('1', 'Alice'))
    expect(r.json.data.content).toContain('déjà fait')
    await attendreTaches()
    expect(mps).toEqual([])
  })
})

describe('copy neutre et discrétion', () => {
  it('aucune écriture inclusive ni tiret cadratin', async () => {
    const { rep, id } = await lancer()
    const textes = [rep.json.data.content]
    textes.push((await clic(id, 'j', user('2', 'Bob'))).json.data.content)
    textes.push((await clic(id, 'q', user('2', 'Bob'))).json.data.content)
    textes.push((await clic(id, 't', user('2', 'Bob'))).json.data.content)
    for (const t of textes) expect(t).not.toMatch(/·|—/)
  })

  it('aucun journal ne contient de prénom', async () => {
    const espion = vi.spyOn(console, 'log').mockImplementation(() => {})
    const erreursLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { id } = await lancer()
    await inscrire(id, 'Alice', 'Bob', 'Chloé')
    await clic(id, 't', user('1', 'Alice'))
    await attendreTaches()
    expect([...espion.mock.calls, ...erreursLog.mock.calls].flat().join(' ')).not.toMatch(
      /Alice|Bob|Chloé/,
    )
    espion.mockRestore()
    erreursLog.mockRestore()
  })
})
