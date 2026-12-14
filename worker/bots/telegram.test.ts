import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { definirClientsBots, type ClientTelegram } from './clients'
import { nomPartie, type BoutonBot } from './types'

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

interface Appel {
  type: 'envoyer' | 'editer' | 'callback' | 'ecrire'
  chat?: string
  texte?: string
  boutons?: BoutonBot[][]
  partie?: string
  messageId?: string
}

function faux() {
  const appels: Appel[] = []
  const injoignables = new Set<string>()
  const messagesPerdus = new Set<string>()
  let nextId = 1000
  const client: ClientTelegram = {
    envoyer: async (chat, texte, boutons, partie) => {
      appels.push({
        type: 'envoyer',
        chat,
        texte,
        ...(boutons && { boutons }),
        ...(partie && { partie }),
      })
      if (messagesPerdus.has(chat)) return { ok: false }
      return { ok: true, messageId: (nextId += 1) }
    },
    editer: async (chat, messageId, texte, boutons, partie) => {
      appels.push({ type: 'editer', chat, messageId, texte, boutons, partie })
    },
    repondreCallback: async (_id, texte) => {
      appels.push({ type: 'callback', ...(texte && { texte }) })
    },
    peutEcrire: async (u) => {
      appels.push({ type: 'ecrire', chat: u })
      return !injoignables.has(u)
    },
  }
  return { appels, injoignables, messagesPerdus, client }
}

async function recevoir(
  update: unknown,
  entetes: Record<string, string> = { 'X-Telegram-Bot-Api-Secret-Token': SECRET },
) {
  const r = await exports.default.fetch(URL_TG, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.1', ...entetes },
    body: JSON.stringify(update),
  })
  return { statut: r.status, texte: await r.text() }
}

const utilisateur = (id: number, nom: string, langue = 'fr') => ({
  id,
  first_name: nom,
  language_code: langue,
})

let chat: number
let f: ReturnType<typeof faux>
beforeEach(() => {
  compteurChat += 1
  chat = -1000 - compteurChat
  f = faux()
  definirClientsBots({ telegram: () => f.client })
})
afterEach(() => definirClientsBots({}))

const commande = (texte: string, de = utilisateur(1, 'Alice'), type = 'supergroup') =>
  recevoir({
    update_id: 1,
    message: { message_id: 10, chat: { id: chat, type }, from: de, text: texte },
  })

const lancer = async (texte = `/secretsanta 20 € ${DATE}`) => {
  await commande(texte)
  const envoye = f.appels.find((a) => a.type === 'envoyer')!
  return { partie: envoye.partie!, texte: envoye.texte!, boutons: envoye.boutons! }
}

const bouton = (partie: string, action: string, de: ReturnType<typeof utilisateur>, cid = 'cb1') =>
  recevoir({
    update_id: 2,
    callback_query: {
      id: cid,
      from: de,
      data: `ss:${partie}:${action}`,
      message: { message_id: 1001, chat: { id: chat, type: 'supergroup' } },
    },
  })

const etat = (partie: string) => env.PARTIES.getByName(nomPartie('tg', String(chat), partie)).etat()
const dernier = (type: Appel['type']) => f.appels.filter((a) => a.type === type).at(-1)

async function inscrireTous(partie: string, ...noms: string[]) {
  for (const [i, nom] of noms.entries()) await bouton(partie, 'j', utilisateur(i + 1, nom))
}

describe('webhook Telegram : accès', () => {
  it('refuse sans l’en-tête secret, ou avec un mauvais (401)', async () => {
    expect((await recevoir({ update_id: 1 }, {})).statut).toBe(401)
    expect(
      (await recevoir({ update_id: 1 }, { 'X-Telegram-Bot-Api-Secret-Token': 'faux' })).statut,
    ).toBe(401)
    expect(
      (await recevoir({ update_id: 1 }, { 'X-Telegram-Bot-Api-Secret-Token': SECRET + 'x' }))
        .statut,
    ).toBe(401)
    expect(f.appels).toEqual([])
  })

  it('503 proprement tant que le jeton ou le secret du webhook ne sont pas posés', async () => {
    const jeton = env.TELEGRAM_BOT_TOKEN
    try {
      env.TELEGRAM_BOT_TOKEN = undefined
      const r = await recevoir({ update_id: 1 })
      expect(r.statut).toBe(503)
      expect(JSON.parse(r.texte)).toEqual({ erreur: 'bot-non-configure' })
    } finally {
      env.TELEGRAM_BOT_TOKEN = jeton
    }
    const secret = env.TELEGRAM_WEBHOOK_SECRET
    try {
      env.TELEGRAM_WEBHOOK_SECRET = undefined
      expect((await recevoir({ update_id: 1 })).statut).toBe(503)
    } finally {
      env.TELEGRAM_WEBHOOK_SECRET = secret
    }
  })

  it('accepte une mise à jour inconnue ou mal formée sans rien faire (200, pas de réessai)', async () => {
    expect((await recevoir({ update_id: 1, edited_message: {} })).statut).toBe(200)
    expect((await recevoir({ n_importe: 'quoi' })).statut).toBe(200)
    expect((await recevoir([1, 2])).statut).toBe(200)
    expect(f.appels).toEqual([])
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
    expect(e).toMatchObject({
      organisateur: { id: '1', nom: 'Alice' },
      budget: '20 €',
      date: DATE,
    })
    expect(e!.messageRef).toBe('1001')
  })

  it('accepte /secretsanta@NomDuBot et la casse', async () => {
    await commande('/secretsanta@SantaTestBot 15')
    expect(f.appels.some((a) => a.type === 'envoyer' && a.boutons)).toBe(true)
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

  it('« aide » donne l’aide, sans créer de partie : pas d’exclusions, prénoms lus par le bot', async () => {
    await commande('/secretsanta aide')
    const aide = f.appels.find((a) => a.type === 'envoyer')!
    expect(aide.boutons).toBeUndefined()
    expect(aide.texte).toContain('Pas d’exclusions')
    expect(aide.texte).toContain('en clair')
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

  it('/start en privé accueille, dans la langue du client', async () => {
    await recevoir({
      update_id: 1,
      message: {
        message_id: 1,
        chat: { id: 5, type: 'private' },
        from: utilisateur(5, 'Zoé'),
        text: '/start p1',
      },
    })
    expect(dernier('envoyer')!.chat).toBe('5')
    // Avec la charge du lien t.me/<bot>?start=…, on confirme qu'il pourra recevoir son tirage.
    expect(dernier('envoyer')!.texte).toContain('tu pourras recevoir ton tirage')
    await recevoir({
      update_id: 1,
      message: {
        message_id: 1,
        chat: { id: 6, type: 'private' },
        from: utilisateur(6, 'Zoe', 'en-GB'),
        text: '/start',
      },
    })
    expect(dernier('envoyer')!.texte).toContain('Hello')
  })

  it('en anglais pour un organisateur anglophone', async () => {
    await commande('/secretsanta 20', utilisateur(1, 'Alice', 'en'))
    const m = f.appels.find((a) => a.type === 'envoyer')!
    expect(m.boutons!.flat().map((b) => b.libelle)).toEqual(['I’m in', 'Leave', 'Draw', 'Cancel'])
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
        update_id: 2,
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

  it('seul celui qui a lancé peut tirer ou annuler', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    await bouton(partie, 't', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe('Seul·e Alice peut faire ça.')
    await bouton(partie, 'a', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe('Seul·e Alice peut faire ça.')
    expect((await etat(partie))!.etat).toBe('ouverte')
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

describe('tirage', () => {
  it('avant de tirer, dit qui doit ouvrir le bot en privé, avec le lien t.me, et ne tire pas', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.injoignables.add('2')
    f.injoignables.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const message = f.appels.filter((a) => a.type === 'envoyer' && a.chat === String(chat)).at(-1)!
    expect(message.texte).toContain('Bob, Chloé')
    expect(message.texte).toContain(`https://t.me/SantaTestBot?start=${partie}`)
    expect((await etat(partie))!.etat).toBe('ouverte')
    expect(f.appels.filter((a) => a.type === 'envoyer' && a.chat === '2')).toEqual([])
  })

  it('tire avec le moteur du site : chacun reçoit en privé sa cible, le groupe ne voit aucune paire', async () => {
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
    const publics = f.appels.filter(
      (a) => (a.type === 'envoyer' && a.chat === String(chat)) || a.type === 'editer',
    )
    const final = dernier('editer')!
    expect(final.texte).toContain('Tirage fait. 4 participants : chacun a reçu son message privé.')
    expect(final.boutons).toEqual([])
    for (const p of publics) expect(p.texte).not.toMatch(/tu offres/)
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

  it('un message privé qui ne part pas : dit à qui, et « Renvoyer » réessaie sans rien refaire', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.messagesPerdus.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    const e1 = dernier('editer')!
    expect(e1.texte).toContain('Messages privés pas encore reçus : Chloé')
    expect(e1.boutons!.flat().map((b) => b.action)).toEqual(['r'])
    const avant = await etat(partie)
    f.messagesPerdus.clear()
    f.appels.length = 0
    await bouton(partie, 'r', utilisateur(1, 'Alice'))
    expect(f.appels.filter((a) => a.type === 'envoyer').map((a) => a.chat)).toEqual(['3'])
    expect(dernier('editer')!.texte).toContain('chacun a reçu')
    expect((await etat(partie))!.etat).toBe(avant!.etat)
  })

  it('« Renvoyer » est réservé à l’organisateur', async () => {
    const { partie } = await lancer()
    await inscrireTous(partie, 'Alice', 'Bob', 'Chloé')
    f.messagesPerdus.add('3')
    await bouton(partie, 't', utilisateur(1, 'Alice'))
    await bouton(partie, 'r', utilisateur(2, 'Bob'))
    expect(dernier('callback')!.texte).toBe('Seul·e Alice peut faire ça.')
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
