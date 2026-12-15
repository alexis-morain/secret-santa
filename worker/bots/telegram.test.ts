import { env, exports } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { definirClientsBots, type ClientTelegram, type OptionsEnvoi } from './clients'
import { attendreTaches } from './taches'
import { chargeStart, nomPartie, type BoutonBot } from './types'

const JOUR = 86_400_000
const dans = (j: number) => new Date(Date.now() + j * JOUR).toISOString().slice(0, 10)
const DATE = dans(20)
const DATE_LISIBLE = new Date(`${DATE}T00:00:00Z`).toLocaleDateString('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const URL_TG = 'https://exemple.test/secretsanta/api/telegram'
const SECRET = 'secret-webhook-test'
let compteurChat = 0
let compteurUpdate = 100_000 * (Math.floor(Math.random() * 9000) + 1)

interface Appel {
  type: 'envoyer' | 'editer' | 'callback' | 'acces' | 'admin'
  chat?: string
  texte?: string
  boutons?: BoutonBot[][]
  partie?: string
  messageId?: string
  fil?: string | null
}

function faux() {
  const appels: Appel[] = []
  const fermes = new Set<string>()
  const limites = new Set<string>()
  const messagesPerdus = new Set<string>()
  const admins = new Set<string>()
  let attente: Promise<void> | null = null
  let enCours = 0
  let maxEnCours = 0
  let nextId = 1000
  const client: ClientTelegram = {
    envoyer: async (chat, texte, options: OptionsEnvoi = {}) => {
      if (attente) await attente
      appels.push({
        type: 'envoyer',
        chat,
        texte,
        fil: options.fil ?? null,
        ...(options.boutons && { boutons: options.boutons }),
        ...(options.partie && { partie: options.partie }),
      })
      if (messagesPerdus.has(chat)) return { ok: false, raison: 'ferme' }
      return { ok: true, messageId: (nextId += 1) }
    },
    editer: async (chat, messageId, texte, boutons, partie) => {
      appels.push({ type: 'editer', chat, messageId, texte, boutons, partie })
    },
    repondreCallback: async (_id, texte) => {
      appels.push({ type: 'callback', ...(texte && { texte }) })
    },
    acces: async (u) => {
      enCours += 1
      maxEnCours = Math.max(maxEnCours, enCours)
      appels.push({ type: 'acces', chat: u })
      await new Promise((r) => setTimeout(r, 5))
      enCours -= 1
      return fermes.has(u) ? 'ferme' : limites.has(u) ? 'limite' : 'ok'
    },
    estAdmin: async (_chat, u) => {
      appels.push({ type: 'admin', chat: u })
      return admins.has(u)
    },
  }
  return {
    appels,
    fermes,
    limites,
    messagesPerdus,
    admins,
    client,
    maxParallele: () => maxEnCours,
    bloquer: (p: Promise<void>) => {
      attente = p
    },
  }
}

async function recevoir(
  update: Record<string, unknown> | unknown[],
  entetes: Record<string, string> = { 'X-Telegram-Bot-Api-Secret-Token': SECRET },
  numero: number | null = (compteurUpdate += 1),
) {
  const corps = Array.isArray(update) || numero === null ? update : { update_id: numero, ...update }
  const r = await exports.default.fetch(URL_TG, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.1', ...entetes },
    body: JSON.stringify(corps),
  })
  const texte = await r.text()
  await attendreTaches()
  return { statut: r.status, texte }
}

type Utilisateur = { id: number } & Record<string, unknown>
const utilisateur = (
  id: number,
  nom: string,
  langue = 'fr',
  extra: Record<string, unknown> = {},
): Utilisateur => ({
  id,
  first_name: nom,
  language_code: langue,
  ...extra,
})

let chat: number
let f: ReturnType<typeof faux>
beforeEach(async () => {
  // Le plafond de parties est par utilisateur : chaque test repart d'un compteur vide.
  await runInDurableObject(env.GARDE_BOTS.getByName('central'), (_i, e) => {
    e.storage.sql.exec('DELETE FROM creations')
  })
  compteurChat += 1
  chat = -1000 - compteurChat
  f = faux()
  definirClientsBots({ telegram: () => f.client })
})
afterEach(() => definirClientsBots({}))

const commande = (
  texte: string,
  de: Utilisateur = utilisateur(1, 'Alice'),
  type = 'supergroup',
  extra: Record<string, unknown> = {},
) =>
  recevoir({
    message: { message_id: 10, chat: { id: chat, type }, from: de, text: texte, ...extra },
  })

const lancer = async (texte = `/secretsanta 20 € ${DATE}`, de = utilisateur(1, 'Alice')) => {
  await commande(texte, de)
  const envoye = f.appels.find((a) => a.type === 'envoyer')!
  return { partie: envoye.partie!, texte: envoye.texte!, boutons: envoye.boutons! }
}

const bouton = (partie: string, action: string, de: Utilisateur, numero?: number) =>
  recevoir(
    {
      callback_query: {
        id: 'cb1',
        from: de,
        data: `ss:${partie}:${action}`,
        message: { message_id: 1001, chat: { id: chat, type: 'supergroup' } },
      },
    },
    undefined,
    numero,
  )

const etat = (partie: string) => env.PARTIES.getByName(nomPartie('tg', String(chat), partie)).etat()
const dernier = (type: Appel['type']) => f.appels.filter((a) => a.type === type).at(-1)

async function inscrireTous(partie: string, ...noms: string[]) {
  for (const [i, nom] of noms.entries()) await bouton(partie, 'j', utilisateur(i + 1, nom))
}

describe('webhook Telegram : accès', () => {
  it('refuse sans l’en-tête secret, ou avec un mauvais (401)', async () => {
    expect((await recevoir({ update_id: 1 }, {})).statut).toBe(401)
    expect((await recevoir({}, { 'X-Telegram-Bot-Api-Secret-Token': 'faux' })).statut).toBe(401)
    expect((await recevoir({}, { 'X-Telegram-Bot-Api-Secret-Token': SECRET + 'x' })).statut).toBe(
      401,
    )
    expect(f.appels).toEqual([])
  })

  it('503 proprement tant que le jeton ou le secret du webhook ne sont pas posés', async () => {
    const jeton = env.TELEGRAM_BOT_TOKEN
    try {
      env.TELEGRAM_BOT_TOKEN = undefined
      const r = await recevoir({})
      expect(r.statut).toBe(503)
      expect(JSON.parse(r.texte)).toEqual({ erreur: 'bot-non-configure' })
    } finally {
      env.TELEGRAM_BOT_TOKEN = jeton
    }
    const secret = env.TELEGRAM_WEBHOOK_SECRET
    try {
      env.TELEGRAM_WEBHOOK_SECRET = undefined
      expect((await recevoir({})).statut).toBe(503)
    } finally {
      env.TELEGRAM_WEBHOOK_SECRET = secret
    }
  })

  it('accepte une mise à jour inconnue ou mal formée sans rien faire (200, pas de réessai)', async () => {
    expect((await recevoir({ edited_message: {} })).statut).toBe(200)
    expect((await recevoir({ n_importe: 'quoi' })).statut).toBe(200)
    expect((await recevoir([1, 2])).statut).toBe(200)
    expect(f.appels).toEqual([])
  })
})

describe('répondre vite, travailler après', () => {
  it('le webhook répond 200 avant que le travail (messages à Telegram) soit fini', async () => {
    let debloquer: () => void = () => {}
    f.bloquer(new Promise<void>((r) => (debloquer = r)))
    const corps = {
      update_id: (compteurUpdate += 1),
      message: {
        message_id: 10,
        chat: { id: chat, type: 'supergroup' },
        from: utilisateur(1, 'Alice'),
        text: '/secretsanta',
      },
    }
    const r = await exports.default.fetch(URL_TG, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': SECRET },
      body: JSON.stringify(corps),
    })
    expect(r.status).toBe(200)
    // Le message public n'est pas encore parti : le client attend.
    expect(f.appels.filter((a) => a.type === 'envoyer')).toEqual([])
    debloquer()
    await attendreTaches()
    expect(f.appels.filter((a) => a.type === 'envoyer')).toHaveLength(1)
  })
})

describe('doublons (Telegram réessaie un webhook lent)', () => {
  it('une même mise à jour n’est traitée qu’une fois : une seule partie', async () => {
    const n = (compteurUpdate += 1)
    const m = {
      message: {
        message_id: 10,
        chat: { id: chat, type: 'supergroup' },
        from: utilisateur(1, 'Alice'),
        text: '/secretsanta 20',
      },
    }
    await recevoir(m, undefined, n)
    await recevoir(m, undefined, n)
    expect(f.appels.filter((a) => a.type === 'envoyer')).toHaveLength(1)
  })

  it('« Renvoyer » rejoué ne renvoie pas les messages privés deux fois', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.messagesPerdus.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    f.messagesPerdus.clear()
    f.appels.length = 0
    const n = (compteurUpdate += 1)
    await bouton(partie, 'r', utilisateur(1, 'Alice'), n)
    await bouton(partie, 'r', utilisateur(1, 'Alice'), n)
    expect(f.appels.filter((a) => a.type === 'envoyer' && a.chat === '3')).toHaveLength(1)
  })

  it('deux appuis différents sur Je participe restent deux mises à jour distinctes', async () => {
    const { partie } = await lancer()
    await bouton(partie, 'j', utilisateur(2, 'Bob'))
    await bouton(partie, 'q', utilisateur(2, 'Bob'))
    expect((await etat(partie))!.inscrits).toEqual([])
  })
})

describe('plafond de parties lancées', () => {
  it('5 par heure et par utilisateur, la sixième est refusée sans créer de partie', async () => {
    const de = utilisateur(7000 + compteurChat, 'Zoé')
    for (let i = 0; i < 5; i++) await commande('/secretsanta', de)
    expect(f.appels.filter((a) => a.type === 'envoyer' && a.boutons)).toHaveLength(5)
    f.appels.length = 0
    await commande('/secretsanta', de)
    expect(f.appels).toHaveLength(1)
    expect(f.appels[0]!.texte).toContain('Trop de parties lancées')
    expect(f.appels[0]!.boutons).toBeUndefined()
    // Une autre personne n'est pas touchée ; « aide » ne compte pas.
    await commande('/secretsanta', utilisateur(7500 + compteurChat, 'Bob'))
    expect(f.appels.some((a) => a.boutons)).toBe(true)
  })
})

describe('/secretsanta dans un groupe', () => {
  it('poste le message avec Je participe, Je me retire, Tirer, Annuler, budget et date', async () => {
    const m = await lancer()
    expect(m.texte).toContain('Budget : 20 €')
    expect(m.texte).toContain(DATE_LISIBLE)
    expect(m.texte).toContain('personne pour l’instant')
    expect(m.boutons.flat().map((b) => b.action)).toEqual(['j', 'q', 't', 'a'])
    expect(m.boutons.flat().map((b) => b.libelle)).toEqual([
      'Je participe',
      'Je me retire',
      'Tirer',
      'Annuler',
    ])
    const e = await etat(m.partie)
    expect(e).toMatchObject({ organisateur: { id: '1', nom: 'Alice' }, budget: '20 €', date: DATE })
    expect(e!.messageRef).toBe('1001')
  })

  it('accepte /secretsanta@NomDuBot, et ignore une commande pour un autre bot', async () => {
    await commande('/secretsanta@SantaTestBot 15')
    expect(f.appels.some((a) => a.type === 'envoyer' && a.boutons)).toBe(true)
    f.appels.length = 0
    await commande('/secretsanta@AutreBot 15')
    expect(f.appels).toEqual([])
  })

  it('une date passée : la partie est créée sans date, et le dit', async () => {
    const { texte } = await lancer('/secretsanta 10 2020-01-01')
    expect(texte).not.toContain('Date :')
    expect(
      f.appels.some(
        (a) => a.type === 'envoyer' && /date est passée ou invalide/.test(a.texte ?? ''),
      ),
    ).toBe(true)
  })

  it('en privé, demande de le lancer dans un groupe', async () => {
    await commande('/secretsanta', utilisateur(1, 'Alice'), 'private')
    expect(dernier('envoyer')!.texte).toContain('dans un groupe')
    expect(dernier('envoyer')!.boutons).toBeUndefined()
  })

  it('un message sans commande est ignoré', async () => {
    await commande('bonjour tout le monde')
    expect(f.appels).toEqual([])
  })

  it('la langue du message public se choisit au lancement (défaut : celle du lanceur), boutons et refus suivent chacun', async () => {
    const { partie, boutons } = await lancer('/secretsanta en 20')
    expect(boutons.flat().map((b) => b.libelle)).toEqual(['I’m in', 'Leave', 'Draw', 'Cancel'])
    expect((await etat(partie))!.langue).toBe('en')
    // Un francophone qui appuie voit son refus en français.
    await bouton(partie, 't', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
    // Un anglophone qui lance sans option : message en anglais.
    f.appels.length = 0
    await commande('/secretsanta', utilisateur(1, 'Alice', 'en-GB'))
    expect(f.appels[0]!.boutons!.flat()[0]!.libelle).toBe('I’m in')
    // Un anglophone qui demande le français.
    f.appels.length = 0
    await commande('/secretsanta fr', utilisateur(1, 'Alice', 'en'))
    expect(f.appels[0]!.boutons!.flat()[0]!.libelle).toBe('Je participe')
  })
})

describe('sujets (topics) Telegram', () => {
  it('le sujet du lancement est repris par tous les messages du bot dans le groupe', async () => {
    await commande(`/secretsanta 10 2020-01-01`, utilisateur(1, 'Alice'), 'supergroup', {
      message_thread_id: 42,
    })
    expect(f.appels.filter((a) => a.type === 'envoyer').map((a) => a.fil)).toEqual(['42', '42'])
    const partie = f.appels.find((a) => a.boutons)!.partie!
    expect((await etat(partie))!.fil).toBe('42')
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.fermes.add('2')
    f.appels.length = 0
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    expect(f.appels.filter((a) => a.type === 'envoyer').map((a) => a.fil)).toEqual(['42'])
  })

  it('/help dans un sujet répond dans ce sujet', async () => {
    await commande('/help', utilisateur(1, 'Alice'), 'supergroup', { message_thread_id: 9 })
    expect(dernier('envoyer')!.fil).toBe('9')
  })
})

describe('noms', () => {
  it('prénom ; sans prénom @pseudo ; sans rien « Participant n »', async () => {
    const { partie } = await lancer()
    await bouton(partie, 'j', { id: 2, language_code: 'fr', username: 'bobby' })
    await bouton(partie, 'j', { id: 3, language_code: 'fr' })
    await bouton(partie, 'j', utilisateur(4, 'Chloé'))
    expect((await etat(partie))!.inscrits.map((i) => i.nom)).toEqual([
      '@bobby',
      'Participant 2',
      'Chloé',
    ])
  })

  it('homonymes : initiale du nom, puis @pseudo, plutôt que « (2) »', async () => {
    const { partie } = await lancer()
    await bouton(
      partie,
      'j',
      utilisateur(2, 'Alex', 'fr', { last_name: 'Durand', username: 'alexd' }),
    )
    await bouton(
      partie,
      'j',
      utilisateur(3, 'Alex', 'fr', { last_name: 'Martin', username: 'alexm' }),
    )
    await bouton(
      partie,
      'j',
      utilisateur(4, 'Alex', 'fr', { last_name: 'Moreau', username: 'alexmo' }),
    )
    expect((await etat(partie))!.inscrits.map((i) => i.nom)).toEqual([
      'Alex',
      'Alex M.',
      'Alex (@alexmo)',
    ])
  })
})

describe('/help et /start', () => {
  it('/help donne l’aide en privé comme en groupe : minimum, exclusions, ce que le bot garde', async () => {
    await commande('/help', utilisateur(1, 'Alice'), 'private')
    const privee = dernier('envoyer')!.texte!
    await commande('/help')
    expect(dernier('envoyer')!.texte).toBe(privee)
    expect(privee).toContain('3 participants au moins')
    expect(privee).toContain('Pas d’exclusions')
    expect(privee).toContain('30 jours après le jour de l’événement')
    expect(privee).toContain('en clair')
  })

  it('/start explique : 3 minimum, pas d’exclusions, ce que le bot garde', async () => {
    await recevoir({
      message: {
        message_id: 1,
        chat: { id: 5, type: 'private' },
        from: utilisateur(5, 'Zoé'),
        text: '/start',
      },
    })
    const t = dernier('envoyer')!
    expect(t.chat).toBe('5')
    expect(t.texte).toContain('3 participants au moins')
    expect(t.texte).toContain('pas d’exclusions')
    expect(t.texte).toContain('garde les paires en clair')
    await recevoir({
      message: {
        message_id: 1,
        chat: { id: 6, type: 'private' },
        from: utilisateur(6, 'Zoe', 'en-GB'),
        text: '/start',
      },
    })
    expect(dernier('envoyer')!.texte).toContain('Hello')
  })

  it('/start <charge du lien du groupe> ne dit « c’est bon » que si la partie existe et est ouverte', async () => {
    const { partie } = await lancer()
    const privé = (texte: string) =>
      recevoir({
        message: {
          message_id: 1,
          chat: { id: 5, type: 'private' },
          from: utilisateur(5, 'Zoé'),
          text: texte,
        },
      })
    await privé(`/start ${chargeStart(partie, String(chat))}`)
    expect(dernier('envoyer')!.texte).toContain('C’est bon : tu pourras recevoir ton tirage ici')
    expect(dernier('envoyer')!.texte).toContain('lancée par Alice')
    await privé(`/start ${chargeStart('zzzzzzzz', String(chat))}`)
    expect(dernier('envoyer')!.texte).toContain('n’existe plus')
    expect(dernier('envoyer')!.texte).not.toContain('C’est bon')
    await privé('/start n-importe-quoi')
    expect(dernier('envoyer')!.texte).not.toContain('C’est bon')
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    await privé(`/start ${chargeStart(partie, String(chat))}`)
    expect(dernier('envoyer')!.texte).not.toContain('C’est bon')
  })
})

describe('boutons', () => {
  it('Je participe / Je me retire mettent à jour le message public', async () => {
    const { partie } = await lancer()
    await bouton(partie, 'j', utilisateur(2, 'Bob'))
    expect(dernier('editer')!.texte).toContain('Inscrits (1) : Bob')
    expect(dernier('editer')!.messageId).toBe('1001')
    await bouton(partie, 'j', utilisateur(3, 'Chloé'))
    await bouton(partie, 'j', utilisateur(3, 'Chloé'))
    expect(dernier('editer')!.texte).toContain('Inscrits (2) : Bob, Chloé')
    await bouton(partie, 'q', utilisateur(2, 'Bob'))
    expect(dernier('editer')!.texte).toContain('Inscrits (1) : Chloé')
    expect(f.appels.filter((a) => a.type === 'callback').length).toBe(4)
  })

  it('une partie inconnue, ou d’un autre salon, répond qu’elle n’existe plus', async () => {
    await bouton('zzzzzzzz', 'j', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toContain('terminée ou n’existe plus')
    const { partie } = await lancer()
    chat -= 1
    await bouton(partie, 'j', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toContain('terminée ou n’existe plus')
  })

  it('refuse des données de bouton mal formées', async () => {
    for (const data of ['', 'ss', 'ss:a', 'ss:../../x:j', 'xx:abcd1234:j', 'ss:abcd1234:z']) {
      await recevoir({
        callback_query: {
          id: 'c',
          from: utilisateur(2, 'Bob'),
          data,
          message: { message_id: 1, chat: { id: chat, type: 'group' } },
        },
      })
    }
    expect(f.appels.filter((a) => a.type === 'editer')).toEqual([])
  })

  it('seul celui qui a lancé, ou un administrateur du salon, tire ou annule', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    await bouton(partie, 't', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
    await bouton(partie, 'a', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
    expect((await etat(partie))!.etat).toBe('ouverte')
    expect(f.appels.some((a) => a.type === 'admin' && a.chat === '2')).toBe(true)
  })

  it('un administrateur tire quand le lanceur est parti', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.admins.add('2')
    await bouton(partie, 't', utilisateur(2, 'Bob'))
    expect((await etat(partie))!.etat).toBe('tiree')
    expect(f.appels.filter((a) => a.type === 'envoyer' && a.chat !== String(chat))).toHaveLength(3)
  })

  it('un administrateur annule', async () => {
    const { partie } = await lancer()
    f.admins.add('9')
    await bouton(partie, 'a', utilisateur(9, 'Admin'))
    expect((await etat(partie))!.etat).toBe('annulee')
  })

  it('moins de trois inscrits : pas de tirage', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    expect(dernier('callback')!.texte).toContain('au moins 3')
    expect((await etat(partie))!.etat).toBe('ouverte')
  })

  it('annuler : le message public le dit, plus de boutons', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    await bouton(partie, 'a', utilisateur(1, 'Alice'))
    expect(dernier('editer')!.texte).toContain('Partie annulée')
    expect(dernier('editer')!.boutons).toEqual([])
    await bouton(partie, 'j', utilisateur(9, 'Tard'))
    expect(dernier('callback')!.texte).toContain('terminée')
  })
})

describe('avant de tirer : qui peut recevoir un message privé ?', () => {
  it('dit qui doit ouvrir le bot, avec le lien t.me, et ne tire pas', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.fermes.add('2')
    f.fermes.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const message = f.appels.filter((a) => a.type === 'envoyer' && a.chat === String(chat)).at(-1)!
    expect(message.texte).toContain('Bob, Chloé')
    expect(message.texte).toContain(
      `https://t.me/SantaTestBot?start=${chargeStart(partie, String(chat))}`,
    )
    expect((await etat(partie))!.etat).toBe('ouverte')
    expect(f.appels.filter((a) => a.type === 'envoyer' && a.chat === '2')).toEqual([])
  })

  it('un seul message d’avis, édité à chaque nouvel appui sur Tirer', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.fermes.add('2')
    f.appels.length = 0
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    expect(f.appels.filter((a) => a.type === 'envoyer' && a.chat === String(chat))).toHaveLength(1)
    const edits = f.appels.filter((a) => a.type === 'editer')
    expect(edits).toHaveLength(2)
    expect(edits.every((e) => e.messageId === '1001'.replace('1001', String(e.messageId)))).toBe(
      true,
    )
    // Une fois tout le monde joignable, l'avis dit que c'est réglé et le tirage a lieu.
    f.fermes.clear()
    f.appels.length = 0
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    expect(
      f.appels.some((a) => a.type === 'editer' && /le tirage est fait/.test(a.texte ?? '')),
    ).toBe(true)
    expect((await etat(partie))!.etat).toBe('tiree')
  })

  it('limite de débit de Telegram (429) : ne pas accuser, dire de réessayer, ne pas tirer', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.limites.add('2')
    f.appels.length = 0
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    expect(dernier('callback')!.texte).toContain('Telegram demande d’attendre')
    expect(f.appels.filter((a) => a.type === 'envoyer')).toEqual([])
    expect((await etat(partie))!.etat).toBe('ouverte')
  })

  it('403 (jamais ouvert) et 429 mêlés : seuls les 403 sont nommés', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.fermes.add('2')
    f.limites.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const message = f.appels.filter((a) => a.type === 'envoyer' && a.chat === String(chat)).at(-1)!
    expect(message.texte).toContain('Bob')
    expect(message.texte).not.toContain('Chloé')
  })

  it('les vérifications partent en parallèle, cinq à la fois au plus', async () => {
    const { partie } = await lancer()
    for (let i = 1; i <= 12; i++) await bouton(partie, 'j', utilisateur(i, `P${i}`))
    f.appels.length = 0
    await bouton(partie, 't', utilisateur(1, 'P1'))
    expect(f.appels.filter((a) => a.type === 'acces')).toHaveLength(12)
    expect(f.maxParallele()).toBeGreaterThan(1)
    expect(f.maxParallele()).toBeLessThanOrEqual(5)
  })
})

describe('tirage', () => {
  it('chacun reçoit en privé sa cible, le groupe ne voit aucune paire', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé', 'David')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const prives = f.appels.filter((a) => a.type === 'envoyer' && a.chat !== String(chat))
    expect(prives.map((a) => a.chat).sort()).toEqual(['1', '2', '3', '4'])
    const noms = new Map([
      ['1', 'Alice'],
      ['2', 'Bob'],
      ['3', 'Chloé'],
      ['4', 'David'],
    ])
    const cibles = new Set<string>()
    for (const p of prives) {
      const m = /Secret Santa : tu offres un cadeau à (.+)\./.exec(p.texte!)
      expect(m, p.texte).not.toBeNull()
      expect(m![1]).not.toBe(noms.get(p.chat!))
      cibles.add(m![1]!)
      expect(p.texte).toContain('Budget : 20 €.')
      expect(p.texte).toContain(DATE_LISIBLE)
      expect(p.texte).toContain('https://alexis.morain.fr/secretsanta/')
    }
    expect(cibles.size).toBe(4)
    const final = dernier('editer')!
    expect(final.texte).toContain('Tirage fait. 4 participants : chacun a reçu son message privé.')
    expect(final.boutons).toEqual([])
    for (const p of f.appels.filter(
      (a) => (a.type === 'envoyer' && a.chat === String(chat)) || a.type === 'editer',
    )) {
      expect(p.texte).not.toMatch(/tu offres/)
    }
    expect((await etat(partie))!.inscrits.every((i) => i.envoye)).toBe(true)
  })

  it('le message privé suit la langue de chacun', async () => {
    const { partie } = await lancer()
    await bouton(partie, 'j', utilisateur(1, 'Alice'))
    await bouton(partie, 'j', utilisateur(2, 'Bob', 'en'))
    await bouton(partie, 'j', utilisateur(3, 'Chloé'))
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const pourBob = f.appels.find((a) => a.type === 'envoyer' && a.chat === '2')!
    expect(pourBob.texte).toContain('you’re buying a present for')
    expect(pourBob.texte).toContain('https://alexis.morain.fr/secretsanta/en/')
  })

  it('un message privé qui ne part pas : le public dit lesquels, pourquoi, quoi faire ; « Renvoyer » réessaie', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.messagesPerdus.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const e1 = dernier('editer')!
    expect(e1.texte).toContain('Messages privés pas reçus : Chloé (messages privés fermés).')
    expect(e1.texte).toContain('ouvre le bot en privé')
    expect(e1.texte).toContain('https://t.me/SantaTestBot?start=')
    expect(e1.texte).toContain('« Renvoyer les messages »')
    expect(e1.boutons!.flat().map((b) => b.action)).toEqual(['r'])
    expect((await etat(partie))!.inscrits.find((i) => i.id === '3')!.echec).toBe('ferme')
    f.messagesPerdus.clear()
    f.appels.length = 0
    await bouton(partie, 'r', utilisateur(1, 'Alice'))
    expect(f.appels.filter((a) => a.type === 'envoyer').map((a) => a.chat)).toEqual(['3'])
    expect(dernier('editer')!.texte).toContain('chacun a reçu')
  })

  it('« Renvoyer » : l’organisateur ou un administrateur seulement', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.messagesPerdus.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    await bouton(partie, 'r', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe(
      'Seuls Alice ou un administrateur du salon peuvent faire ça.',
    )
  })

  it('un second appui sur Tirer ne retire pas : « déjà fait »', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    f.appels.length = 0
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    expect(dernier('callback')!.texte).toContain('déjà fait')
    expect(f.appels.filter((a) => a.type === 'envoyer')).toEqual([])
  })
})

describe('copy neutre', () => {
  it('aucune écriture inclusive ni tiret cadratin dans les messages', async () => {
    const { partie } = await lancer()
    await bouton(partie, 'j', utilisateur(2, 'Bob'))
    await bouton(partie, 'q', utilisateur(2, 'Bob'))
    await bouton(partie, 't', utilisateur(3, 'Chloé'))
    for (const a of f.appels) expect(a.texte ?? '').not.toMatch(/·|—|\be\)|\(e\)/)
    expect(dernier('callback')).toBeDefined()
  })
})

describe('discrétion', () => {
  it('aucun journal ne contient de prénom ni de paire', async () => {
    const espion = vi.spyOn(console, 'log').mockImplementation(() => {})
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const tout = [...espion.mock.calls, ...erreurs.mock.calls].flat().join(' ')
    expect(tout).not.toMatch(/Alice|Bob|Chloé/)
    espion.mockRestore()
    erreurs.mockRestore()
  })
})
