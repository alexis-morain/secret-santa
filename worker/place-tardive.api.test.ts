import { env, exports } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chiffrerChamp, genererCleGroupe, genererPaireMessagerie } from '../src/crypto/groupe'
import { definirClientMail, type MailSortant } from './mail'

const JOUR = 86_400_000
const BASE = 'https://exemple.test/secretsanta/api'
let compteurIp = 0
let compteurMail = 0

async function appeler(
  methode: string,
  chemin: string,
  o: { jeton?: string; corps?: unknown } = {},
) {
  compteurIp += 1
  const en: Record<string, string> = {
    'X-Turnstile': 'bon',
    'CF-Connecting-IP': `10.7.${(compteurIp >> 8) & 255}.${compteurIp & 255}`,
  }
  if (o.jeton) en.Authorization = `Bearer ${o.jeton}`
  if (o.corps !== undefined) en['Content-Type'] = 'application/json'
  const r = await exports.default.fetch(`${BASE}${chemin}`, {
    method: methode,
    headers: en,
    ...(o.corps === undefined ? {} : { body: JSON.stringify(o.corps) }),
  })
  const texte = await r.text()
  return { statut: r.status, texte, json: (texte ? JSON.parse(texte) : null) as any } // eslint-disable-line @typescript-eslint/no-explicit-any
}

const dans = (jours: number) => new Date(Date.now() + jours * JOUR).toISOString().slice(0, 10)
const adresse = (nom: string) => `${nom}.${(compteurMail += 1)}.${Date.now()}@exemple.test`

type Groupe = { kg: CryptoKey; groupe: string; organisateur: string }
type Membre = { nom: string; id: string; jeton: string }

async function creer(maxParticipants = 20, date: string | null = dans(20)): Promise<Groupe> {
  const kg = await genererCleGroupe()
  const r = await appeler('POST', '/groupes', {
    corps: {
      evenement: await chiffrerChamp(kg, 'evenement', '{}'),
      ...(date ? { dateEvenement: date } : {}),
      reglages: { messagerie: true, maxParticipants },
    },
  })
  expect(r.statut).toBe(201)
  return { kg, groupe: r.json.id, organisateur: r.json.jetonOrganisateur }
}

async function rejoindre(g: Groupe, nom: string, extra: Record<string, unknown> = {}) {
  const paire = await genererPaireMessagerie()
  const r = await appeler('POST', `/groupes/${g.groupe}/participants`, {
    corps: {
      prenom: await chiffrerChamp(g.kg, 'prenom', nom),
      clePublique: paire.publique,
      ...extra,
    },
  })
  return { r, membre: { nom, id: r.json?.participant, jeton: r.json?.jeton } as Membre }
}

/** Un groupe de quatre, tiré. */
async function groupeTire(maxParticipants = 20, date: string | null = dans(20)) {
  const g = await creer(maxParticipants, date)
  const membres: Membre[] = []
  for (const nom of ['Alice', 'Bastien', 'Chloé', 'David']) {
    const { r, membre } = await rejoindre(g, nom)
    expect(r.statut).toBe(201)
    membres.push(membre)
  }
  expect(
    (await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })).statut,
  ).toBe(200)
  return { ...g, membres }
}

const cibleDe = async (g: Groupe, m: Membre) =>
  (await appeler('GET', `/groupes/${g.groupe}/moi/cible`, { jeton: m.jeton })).json.cible as string

const ouvrirPlace = (g: Groupe, cede: string | null, jeton = g.organisateur) =>
  appeler('POST', `/groupes/${g.groupe}/place-tardive`, { jeton, corps: { cede } })

const sql = <T extends Record<string, string | number | null>>(g: Groupe, requete: string) =>
  runInDurableObject(env.GROUPES.getByName(g.groupe), (_i, e) =>
    e.storage.sql.exec<T>(requete).toArray(),
  )

function fauxClient() {
  const envoyes: MailSortant[] = []
  const echecs = { restants: 0 }
  definirClientMail(() => ({
    envoyer: async (m) => {
      if (echecs.restants > 0) {
        echecs.restants -= 1
        throw new Error('resend-refus-500')
      }
      envoyes.push(m)
    },
  }))
  const confirmations = () => envoyes.filter((m) => /Confirm/.test(m.sujet))
  const changements = () => envoyes.filter((m) => !/Confirm/.test(m.sujet))
  return { envoyes, echecs, confirmations, changements }
}

async function confirmer(envoyes: MailSortant[], a: string) {
  const m = [...envoyes].reverse().find((x) => x.a === a && /Confirm/.test(x.sujet))
  const f = /#c\.([A-Za-z0-9_-]{22})\.([0-9a-f]{24})\.([A-Za-z0-9_-]{43})/.exec(m?.texte ?? '')
  expect(f).not.toBeNull()
  expect((await appeler('POST', `/groupes/${f![1]}/confirmations/${f![2]}/${f![3]}`)).statut).toBe(
    204,
  )
}

beforeEach(() => definirClientMail(null))
afterEach(() => {
  definirClientMail(null)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ouvrir une place après le tirage', () => {
  it('l’organisateur ouvre une place, la voit dans l’état, l’annule avec null', async () => {
    const g = await groupeTire()
    const [a] = g.membres
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
    expect((await ouvrirPlace(g, a!.id)).statut).toBe(200)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json).toMatchObject({
      tire: true,
      placeTardive: true,
    })
    const etat = await appeler('GET', `/groupes/${g.groupe}`, { jeton: g.organisateur })
    expect(etat.json.placeTardive).toBe(true)
    expect((await ouvrirPlace(g, null)).statut).toBe(200)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
  })

  it('refuse un participant, un faux jeton, un corps invalide', async () => {
    const g = await groupeTire()
    const [a] = g.membres
    expect((await ouvrirPlace(g, a!.id, a!.jeton)).statut).toBe(401)
    expect((await ouvrirPlace(g, a!.id, 'faux')).statut).toBe(401)
    expect(
      (
        await appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
          jeton: g.organisateur,
          corps: { cede: a!.id, autre: 1 },
        })
      ).statut,
    ).toBe(400)
    expect(
      (
        await appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
          jeton: g.organisateur,
          corps: {},
        })
      ).statut,
    ).toBe(400)
    expect((await ouvrirPlace(g, 'pas-un-id')).statut).toBe(400)
  })

  it('refuse avant le tirage, après l’événement, quand le groupe est complet, ou pour un id inconnu', async () => {
    const avant = await creer()
    const { membre } = await rejoindre(avant, 'Alice')
    const r = await ouvrirPlace(avant, membre.id)
    expect([r.statut, r.json.erreur]).toEqual([409, 'pas-tire'])

    const g = await groupeTire()
    const inconnu = await ouvrirPlace(g, 'f'.repeat(24))
    expect([inconnu.statut, inconnu.json.erreur]).toEqual([422, 'cede-inconnu'])

    const plein = await groupeTire(4)
    const c = await ouvrirPlace(plein, plein.membres[0]!.id)
    expect([c.statut, c.json.erreur]).toEqual([409, 'complet'])

    const passe = await groupeTire()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * JOUR })
    const t = await ouvrirPlace(passe, passe.membres[0]!.id)
    expect([t.statut, t.json.erreur]).toEqual([410, 'termine'])
  })

  it('une place fermée par l’événement terminé n’est plus annoncée', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!.id)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * JOUR })
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
    const { r } = await rejoindre(g, 'Eva')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
  })

  it('un nouveau tirage ferme la place et efface les mentions de cible changée', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!.id)
    await rejoindre(g, 'Eva')
    await ouvrirPlace(g, g.membres[1]!.id)
    expect(
      (await appeler('POST', `/groupes/${g.groupe}/tirage/refaire`, { jeton: g.organisateur }))
        .statut,
    ).toBe(200)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
    const etat = await appeler('GET', `/groupes/${g.groupe}`, { jeton: g.membres[0]!.jeton })
    expect(etat.json.moi.changee).toBe(false)
  })
})

describe('s’inscrire sur une place ouverte', () => {
  it('sans place ouverte, le tirage déjà fait ferme toujours l’inscription', async () => {
    const g = await groupeTire()
    const { r } = await rejoindre(g, 'Eva')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
    expect(await sql(g, 'SELECT id FROM participants')).toHaveLength(4)
  })

  it('coupe la flèche A → B en A → nouveau → B : seul A change de cible', async () => {
    const g = await groupeTire()
    const avant = await Promise.all(g.membres.map((m) => cibleDe(g, m)))
    const a = g.membres[0]!
    await ouvrirPlace(g, a.id)
    const { r, membre: eva } = await rejoindre(g, 'Eva')
    expect(r.statut).toBe(201)
    expect(await cibleDe(g, eva)).toBe(avant[0])
    expect(await cibleDe(g, a)).toBe(eva.id)
    for (let i = 1; i < 4; i += 1) expect(await cibleDe(g, g.membres[i]!)).toBe(avant[i])
    // Une permutation : chacun a un Santa, et un seul.
    const toutes = [...(await Promise.all(g.membres.map((m) => cibleDe(g, m)))), avant[0]]
    expect(new Set(toutes).size).toBe(5)
  })

  it('une seule personne par place : la suivante est refusée comme avant', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!.id)
    expect((await rejoindre(g, 'Eva')).r.statut).toBe(201)
    const { r } = await rejoindre(g, 'Félix')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
    expect(await sql(g, 'SELECT id FROM participants')).toHaveLength(5)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
  })

  it('la place peut passer à un autre donneur tant que personne ne l’a prise', async () => {
    const g = await groupeTire()
    const [a, b] = g.membres
    await ouvrirPlace(g, a!.id)
    await ouvrirPlace(g, b!.id)
    const cibleB = await cibleDe(g, b!)
    const { membre: eva } = await rejoindre(g, 'Eva')
    expect(await cibleDe(g, eva)).toBe(cibleB)
    expect(await cibleDe(g, b!)).toBe(eva.id)
  })

  it('une place annulée referme l’inscription', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!.id)
    await ouvrirPlace(g, null)
    const { r } = await rejoindre(g, 'Eva')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
  })

  it('dit « cible changée » à A seul, jamais à l’organisateur ni aux autres', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!.id)
    await rejoindre(g, 'Eva')
    const lire = (jeton: string) => appeler('GET', `/groupes/${g.groupe}`, { jeton })
    expect((await lire(g.membres[0]!.jeton)).json.moi.changee).toBe(true)
    expect((await lire(g.membres[1]!.jeton)).json.moi.changee).toBe(false)
    const orga = await lire(g.organisateur)
    expect(orga.json.moi.changee).toBe(false)
    expect(orga.json.placeTardive).toBe(false)
    // L'organisateur ne lit toujours aucune paire.
    expect(orga.texte).not.toMatch(/cible"\s*:\s*"/)
    expect(
      (await appeler('GET', `/groupes/${g.groupe}/moi/cible`, { jeton: g.organisateur })).statut,
    ).toBe(401)
  })

  it('supprime le fil et les messages rangés sous l’ancienne cible, et rien d’autre', async () => {
    const g = await groupeTire()
    const [a, b] = g.membres
    const cibleA = await cibleDe(g, a!)
    const autres = g.membres.map((m) => m.id).filter((id) => id !== cibleA)
    await runInDurableObject(env.GROUPES.getByName(g.groupe), (_i, e) => {
      for (const cible of [cibleA, autres[0]!, autres[1]!]) {
        e.storage.sql.exec('INSERT INTO fils (cible, cle_santa) VALUES (?, ?)', cible, 'k')
        e.storage.sql.exec(
          "INSERT INTO messages (cible, n, sens, contenu, cree_le) VALUES (?, 1, 'santa', 'x', 1)",
          cible,
        )
        e.storage.sql.exec(
          "INSERT INTO messages (cible, n, sens, contenu, cree_le) VALUES (?, 2, 'cible', 'y', 2)",
          cible,
        )
      }
    })
    expect(b).toBeDefined()
    await ouvrirPlace(g, a!.id)
    expect((await rejoindre(g, 'Eva')).r.statut).toBe(201)
    expect(await sql(g, `SELECT cible FROM fils WHERE cible = '${cibleA}'`)).toEqual([])
    expect(await sql(g, `SELECT cible FROM messages WHERE cible = '${cibleA}'`)).toEqual([])
    const restants = await sql<{ cible: string; n: number }>(
      g,
      'SELECT cible, COUNT(*) AS n FROM messages GROUP BY cible ORDER BY cible',
    )
    expect(restants.map((l) => l.cible).sort()).toEqual([autres[0]!, autres[1]!].sort())
    expect(restants.every((l) => l.n === 2)).toBe(true)
    expect(await sql(g, 'SELECT cible FROM fils')).toHaveLength(2)
  })

  it('refuse un groupe qui vient de se remplir, sans rien changer', async () => {
    const g = await groupeTire(5)
    await ouvrirPlace(g, g.membres[0]!.id)
    // Entre l’ouverture et l’inscription, le plafond baisse à ce qui est déjà inscrit.
    await runInDurableObject(env.GROUPES.getByName(g.groupe), (_i, e) =>
      e.storage.sql.exec(
        'UPDATE groupe SET reglages = ?',
        JSON.stringify({ messagerie: true, maxParticipants: 4 }),
      ),
    )
    const cibleA = await cibleDe(g, g.membres[0]!)
    const { r } = await rejoindre(g, 'Eva')
    expect([r.statut, r.json.erreur]).toEqual([409, 'complet'])
    expect(await cibleDe(g, g.membres[0]!)).toBe(cibleA)
  })

  it('l’insertion est atomique : une erreur en cours de route ne laisse rien', async () => {
    const g = await groupeTire()
    const a = g.membres[0]!
    const cibleA = await cibleDe(g, a)
    await ouvrirPlace(g, a.id)
    // Un trigger fait échouer la mise à jour de A : l’inscrit ne doit pas rester.
    await sql(
      g,
      `CREATE TRIGGER casse BEFORE UPDATE OF cible ON participants
       BEGIN SELECT RAISE(ABORT, 'casse'); END`,
    )
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { r } = await rejoindre(g, 'Eva')
    expect(r.statut).toBe(500)
    await sql(g, 'DROP TRIGGER casse')
    expect(await sql(g, 'SELECT id FROM participants')).toHaveLength(4)
    expect(await cibleDe(g, a)).toBe(cibleA)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(true)
  })
})

describe('prévenir A par mail', () => {
  it('écrit à A, adresse confirmée, avec la désinscription des rappels et sans aucun prénom', async () => {
    const f = fauxClient()
    const g = await creer()
    const mail = adresse('alice')
    const alice = (await rejoindre(g, 'Alice', { mail, langue: 'fr' })).membre
    await confirmer(f.envoyes, mail)
    for (const nom of ['Bastien', 'Chloé', 'David']) await rejoindre(g, nom)
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    await ouvrirPlace(g, alice.id)
    const eva = await rejoindre(g, 'Eva')
    expect(eva.r.statut).toBe(201)
    const [m] = f.changements()
    expect(f.changements()).toHaveLength(1)
    expect(m!.a).toBe(mail)
    expect(m!.de).toMatch(/@santa\.morain\.fr>?$/)
    expect(m!.sujet).toBe('Ta cible Secret Santa a changé')
    expect(m!.texte).not.toMatch(/Alice|Bastien|Chloé|David|Eva/)
    expect(m!.texte).not.toMatch(/#(p|g|o|1|2)\./)
    expect(m!.texte).toMatch(
      new RegExp(
        `https://alexis\\.morain\\.fr/secretsanta/#r\\.${g.groupe}\\.${alice.id}\\.[A-Za-z0-9_-]{43}`,
      ),
    )
    expect(m!.entetes?.['List-Unsubscribe']).toMatch(
      new RegExp(
        `^<https://alexis\\.morain\\.fr/secretsanta/api/groupes/${g.groupe}/rappels/${alice.id}/[A-Za-z0-9_-]{43}>$`,
      ),
    )
    expect(m!.entetes?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(m!.entetes?.['Reply-To']).toBeUndefined()
  })

  it('écrit en anglais à qui s’est inscrit en anglais', async () => {
    const f = fauxClient()
    const g = await creer()
    const mail = adresse('alice')
    const alice = (await rejoindre(g, 'Alice', { mail, langue: 'en' })).membre
    await confirmer(f.envoyes, mail)
    for (const nom of ['Bastien', 'Chloé']) await rejoindre(g, nom)
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    await ouvrirPlace(g, alice.id)
    await rejoindre(g, 'Eva')
    expect(f.changements()[0]!.sujet).toBe('Your Secret Santa name has changed')
  })

  it('n’écrit pas à une adresse non confirmée ni à qui n’en a pas', async () => {
    const f = fauxClient()
    const g = await creer()
    const alice = (await rejoindre(g, 'Alice', { mail: adresse('alice') })).membre
    const bastien = (await rejoindre(g, 'Bastien')).membre
    await rejoindre(g, 'Chloé')
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    await ouvrirPlace(g, alice.id)
    await rejoindre(g, 'Eva')
    await ouvrirPlace(g, bastien.id)
    await rejoindre(g, 'Félix')
    expect(f.changements()).toEqual([])
  })

  it('un envoi raté ne défait pas l’inscription, et ne journalise ni adresse ni prénom', async () => {
    const f = fauxClient()
    const g = await creer()
    const mail = adresse('alice')
    const alice = (await rejoindre(g, 'Alice', { mail })).membre
    await confirmer(f.envoyes, mail)
    for (const nom of ['Bastien', 'Chloé']) await rejoindre(g, nom)
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    await ouvrirPlace(g, alice.id)
    const journal = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    f.echecs.restants = 1
    const eva = await rejoindre(g, 'Eva')
    expect(eva.r.statut).toBe(201)
    expect(await cibleDe(g, alice)).toBe(eva.membre.id)
    const lignes = journal.mock.calls.map((a) => String(a[0])).join('\n')
    expect(lignes).toMatch(/mail-cible-changee-echec/)
    expect(lignes).not.toContain(mail)
    expect(lignes).not.toMatch(/Alice|Eva/)
  })

  it('le nouvel inscrit avec une adresse : confirmation envoyée ; si elle échoue, rien ne change', async () => {
    const f = fauxClient()
    const g = await groupeTire()
    const a = g.membres[0]!
    const cibleA = await cibleDe(g, a)
    await ouvrirPlace(g, a.id)
    const mail = adresse('eva')
    f.echecs.restants = 1
    const raté = await rejoindre(g, 'Eva', { mail })
    expect([raté.r.statut, raté.r.json.erreur]).toEqual([502, 'envoi-impossible'])
    expect(await sql(g, 'SELECT id FROM participants')).toHaveLength(4)
    expect(await cibleDe(g, a)).toBe(cibleA)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(true)
    const bon = await rejoindre(g, 'Eva', { mail })
    expect(bon.r.statut).toBe(201)
    expect(f.confirmations().at(-1)!.a).toBe(mail)
  })
})

describe('migration', () => {
  it('un groupe d’avant reçoit les deux colonnes et continue de marcher', async () => {
    const g = await groupeTire()
    await runInDurableObject(env.GROUPES.getByName(g.groupe), (i, e) => {
      e.storage.sql.exec('ALTER TABLE groupe DROP COLUMN place_tardive')
      e.storage.sql.exec('ALTER TABLE participants DROP COLUMN cible_changee_le')
      ;(i as unknown as { schemaAJour: boolean }).schemaAJour = false
    })
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
    expect((await ouvrirPlace(g, g.membres[0]!.id)).statut).toBe(200)
    expect((await rejoindre(g, 'Eva')).r.statut).toBe(201)
    const colonnes = await sql<{ name: string }>(
      g,
      "SELECT name FROM pragma_table_info('participants') WHERE name = 'cible_changee_le'",
    )
    expect(colonnes).toHaveLength(1)
  })
})
