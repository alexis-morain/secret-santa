import { env, exports } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  chiffrerChamp,
  chiffrerMessage,
  dechiffrerChamp,
  dechiffrerMessage,
  deriverCleMessagerie,
  empreinteJeton,
  genererCleGroupe,
  genererPaireMessagerie,
  type PaireMessagerie,
} from '../src/crypto/groupe'

const JOUR = 86_400_000
const BASE = 'https://exemple.test/secretsanta/api'

let compteurIp = 0

afterEach(() => vi.useRealTimers())

function dans(jours: number): string {
  return new Date(Date.now() + jours * JOUR).toISOString().slice(0, 10)
}

interface Appel {
  /** Adresse vue par Cloudflare. Par défaut une neuve à chaque appel : les tests ne se limitent pas entre eux. */
  ip?: string
  jeton?: string
  corps?: unknown
  brut?: string
  type?: string
}

async function appeler(methode: string, chemin: string, options: Appel = {}) {
  compteurIp += 1
  const en: Record<string, string> = {
    'X-Turnstile': 'bon',
    'CF-Connecting-IP':
      options.ip ?? `10.${(compteurIp >> 16) & 255}.${(compteurIp >> 8) & 255}.${compteurIp & 255}`,
  }
  if (options.jeton) en.Authorization = `Bearer ${options.jeton}`
  const brut =
    options.brut ?? (options.corps === undefined ? undefined : JSON.stringify(options.corps))
  if (brut !== undefined) en['Content-Type'] = options.type ?? 'application/json'
  const reponse = await exports.default.fetch(`${BASE}${chemin}`, {
    method: methode,
    headers: en,
    ...(brut === undefined ? {} : { body: brut }),
  })
  const texte = await reponse.text()
  return {
    statut: reponse.status,
    entetes: reponse.headers,
    texte,
    json: (texte ? JSON.parse(texte) : null) as any, // eslint-disable-line @typescript-eslint/no-explicit-any
  }
}

interface Membre {
  nom: string
  id: string
  jeton: string
  paire: PaireMessagerie
}

interface Contexte {
  kg: CryptoKey
  groupe: string
  organisateur: string
  membres: Membre[]
}

async function creer(reglages: Record<string, unknown> = {}, date: string | null = dans(10)) {
  const kg = await genererCleGroupe()
  const r = await appeler('POST', '/groupes', {
    corps: {
      evenement: await chiffrerChamp(kg, 'evenement', JSON.stringify({ lieu: 'Chez Maman' })),
      ...(date ? { dateEvenement: date } : {}),
      reglages: { messagerie: true, maxParticipants: 20, ...reglages },
    },
  })
  expect(r.statut).toBe(201)
  return { kg, groupe: r.json.id as string, organisateur: r.json.jetonOrganisateur as string }
}

async function rejoindre(c: { kg: CryptoKey; groupe: string }, nom: string, idee?: string) {
  const paire = await genererPaireMessagerie()
  const r = await appeler('POST', `/groupes/${c.groupe}/participants`, {
    corps: {
      prenom: await chiffrerChamp(c.kg, 'prenom', nom),
      ...(idee ? { idee: await chiffrerChamp(c.kg, 'idee', idee) } : {}),
      clePublique: paire.publique,
    },
  })
  return {
    r,
    membre: { nom, id: r.json?.participant as string, jeton: r.json?.jeton as string, paire },
  }
}

async function groupeDe(noms: string[], reglages: Record<string, unknown> = {}): Promise<Contexte> {
  const c = await creer(reglages)
  const membres: Membre[] = []
  for (const nom of noms) {
    const { r, membre } = await rejoindre(c, nom)
    expect(r.statut).toBe(201)
    membres.push(membre)
  }
  return { ...c, membres }
}

const PRENOMS = ['Alice', 'Bastien', 'Chloé', 'David']

async function groupeTire(noms = PRENOMS): Promise<Contexte> {
  const c = await groupeDe(noms)
  const t = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
  expect(t.statut).toBe(200)
  return c
}

async function cibleDe(c: Contexte, m: Membre): Promise<string> {
  const r = await appeler('GET', `/groupes/${c.groupe}/moi/cible`, { jeton: m.jeton })
  expect(r.statut).toBe(200)
  return r.json.cible as string
}

describe('création et inscription', () => {
  it('crée un groupe et ne garde que l’empreinte du jeton organisateur', async () => {
    const c = await creer()
    expect(c.groupe).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(c.organisateur).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const stub = env.GROUPES.getByName(c.groupe)
    const stocke = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql
        .exec<{ jeton_organisateur: string }>('SELECT jeton_organisateur FROM groupe')
        .one(),
    )
    expect(stocke.jeton_organisateur).toBe(await empreinteJeton(c.organisateur))
    expect(stocke.jeton_organisateur).not.toBe(c.organisateur)
  })

  it('répond en JSON, sans cache ni sniffing', async () => {
    const c = await creer()
    const r = await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })
    expect(r.entetes.get('cache-control')).toBe('no-store')
    expect(r.entetes.get('x-content-type-options')).toBe('nosniff')
    expect(r.entetes.get('content-type')).toContain('application/json')
  })

  it('inscrit des participants avec un id opaque et un jeton, sans stocker leur jeton', async () => {
    const c = await creer()
    const { r, membre } = await rejoindre(c, 'Alice', 'Des gants')
    expect(r.statut).toBe(201)
    expect(membre.id).toMatch(/^[0-9a-f]{24}$/)
    expect(membre.jeton).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const stub = env.GROUPES.getByName(c.groupe)
    const lignes = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql.exec<{ jeton: string }>('SELECT jeton FROM participants').toArray(),
    )
    expect(lignes.map((l) => l.jeton)).toEqual([await empreinteJeton(membre.jeton)])
  })

  it('refuse l’inscription à un groupe inconnu', async () => {
    const kg = await genererCleGroupe()
    const paire = await genererPaireMessagerie()
    const r = await appeler('POST', '/groupes/AAAAAAAAAAAAAAAAAAAAAA/participants', {
      corps: { prenom: await chiffrerChamp(kg, 'prenom', 'Zoé'), clePublique: paire.publique },
    })
    expect(r.statut).toBe(404)
  })

  it('borne le nombre de participants (réglage du groupe)', async () => {
    const c = await creer({ maxParticipants: 3 })
    for (const nom of ['A', 'B', 'C']) expect((await rejoindre(c, nom)).r.statut).toBe(201)
    const trop = await rejoindre(c, 'D')
    expect(trop.r.statut).toBe(409)
    expect(trop.r.json.erreur).toBe('complet')
  })

  it('refuse un maximum au-delà du plafond du serveur', async () => {
    const kg = await genererCleGroupe()
    const r = await appeler('POST', '/groupes', {
      corps: {
        evenement: await chiffrerChamp(kg, 'evenement', '{}'),
        reglages: { messagerie: true, maxParticipants: 51 },
      },
    })
    expect(r.statut).toBe(400)
  })

  it('refuse l’inscription une fois le tirage fait', async () => {
    const c = await groupeTire()
    const tardif = await rejoindre(c, 'Eve')
    expect(tardif.r.statut).toBe(409)
    expect(tardif.r.json.erreur).toBe('deja-tire')
  })
})

describe('état du groupe', () => {
  it('est réservé aux porteurs d’un jeton du groupe', async () => {
    const c = await groupeDe(['Alice', 'Bastien'])
    const autre = await groupeDe(['Zoé', 'Yann'])
    expect((await appeler('GET', `/groupes/${c.groupe}`)).statut).toBe(401)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: 'x'.repeat(43) })).statut).toBe(
      401,
    )
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: 'pas un jeton' })).statut).toBe(
      401,
    )
    const dAilleurs = await appeler('GET', `/groupes/${c.groupe}`, { jeton: autre.organisateur })
    expect(dAilleurs.statut).toBe(401)
    expect(
      (await appeler('GET', '/groupes/AAAAAAAAAAAAAAAAAAAAAA', { jeton: c.organisateur })).statut,
    ).toBe(404)
  })

  it('montre prénoms, idées et clés publiques chiffrés, sans jeton ni cible', async () => {
    const c = await creer()
    const { membre } = await rejoindre(c, 'Alice', 'Un livre')
    const r = await appeler('GET', `/groupes/${c.groupe}`, { jeton: membre.jeton })
    expect(r.statut).toBe(200)
    expect(r.json.inscrits).toBe(1)
    expect(r.json.tire).toBe(false)
    expect(r.json.reglages).toEqual({ messagerie: true, maxParticipants: 20 })
    const p = r.json.participants[0]
    expect(p.id).toBe(membre.id)
    expect(await dechiffrerChamp(c.kg, 'prenom', p.prenom)).toBe('Alice')
    expect(await dechiffrerChamp(c.kg, 'idee', p.idee)).toBe('Un livre')
    expect(p.clePublique).toBe(membre.paire.publique)
    expect(await dechiffrerChamp(c.kg, 'evenement', r.json.evenement)).toContain('Chez Maman')
    expect(r.texte).not.toContain(membre.jeton)
    expect(r.texte).not.toContain(c.organisateur)
    expect(r.texte).not.toContain('cible')
  })
})

describe('idées', () => {
  it('se modifient avec son jeton, jusqu’à la date de l’événement', async () => {
    const c = await creer({}, dans(0))
    const { membre } = await rejoindre(c, 'Alice', 'Ancienne idée')
    const neuve = await chiffrerChamp(c.kg, 'idee', 'Nouvelle idée')
    const ok = await appeler('PUT', `/groupes/${c.groupe}/moi/idee`, {
      jeton: membre.jeton,
      corps: { idee: neuve },
    })
    expect(ok.statut).toBe(200)
    const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton: membre.jeton })
    expect(etat.json.participants[0].idee).toBe(neuve)

    const retrait = await appeler('PUT', `/groupes/${c.groupe}/moi/idee`, {
      jeton: membre.jeton,
      corps: { idee: null },
    })
    expect(retrait.statut).toBe(200)
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: membre.jeton })).json.participants[0]
        .idee,
    ).toBeNull()
  })

  it('ne se modifient plus après l’événement', async () => {
    const c = await creer({}, dans(0))
    const { membre } = await rejoindre(c, 'Alice', 'Ancienne idée')
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * JOUR })
    const r = await appeler('PUT', `/groupes/${c.groupe}/moi/idee`, {
      jeton: membre.jeton,
      corps: { idee: await chiffrerChamp(c.kg, 'idee', 'Trop tard') },
    })
    expect(r.statut).toBe(410)
    expect(r.json.erreur).toBe('termine')
  })

  it('ne se modifient pas avec le jeton d’un autre ni celui de l’organisateur', async () => {
    const c = await groupeDe(['Alice', 'Bastien'])
    const idee = await chiffrerChamp(c.kg, 'idee', 'Intrus')
    const a = c.membres[0]!
    const b = c.membres[1]!
    await appeler('PUT', `/groupes/${c.groupe}/moi/idee`, { jeton: b.jeton, corps: { idee } })
    const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })
    expect(etat.json.participants.find((p: { id: string }) => p.id === a.id).idee).toBeNull()
    const org = await appeler('PUT', `/groupes/${c.groupe}/moi/idee`, {
      jeton: c.organisateur,
      corps: { idee },
    })
    expect(org.statut).toBe(401)
  })
})

describe('exclusions et tirage', () => {
  it('ne tire que sur ordre de l’organisateur, et ne lui révèle rien des paires', async () => {
    const c = await groupeDe(PRENOMS)
    const m = c.membres[0]!
    expect((await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: m.jeton })).statut).toBe(
      401,
    )
    expect((await appeler('POST', `/groupes/${c.groupe}/tirage`)).statut).toBe(401)

    const t = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(t.statut).toBe(200)
    expect(t.json).toEqual({ tire: true })

    const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })
    expect(etat.json.tire).toBe(true)
    for (const x of c.membres) {
      expect(etat.texte).not.toContain(x.jeton)
    }
    expect(etat.texte).not.toContain('cible')
    // L’organisateur n’a aucune route pour lire une cible.
    const lecture = await appeler('GET', `/groupes/${c.groupe}/moi/cible`, {
      jeton: c.organisateur,
    })
    expect(lecture.statut).toBe(401)
  })

  it('donne à chacun une cible différente de lui, en permutation', async () => {
    const c = await groupeTire()
    const cibles: string[] = []
    for (const m of c.membres) {
      const cible = await cibleDe(c, m)
      expect(cible).not.toBe(m.id)
      expect(c.membres.map((x) => x.id)).toContain(cible)
      cibles.push(cible)
    }
    expect(new Set(cibles).size).toBe(c.membres.length)
  })

  it('refuse un second tirage, sauf par la route explicite de l’organisateur', async () => {
    const c = await groupeTire(['A', 'B', 'C', 'D', 'E', 'F'])
    const second = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(second.statut).toBe(409)
    expect(second.json.erreur).toBe('deja-tire')

    const m = c.membres[0]!
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/tirage/refaire`, { jeton: m.jeton })).statut,
    ).toBe(401)
    const avant = await Promise.all(c.membres.map((x) => cibleDe(c, x)))
    let different = false
    for (let i = 0; i < 20 && !different; i++) {
      const r = await appeler('POST', `/groupes/${c.groupe}/tirage/refaire`, {
        jeton: c.organisateur,
      })
      expect(r.statut).toBe(200)
      expect(r.json).toEqual({ tire: true })
      const apres = await Promise.all(c.membres.map((x) => cibleDe(c, x)))
      different = apres.some((cible, k) => cible !== avant[k])
    }
    expect(different).toBe(true)
  })

  it('refuse de refaire un tirage qui n’a pas eu lieu', async () => {
    const c = await groupeDe(PRENOMS)
    const r = await appeler('POST', `/groupes/${c.groupe}/tirage/refaire`, {
      jeton: c.organisateur,
    })
    expect(r.statut).toBe(409)
    expect(r.json.erreur).toBe('pas-tire')
  })

  it('refuse un tirage à moins de deux personnes', async () => {
    const c = await groupeDe(['Alice'])
    const r = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(r.statut).toBe(422)
    expect(r.json.erreur).toBe('tirage-impossible')
  })

  it('respecte les exclusions entre ids opaques', async () => {
    for (let i = 0; i < 8; i++) {
      const c = await groupeDe(PRENOMS)
      const [a, b, cc, d] = c.membres as [Membre, Membre, Membre, Membre]
      const ex = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
        jeton: c.organisateur,
        corps: {
          exclusions: [
            { de: a.id, pour: b.id },
            { de: a.id, pour: cc.id },
          ],
        },
      })
      expect(ex.statut).toBe(200)
      expect(
        (await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })).statut,
      ).toBe(200)
      expect(await cibleDe(c, a)).toBe(d.id)
    }
  })

  it('signale un tirage impossible sans nommer personne', async () => {
    const c = await groupeDe(['A', 'B', 'C'])
    const [a, b, cc] = c.membres as [Membre, Membre, Membre]
    await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: {
        exclusions: [
          { de: a.id, pour: b.id },
          { de: a.id, pour: cc.id },
        ],
      },
    })
    const r = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(r.statut).toBe(422)
    expect(r.json).toEqual({ erreur: 'tirage-impossible', raison: 'sans-cible' })
  })

  it('réserve les exclusions à l’organisateur et vérifie les ids', async () => {
    const c = await groupeDe(['A', 'B', 'C'])
    const [a, b] = c.membres as [Membre, Membre, Membre]
    const corps = { exclusions: [{ de: a.id, pour: b.id }] }
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/exclusions`, { jeton: a.jeton, corps })).statut,
    ).toBe(401)
    const inconnu = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions: [{ de: a.id, pour: 'f'.repeat(24) }] },
    })
    expect(inconnu.statut).toBe(422)
    const soi = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions: [{ de: a.id, pour: a.id }] },
    })
    expect(soi.statut).toBe(400)
  })

  it('borne le nombre d’exclusions', async () => {
    const c = await groupeDe(['A', 'B'])
    const [a, b] = c.membres as [Membre, Membre]
    const r = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions: Array.from({ length: 201 }, () => ({ de: a.id, pour: b.id })) },
    })
    expect(r.statut).toBe(400)
  })
})

describe('ma cible', () => {
  it('refuse avant le tirage, sans jeton ou avec un faux jeton', async () => {
    const c = await groupeDe(PRENOMS)
    const m = c.membres[0]!
    const avant = await appeler('GET', `/groupes/${c.groupe}/moi/cible`, { jeton: m.jeton })
    expect(avant.statut).toBe(409)
    expect(avant.json.erreur).toBe('pas-tire')
    expect((await appeler('GET', `/groupes/${c.groupe}/moi/cible`)).statut).toBe(401)
    expect(
      (await appeler('GET', `/groupes/${c.groupe}/moi/cible`, { jeton: 'x'.repeat(43) })).statut,
    ).toBe(401)
  })

  it('ne rend que la cible du porteur du jeton, jamais celle d’un autre', async () => {
    const c = await groupeTire()
    const reponses = await Promise.all(
      c.membres.map((m) => appeler('GET', `/groupes/${c.groupe}/moi/cible`, { jeton: m.jeton })),
    )
    for (const [i, r] of reponses.entries()) {
      expect(Object.keys(r.json)).toEqual(['cible'])
      // Aucun id de participant, hors la cible elle-même, n’apparaît dans la réponse.
      for (const autre of c.membres) {
        if (autre.id !== r.json.cible) expect(r.texte).not.toContain(autre.id)
      }
      expect(r.texte).not.toContain(c.membres[i]!.id)
    }
    // Un jeton d’un autre groupe n’ouvre rien ici.
    const ailleurs = await groupeTire()
    const intrus = await appeler('GET', `/groupes/${c.groupe}/moi/cible`, {
      jeton: ailleurs.membres[0]!.jeton,
    })
    expect(intrus.statut).toBe(401)
  })

  it('se déchiffre avec Kg : le client retrouve le prénom de sa cible', async () => {
    const c = await groupeTire()
    const moi = c.membres[0]!
    const cible = await cibleDe(c, moi)
    const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton: moi.jeton })
    const fiche = etat.json.participants.find((p: { id: string }) => p.id === cible)
    const prenom = await dechiffrerChamp(c.kg, 'prenom', fiche.prenom)
    expect(PRENOMS).toContain(prenom)
    expect(prenom).not.toBe(moi.nom)
  })
})

describe('messagerie', () => {
  async function fil(c: Contexte, santa: Membre) {
    const idCible = await cibleDe(c, santa)
    const cible = c.membres.find((m) => m.id === idCible)!
    const ephemere = await genererPaireMessagerie()
    const cle = await deriverCleMessagerie(ephemere.privee, cible.paire.publique)
    return { cible, ephemere, cle }
  }

  it('relaie un aller-retour chiffré sans que la cible apprenne qui est son Santa', async () => {
    const c = await groupeTire()
    const santa = c.membres[0]!
    const { cible, ephemere, cle } = await fil(c, santa)

    const question = await chiffrerMessage(cle, 'santa', 'Quelle taille de gants ?')
    const envoi = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: { fil: 'donne', cleSanta: ephemere.publique, contenu: question },
    })
    expect(envoi.statut).toBe(201)

    const recu = await appeler('GET', `/groupes/${c.groupe}/messages?fil=recu`, {
      jeton: cible.jeton,
    })
    expect(recu.statut).toBe(200)
    expect(recu.json.cleSanta).toBe(ephemere.publique)
    expect(recu.json.messages).toHaveLength(1)
    expect(recu.json.messages[0].sens).toBe('santa')
    const cleCible = await deriverCleMessagerie(cible.paire.privee, recu.json.cleSanta)
    expect(await dechiffrerMessage(cleCible, 'santa', recu.json.messages[0].contenu)).toBe(
      'Quelle taille de gants ?',
    )
    // Rien qui identifie le Santa dans ce que voit la cible.
    expect(recu.texte).not.toContain(santa.id)
    expect(recu.texte).not.toContain(santa.jeton)

    const reponse = await chiffrerMessage(cleCible, 'cible', 'Du M, merci !')
    const rep = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: cible.jeton,
      corps: { fil: 'recu', contenu: reponse },
    })
    expect(rep.statut).toBe(201)

    const lu = await appeler('GET', `/groupes/${c.groupe}/messages?fil=donne`, {
      jeton: santa.jeton,
    })
    expect(lu.json.messages.map((m: { sens: string }) => m.sens)).toEqual(['santa', 'cible'])
    expect(await dechiffrerMessage(cle, 'cible', lu.json.messages[1].contenu)).toBe('Du M, merci !')
  })

  it('n’ouvre le fil qu’au Santa et à sa cible', async () => {
    const c = await groupeTire()
    const santa = c.membres[0]!
    const { cible, ephemere, cle } = await fil(c, santa)
    await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: {
        fil: 'donne',
        cleSanta: ephemere.publique,
        contenu: await chiffrerMessage(cle, 'santa', 'secret'),
      },
    })
    const tiers = c.membres.filter((m) => m.id !== santa.id && m.id !== cible.id)
    expect(tiers.length).toBeGreaterThan(0)
    for (const t of tiers) {
      // Le « fil reçu » d’un tiers est le sien, vide ; son « fil donné » mène à sa propre cible.
      const recu = await appeler('GET', `/groupes/${c.groupe}/messages?fil=recu`, {
        jeton: t.jeton,
      })
      expect(recu.json.messages).toEqual([])
      const donne = await appeler('GET', `/groupes/${c.groupe}/messages?fil=donne`, {
        jeton: t.jeton,
      })
      expect(donne.json.messages).toEqual([])
    }
    expect(
      (await appeler('GET', `/groupes/${c.groupe}/messages?fil=recu`, { jeton: c.organisateur }))
        .statut,
    ).toBe(401)
    expect((await appeler('GET', `/groupes/${c.groupe}/messages?fil=donne`)).statut).toBe(401)
  })

  it('exige le tirage, et un premier message du Santa avant toute réponse', async () => {
    const c = await groupeDe(PRENOMS)
    const m = c.membres[0]!
    const e = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: m.jeton,
      corps: { fil: 'recu', contenu: 'A'.repeat(40) },
    })
    expect(e.statut).toBe(409)
    expect(e.json.erreur).toBe('pas-tire')

    const t = await groupeTire()
    const cibleDuTire = t.membres[1]!
    const sansSanta = await appeler('POST', `/groupes/${t.groupe}/messages`, {
      jeton: cibleDuTire.jeton,
      corps: { fil: 'recu', contenu: 'A'.repeat(40) },
    })
    expect(sansSanta.statut).toBe(409)
    expect(sansSanta.json.erreur).toBe('fil-vide')
  })

  it('fixe la clé éphémère du Santa au premier message', async () => {
    const c = await groupeTire()
    const santa = c.membres[0]!
    const { ephemere, cle } = await fil(c, santa)
    const contenu = await chiffrerMessage(cle, 'santa', 'un')
    const sans = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: { fil: 'donne', contenu },
    })
    expect(sans.statut).toBe(400)
    const ok = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: { fil: 'donne', cleSanta: ephemere.publique, contenu },
    })
    expect(ok.statut).toBe(201)
    const autre = await genererPaireMessagerie()
    const change = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: { fil: 'donne', cleSanta: autre.publique, contenu },
    })
    expect(change.statut).toBe(409)
    const suite = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: { fil: 'donne', contenu },
    })
    expect(suite.statut).toBe(201)
  })

  it('lit à partir d’un curseur et borne la taille du fil', async () => {
    const c = await groupeTire()
    const santa = c.membres[0]!
    const { ephemere, cle } = await fil(c, santa)
    const contenu = await chiffrerMessage(cle, 'santa', 'x')
    for (let i = 0; i < 200; i++) {
      const r = await appeler('POST', `/groupes/${c.groupe}/messages`, {
        jeton: santa.jeton,
        corps: { fil: 'donne', ...(i === 0 ? { cleSanta: ephemere.publique } : {}), contenu },
      })
      expect(r.statut).toBe(201)
    }
    const trop = await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: { fil: 'donne', contenu },
    })
    expect(trop.statut).toBe(409)
    expect(trop.json.erreur).toBe('fil-plein')
    const tous = await appeler('GET', `/groupes/${c.groupe}/messages?fil=donne`, {
      jeton: santa.jeton,
    })
    expect(tous.json.messages).toHaveLength(200)
    const dernier = tous.json.messages[199].n as number
    const reste = await appeler(
      'GET',
      `/groupes/${c.groupe}/messages?fil=donne&apres=${dernier - 1}`,
      { jeton: santa.jeton },
    )
    expect(reste.json.messages).toHaveLength(1)
  })

  it('est coupée si le groupe la désactive, et effacée par un nouveau tirage', async () => {
    const coupe = await groupeDe(PRENOMS, { messagerie: false })
    await appeler('POST', `/groupes/${coupe.groupe}/tirage`, { jeton: coupe.organisateur })
    const refus = await appeler('GET', `/groupes/${coupe.groupe}/messages?fil=recu`, {
      jeton: coupe.membres[0]!.jeton,
    })
    expect(refus.statut).toBe(403)

    const c = await groupeTire()
    const santa = c.membres[0]!
    const { cible, ephemere, cle } = await fil(c, santa)
    await appeler('POST', `/groupes/${c.groupe}/messages`, {
      jeton: santa.jeton,
      corps: {
        fil: 'donne',
        cleSanta: ephemere.publique,
        contenu: await chiffrerMessage(cle, 'santa', 'un'),
      },
    })
    await appeler('POST', `/groupes/${c.groupe}/tirage/refaire`, { jeton: c.organisateur })
    const lu = await appeler('GET', `/groupes/${c.groupe}/messages?fil=recu`, {
      jeton: cible.jeton,
    })
    expect(lu.json).toEqual({ cleSanta: null, messages: [] })
  })
})

describe('entrées', () => {
  it('rejette un corps trop gros, illisible, d’un mauvais type ou avec des champs en trop', async () => {
    const c = await creer()
    const kg = c.kg
    const paire = await genererPaireMessagerie()
    const bon = { prenom: await chiffrerChamp(kg, 'prenom', 'Zoé'), clePublique: paire.publique }
    const chemin = `/groupes/${c.groupe}/participants`

    const gros = await appeler('POST', chemin, {
      brut: JSON.stringify({ ...bon, prenom: 'A'.repeat(20_000) }),
    })
    expect(gros.statut).toBe(413)
    expect((await appeler('POST', chemin, { brut: '{pas du json' })).statut).toBe(400)
    expect((await appeler('POST', chemin, { brut: '[]' })).statut).toBe(400)
    expect(
      (await appeler('POST', chemin, { brut: JSON.stringify(bon), type: 'text/plain' })).statut,
    ).toBe(415)
    expect(
      (await appeler('POST', chemin, { corps: { ...bon, role: 'organisateur' } })).statut,
    ).toBe(400)
    expect((await appeler('POST', chemin, { corps: { clePublique: paire.publique } })).statut).toBe(
      400,
    )
    expect(
      (await appeler('POST', chemin, { corps: { ...bon, prenom: 'Zoé en clair !' } })).statut,
    ).toBe(400)
    expect(
      (await appeler('POST', chemin, { corps: { ...bon, prenom: 'A'.repeat(30) } })).statut,
    ).toBe(400)
    expect((await appeler('POST', chemin, { corps: { ...bon, clePublique: 'AAAA' } })).statut).toBe(
      400,
    )
    expect((await appeler('POST', chemin, { corps: { ...bon, idee: 12 } })).statut).toBe(400)
  })

  it('valide la création : date réelle et plausible, réglages complets', async () => {
    const kg = await genererCleGroupe()
    const evenement = await chiffrerChamp(kg, 'evenement', '{}')
    const essai = (corps: unknown) => appeler('POST', '/groupes', { corps })
    expect(
      (
        await essai({
          evenement,
          dateEvenement: '2026-13-40',
          reglages: { messagerie: true, maxParticipants: 5 },
        })
      ).statut,
    ).toBe(400)
    expect(
      (
        await essai({
          evenement,
          dateEvenement: '2001-01-01',
          reglages: { messagerie: true, maxParticipants: 5 },
        })
      ).statut,
    ).toBe(400)
    expect(
      (
        await essai({
          evenement,
          dateEvenement: '2999-01-01',
          reglages: { messagerie: true, maxParticipants: 5 },
        })
      ).statut,
    ).toBe(400)
    expect(
      (await essai({ evenement, reglages: { messagerie: 'oui', maxParticipants: 5 } })).statut,
    ).toBe(400)
    expect(
      (await essai({ evenement, reglages: { messagerie: true, maxParticipants: 1 } })).statut,
    ).toBe(400)
    expect(
      (await essai({ evenement: 'clair !', reglages: { messagerie: true, maxParticipants: 5 } }))
        .statut,
    ).toBe(400)
    expect(
      (await essai({ evenement, reglages: { messagerie: true, maxParticipants: 5 } })).statut,
    ).toBe(201)
  })

  it('répond proprement aux routes et méthodes inconnues', async () => {
    const r = await appeler('GET', '/nimporte/quoi')
    expect(r.statut).toBe(404)
    expect(r.json).toEqual({ erreur: 'introuvable' })
    const m = await appeler('PATCH', '/groupes')
    expect([404, 405]).toContain(m.statut)
    const mauvaisId = await appeler('GET', '/groupes/trop-court', { jeton: 'x'.repeat(43) })
    expect(mauvaisId.statut).toBe(404)
  })
})

describe('effacement', () => {
  it('planifie l’effacement 30 jours après l’événement quand aucun rappel n’est à venir', async () => {
    // Les rappels J-7 et J-1 sont passés (événement aujourd'hui) : la première alarme est l'effacement.
    const date = dans(0)
    const c = await creer({}, date)
    const stub = env.GROUPES.getByName(c.groupe)
    const alarme = await runInDurableObject(stub, (_i, etat) => etat.storage.getAlarm())
    expect(alarme).toBe(Date.parse(`${date}T00:00:00Z`) + 31 * JOUR)
  })

  it('planifie l’alarme 90 jours après la création sans date d’événement', async () => {
    const avant = Date.now()
    const c = await creer({}, null)
    const stub = env.GROUPES.getByName(c.groupe)
    const alarme = await runInDurableObject(stub, (_i, etat) => etat.storage.getAlarm())
    expect(alarme).toBeGreaterThanOrEqual(avant + 90 * JOUR)
    expect(alarme).toBeLessThan(Date.now() + 90 * JOUR + 1000)
  })

  it('efface tout quand l’alarme sonne après l’échéance', async () => {
    const c = await groupeTire()
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 45 * JOUR })
    expect(await runDurableObjectAlarm(stub)).toBe(true)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).statut).toBe(
      404,
    )
    expect(
      (await appeler('GET', `/groupes/${c.groupe}/moi/cible`, { jeton: c.membres[0]!.jeton }))
        .statut,
    ).toBe(404)
    const reste = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql
        .exec<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(reste).toEqual([])
  })

  it('efface à la demande de l’organisateur seulement', async () => {
    const c = await groupeTire()
    const m = c.membres[0]!
    expect((await appeler('DELETE', `/groupes/${c.groupe}`, { jeton: m.jeton })).statut).toBe(401)
    expect((await appeler('DELETE', `/groupes/${c.groupe}`)).statut).toBe(401)
    expect(
      (await appeler('DELETE', `/groupes/${c.groupe}`, { jeton: c.organisateur })).statut,
    ).toBe(204)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: m.jeton })).statut).toBe(404)
  })

  it('ne crée rien pour un groupe qui n’existe pas', async () => {
    const stub = env.GROUPES.getByName('AAAAAAAAAAAAAAAAAAAAAB')
    await appeler('GET', '/groupes/AAAAAAAAAAAAAAAAAAAAAB', { jeton: 'x'.repeat(43) })
    const tables = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql
        .exec<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(tables).toEqual([])
  })
})

// ---------- Corrections de relecture ----------

async function filDe(c: Contexte, santa: Membre) {
  const idCible = await cibleDe(c, santa)
  const cible = c.membres.find((m) => m.id === idCible)!
  const ephemere = await genererPaireMessagerie()
  const cle = await deriverCleMessagerie(ephemere.privee, cible.paire.publique)
  return { cible, ephemere, cle }
}

async function ecrire(
  c: Contexte,
  santa: Membre,
  f: Awaited<ReturnType<typeof filDe>>,
  premier: boolean,
) {
  return appeler('POST', `/groupes/${c.groupe}/messages`, {
    jeton: santa.jeton,
    corps: {
      fil: 'donne',
      ...(premier ? { cleSanta: f.ephemere.publique } : {}),
      contenu: await chiffrerMessage(f.cle, 'santa', 'x'),
    },
  })
}

describe('numéros de message par fil', () => {
  it('numérote chaque fil 1, 2, 3 sans trou, quelle que soit l’activité des autres', async () => {
    const c = await groupeTire()
    const [a, b] = c.membres as [Membre, Membre]
    const fa = await filDe(c, a)
    const fb = await filDe(c, b)
    const numeros: Record<string, number[]> = { a: [], b: [] }
    for (let i = 0; i < 3; i++) {
      numeros.a!.push((await ecrire(c, a, fa, i === 0)).json.n)
      numeros.b!.push((await ecrire(c, b, fb, i === 0)).json.n)
      numeros.b!.push((await ecrire(c, b, fb, false)).json.n)
    }
    expect(numeros.a).toEqual([1, 2, 3])
    expect(numeros.b).toEqual([1, 2, 3, 4, 5, 6])
    const lu = await appeler('GET', `/groupes/${c.groupe}/messages?fil=recu`, {
      jeton: fa.cible.jeton,
    })
    expect(lu.json.messages.map((m: { n: number }) => m.n)).toEqual([1, 2, 3])
  })
})

describe('qui suis-je', () => {
  it('dit à l’organisateur qu’il l’est, sans id', async () => {
    const c = await groupeDe(['A', 'B'])
    const r = await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })
    expect(r.json.moi).toEqual({
      id: null,
      organisateur: true,
      derniers: null,
      rappel: false,
      rappelEnAttente: false,
      changee: false,
    })
  })

  it('donne à un participant son id et le dernier numéro de ses deux fils', async () => {
    const c = await groupeTire()
    const [a] = c.membres as [Membre]
    const avant = await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })
    expect(avant.json.moi).toEqual({
      id: a.id,
      organisateur: false,
      derniers: { donne: 0, recu: 0 },
      rappel: false,
      rappelEnAttente: false,
      changee: false,
    })

    const f = await filDe(c, a)
    await ecrire(c, a, f, true)
    await ecrire(c, a, f, false)
    const santa = await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })
    expect(santa.json.moi.derniers).toEqual({ donne: 2, recu: 0 })
    const cible = await appeler('GET', `/groupes/${c.groupe}`, { jeton: f.cible.jeton })
    expect(cible.json.moi.derniers.recu).toBe(2)
    expect(cible.json.moi.id).toBe(f.cible.id)
  })
})

describe('retrait d’un inscrit', () => {
  it('permet à l’organisateur de retirer un inscrit, qui peut se réinscrire (lien perdu)', async () => {
    const c = await groupeDe(['A', 'B', 'C'])
    const [a, b] = c.membres as [Membre, Membre, Membre]
    await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: {
        exclusions: [
          { de: a.id, pour: b.id },
          { de: b.id, pour: a.id },
        ],
      },
    })
    const r = await appeler('DELETE', `/groupes/${c.groupe}/participants/${a.id}`, {
      jeton: c.organisateur,
    })
    expect(r.statut).toBe(204)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).statut).toBe(401)
    const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })
    expect(etat.json.inscrits).toBe(2)
    const ex = await appeler('GET', `/groupes/${c.groupe}/exclusions`, { jeton: c.organisateur })
    expect(ex.json).toEqual({ exclusions: [] })
    expect((await rejoindre(c, 'A')).r.statut).toBe(201)
  })

  it('refuse le retrait par un participant ou d’un inconnu', async () => {
    const c = await groupeDe(['A', 'B'])
    const [a, b] = c.membres as [Membre, Membre]
    expect(
      (await appeler('DELETE', `/groupes/${c.groupe}/participants/${b.id}`, { jeton: a.jeton }))
        .statut,
    ).toBe(401)
    expect(
      (
        await appeler('DELETE', `/groupes/${c.groupe}/participants/${'f'.repeat(24)}`, {
          jeton: c.organisateur,
        })
      ).statut,
    ).toBe(404)
    expect(
      (
        await appeler('DELETE', `/groupes/${c.groupe}/participants/pas-un-id`, {
          jeton: c.organisateur,
        })
      ).statut,
    ).toBe(404)
  })

  it('permet à un participant de se désinscrire avant le tirage', async () => {
    const c = await groupeDe(['A', 'B', 'C'])
    const [a] = c.membres as [Membre]
    expect((await appeler('DELETE', `/groupes/${c.groupe}/moi`, { jeton: a.jeton })).statut).toBe(
      204,
    )
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).statut).toBe(401)
    expect(
      (await appeler('DELETE', `/groupes/${c.groupe}/moi`, { jeton: c.organisateur })).statut,
    ).toBe(401)
  })

  it('refuse explicitement tout retrait après le tirage', async () => {
    const c = await groupeTire()
    const [a, b] = c.membres as [Membre, Membre]
    const parOrga = await appeler('DELETE', `/groupes/${c.groupe}/participants/${b.id}`, {
      jeton: c.organisateur,
    })
    expect(parOrga.statut).toBe(409)
    expect(parOrga.json.erreur).toBe('deja-tire')
    const parLui = await appeler('DELETE', `/groupes/${c.groupe}/moi`, { jeton: a.jeton })
    expect(parLui.statut).toBe(409)
    expect(parLui.json.erreur).toBe('deja-tire')
  })
})

describe('lecture des exclusions', () => {
  it('est réservée à l’organisateur', async () => {
    const c = await groupeDe(['A', 'B', 'C'])
    const [a, b] = c.membres as [Membre, Membre, Membre]
    await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions: [{ de: a.id, pour: b.id }] },
    })
    const r = await appeler('GET', `/groupes/${c.groupe}/exclusions`, { jeton: c.organisateur })
    expect(r.json).toEqual({ exclusions: [{ de: a.id, pour: b.id }] })
    expect(
      (await appeler('GET', `/groupes/${c.groupe}/exclusions`, { jeton: a.jeton })).statut,
    ).toBe(401)
    expect((await appeler('GET', `/groupes/${c.groupe}/exclusions`)).statut).toBe(401)
  })
})

describe('événement terminé', () => {
  it('bloque exclusions, tirage et nouveau tirage', async () => {
    const c = await creer({}, dans(0))
    const membres: Membre[] = []
    for (const nom of PRENOMS) membres.push((await rejoindre(c, nom)).membre)
    const tire = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(tire.statut).toBe(200)

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * JOUR })
    const [a, b] = membres as [Membre, Membre]
    const exclusions = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions: [{ de: a.id, pour: b.id }] },
    })
    const refaire = await appeler('POST', `/groupes/${c.groupe}/tirage/refaire`, {
      jeton: c.organisateur,
    })
    for (const r of [exclusions, refaire]) {
      expect(r.statut).toBe(410)
      expect(r.json.erreur).toBe('termine')
    }
  })

  it('bloque le premier tirage d’un événement passé', async () => {
    const c = await creer({}, dans(0))
    for (const nom of PRENOMS) await rejoindre(c, nom)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * JOUR })
    const r = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(r.statut).toBe(410)
  })
})

describe('plafond d’exclusions', () => {
  it('accepte jusqu’à n × (n - 1) exclusions, au-delà des 16 Ko des autres routes', async () => {
    const c = await groupeDe(
      Array.from({ length: 50 }, (_, i) => `P${i}`),
      { maxParticipants: 50 },
    )
    const ids = c.membres.map((m) => m.id)
    // Tout est exclu sauf l’anneau i → i + 1 : un tirage reste possible.
    const exclusions = ids.flatMap((de, i) =>
      ids.filter((_p, j) => j !== i && j !== (i + 1) % ids.length).map((pour) => ({ de, pour })),
    )
    expect(exclusions.length).toBe(50 * 49 - 50)
    expect(JSON.stringify({ exclusions }).length).toBeGreaterThan(16 * 1024)
    const r = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions },
    })
    expect(r.statut).toBe(200)
    const t = await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    expect(t.statut).toBe(200)
    expect(await cibleDe(c, c.membres[0]!)).toBe(ids[1])
  }, 20_000) // Groupe au plafond d’exclusions : lourd, plus de 5 s sur une machine de CI chargée.

  it('refuse plus d’exclusions que n × (n - 1) et garde 16 Ko ailleurs', async () => {
    const c = await groupeDe(['A', 'B', 'C'])
    const [a, b] = c.membres as [Membre, Membre, Membre]
    const trop = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      corps: { exclusions: Array.from({ length: 7 }, () => ({ de: a.id, pour: b.id })) },
    })
    expect(trop.statut).toBe(400)
    const gros = await appeler('POST', `/groupes/${c.groupe}/participants`, {
      brut: JSON.stringify({ x: 'A'.repeat(17_000) }),
    })
    expect(gros.statut).toBe(413)
    const enorme = await appeler('POST', `/groupes/${c.groupe}/exclusions`, {
      jeton: c.organisateur,
      brut: JSON.stringify({ exclusions: [], x: 'A'.repeat(200_000) }),
    })
    expect(enorme.statut).toBe(413)
  })
})

describe('limitation de débit', () => {
  const creation = async (ip: string) => {
    const kg = await genererCleGroupe()
    return appeler('POST', '/groupes', {
      ip,
      corps: {
        evenement: await chiffrerChamp(kg, 'evenement', '{}'),
        reglages: { messagerie: true, maxParticipants: 5 },
      },
    })
  }

  it('limite la création de groupes par adresse, sans gêner les autres', async () => {
    const statuts: number[] = []
    for (let i = 0; i < 12; i++) statuts.push((await creation('203.0.113.7')).statut)
    expect(statuts.slice(0, 10)).toEqual(Array(10).fill(201))
    expect(statuts.slice(10)).toEqual([429, 429])
    const r = await creation('203.0.113.7')
    expect(r.json).toEqual({ erreur: 'trop-de-requetes' })
    expect(r.entetes.get('retry-after')).toBe('60')
    expect((await creation('203.0.113.8')).statut).toBe(201)
  })

  it('limite les inscriptions par groupe et par adresse', async () => {
    const c = await creer({ maxParticipants: 50 })
    const paire = await genererPaireMessagerie()
    const corps = {
      prenom: await chiffrerChamp(c.kg, 'prenom', 'Zoé'),
      clePublique: paire.publique,
    }
    const statuts: number[] = []
    for (let i = 0; i < 22; i++) {
      statuts.push(
        (await appeler('POST', `/groupes/${c.groupe}/participants`, { ip: '203.0.113.9', corps }))
          .statut,
      )
    }
    expect(statuts.slice(0, 20)).toEqual(Array(20).fill(201))
    expect(statuts.slice(20)).toEqual([429, 429])
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/participants`, { ip: '203.0.113.10', corps }))
        .statut,
    ).toBe(201)
  })

  it('limite les messages par groupe et par adresse', async () => {
    const c = await groupeTire()
    const santa = c.membres[0]!
    const f = await filDe(c, santa)
    const statuts: number[] = []
    for (let i = 0; i < 32; i++) {
      const contenu = await chiffrerMessage(f.cle, 'santa', 'x')
      const r = await appeler('POST', `/groupes/${c.groupe}/messages`, {
        ip: '203.0.113.11',
        jeton: santa.jeton,
        corps: { fil: 'donne', ...(i === 0 ? { cleSanta: f.ephemere.publique } : {}), contenu },
      })
      statuts.push(r.statut)
    }
    expect(statuts.slice(0, 30)).toEqual(Array(30).fill(201))
    expect(statuts.slice(30)).toEqual([429, 429])
  })
})

describe('ouverture des inscriptions (sans jeton)', () => {
  it('dit si on peut encore s’inscrire, sans rien révéler d’autre', async () => {
    const c = await creer({ maxParticipants: 3 })
    const ouvert = await appeler('GET', `/groupes/${c.groupe}/ouverture`)
    expect(ouvert.statut).toBe(200)
    expect(ouvert.json).toMatchObject({ tire: false, complet: false })

    for (const nom of ['A', 'B', 'C']) await rejoindre(c, nom)
    const complet = await appeler('GET', `/groupes/${c.groupe}/ouverture`)
    expect(complet.json).toMatchObject({ tire: false, complet: true })

    await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })
    const tire = await appeler('GET', `/groupes/${c.groupe}/ouverture`)
    expect(tire.json).toMatchObject({ tire: true, complet: true })
    expect(tire.texte).not.toContain('participants')
  })

  it('répond 404 pour un groupe inconnu ou effacé, sans rien écrire', async () => {
    expect((await appeler('GET', '/groupes/AAAAAAAAAAAAAAAAAAAAAC/ouverture')).statut).toBe(404)
    expect((await appeler('GET', '/groupes/trop-court/ouverture')).statut).toBe(404)
    const c = await groupeTire()
    await appeler('DELETE', `/groupes/${c.groupe}`, { jeton: c.organisateur })
    expect((await appeler('GET', `/groupes/${c.groupe}/ouverture`)).statut).toBe(404)
  })
})

describe('alarme d’effacement du groupe', () => {
  it('fait échouer la création, sans rien garder, si l’alarme ne peut pas être posée', async () => {
    const stub = env.GROUPES.getByName('DDDDDDDDDDDDDDDDDDDDDD')
    const resultat = await runInDurableObject(stub, async (instance, etat) => {
      vi.spyOn(etat.storage, 'setAlarm').mockRejectedValue(new Error('alarme refusée'))
      return instance.creer({
        id: 'DDDDDDDDDDDDDDDDDDDDDD',
        empreinteOrganisateur: 'e'.repeat(64),
        evenement: 'A'.repeat(40),
        dateEvenement: null,
        reglages: { messagerie: true, maxParticipants: 5 },
      })
    })
    expect(resultat.ok).toBe(false)
    const tables = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql
        .exec<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(tables).toEqual([])
    expect(
      (await appeler('GET', '/groupes/DDDDDDDDDDDDDDDDDDDDDD', { jeton: 'x'.repeat(43) })).statut,
    ).toBe(404)
  })

  it('pose l’alarme avant de répondre : jamais de groupe sans date d’effacement', async () => {
    const c = await creer()
    const alarme = await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) =>
      e.storage.getAlarm(),
    )
    expect(alarme).not.toBeNull()
  })
})
