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

/**
 * `membre` : cet inscrit est l'organisateur et cède sa propre cible (il présente son jeton de
 * participant). `'hasard'` : le serveur tire. `null` : on referme la place.
 */
const ouvrirPlace = (g: Groupe, cede: Membre | 'hasard' | null, jeton = g.organisateur) =>
  appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
    jeton,
    corps:
      cede === null || cede === 'hasard' ? { cede } : { cede: 'moi', jetonParticipant: cede.jeton },
  })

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
    expect((await ouvrirPlace(g, a!)).statut).toBe(200)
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
    expect((await ouvrirPlace(g, a!, a!.jeton)).statut).toBe(401)
    expect((await ouvrirPlace(g, a!, 'faux')).statut).toBe(401)
    const brut = (corps: unknown) =>
      appeler('POST', `/groupes/${g.groupe}/place-tardive`, { jeton: g.organisateur, corps })
    expect((await brut({ cede: 'hasard', autre: 1 })).statut).toBe(400)
    expect((await brut({})).statut).toBe(400)
    expect((await brut({ cede: 'quelquun' })).statut).toBe(400)
    // « moi » sans preuve : refusé, il n'y a rien à prouver avec le seul jeton d'organisateur.
    expect((await brut({ cede: 'moi' })).statut).toBe(400)
    // « hasard » ne prend pas de jeton de participant.
    expect((await brut({ cede: 'hasard', jetonParticipant: a!.jeton })).statut).toBe(400)
  })

  it('n’accepte plus d’id arbitraire : l’organisateur ne choisit pas qui cède', async () => {
    const g = await groupeTire()
    const [a, b] = g.membres
    for (const cede of [a!.id, b!.id, 'f'.repeat(24)]) {
      expect(
        (
          await appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
            jeton: g.organisateur,
            corps: { cede },
          })
        ).statut,
      ).toBe(400)
      expect(
        (
          await appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
            jeton: g.organisateur,
            corps: { cede, jetonParticipant: a!.jeton },
          })
        ).statut,
      ).toBe(400)
    }
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
  })

  it('« moi » exige un jeton de participant valide', async () => {
    const g = await groupeTire()
    const brut = (jetonParticipant: string) =>
      appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
        jeton: g.organisateur,
        corps: { cede: 'moi', jetonParticipant },
      })
    // Un jeton bien formé mais inconnu, un jeton mal formé, le jeton d'organisateur (pas un participant).
    expect((await brut('A'.repeat(43))).statut).toBe(401)
    expect((await brut('trop-court')).statut).toBe(400)
    expect((await brut(g.organisateur)).statut).toBe(401)
    // Le jeton d'un participant d'un autre groupe ne vaut rien ici.
    const autre = await groupeTire()
    expect((await brut(autre.membres[0]!.jeton)).statut).toBe(401)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
  })

  it('refuse avant le tirage, après l’événement, ou quand le groupe est complet', async () => {
    const avant = await creer()
    const { membre } = await rejoindre(avant, 'Alice')
    const r = await ouvrirPlace(avant, membre)
    expect([r.statut, r.json.erreur]).toEqual([409, 'pas-tire'])

    const plein = await groupeTire(4)
    const c = await ouvrirPlace(plein, plein.membres[0]!)
    expect([c.statut, c.json.erreur]).toEqual([409, 'complet'])

    const passe = await groupeTire()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * JOUR })
    const t = await ouvrirPlace(passe, passe.membres[0]!)
    expect([t.statut, t.json.erreur]).toEqual([410, 'termine'])
  })

  it('une place fermée par l’événement terminé n’est plus annoncée', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * JOUR })
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
    const { r } = await rejoindre(g, 'Eva')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
  })

  it('un nouveau tirage ferme la place et efface les mentions de cible changée', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!)
    await rejoindre(g, 'Eva')
    await ouvrirPlace(g, g.membres[1]!)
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
    await ouvrirPlace(g, a)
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
    await ouvrirPlace(g, g.membres[0]!)
    expect((await rejoindre(g, 'Eva')).r.statut).toBe(201)
    const { r } = await rejoindre(g, 'Félix')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
    expect(await sql(g, 'SELECT id FROM participants')).toHaveLength(5)
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
  })

  it('la place peut passer à un autre donneur tant que personne ne l’a prise', async () => {
    const g = await groupeTire()
    const [a, b] = g.membres
    await ouvrirPlace(g, a!)
    await ouvrirPlace(g, b!)
    const cibleB = await cibleDe(g, b!)
    const { membre: eva } = await rejoindre(g, 'Eva')
    expect(await cibleDe(g, eva)).toBe(cibleB)
    expect(await cibleDe(g, b!)).toBe(eva.id)
  })

  it('une place annulée referme l’inscription', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!)
    await ouvrirPlace(g, null)
    const { r } = await rejoindre(g, 'Eva')
    expect([r.statut, r.json.erreur]).toEqual([409, 'deja-tire'])
  })

  it('dit « cible changée » à A seul, jamais à l’organisateur ni aux autres', async () => {
    const g = await groupeTire()
    await ouvrirPlace(g, g.membres[0]!)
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
    await ouvrirPlace(g, a!)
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
    await ouvrirPlace(g, g.membres[0]!)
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
    await ouvrirPlace(g, a)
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
    await ouvrirPlace(g, alice)
    const eva = await rejoindre(g, 'Eva')
    expect(eva.r.statut).toBe(201)
    const [m] = f.changements()
    expect(f.changements()).toHaveLength(1)
    expect(m!.a).toBe(mail)
    expect(m!.de).toMatch(/@santa\.morain\.fr>?$/)
    expect(m!.sujet).toBe('Ta cible Secret Santa a changé')
    expect(m!.texte).not.toMatch(/Alice|Bastien|Chloé|David|Eva/)
    expect(m!.texte).toContain('parle-en à l’organisateur')
    expect(m!.texte).not.toContain('parles-en')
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
    await ouvrirPlace(g, alice)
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
    await ouvrirPlace(g, alice)
    await rejoindre(g, 'Eva')
    await ouvrirPlace(g, bastien)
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
    await ouvrirPlace(g, alice)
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
    await ouvrirPlace(g, a)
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
    expect((await ouvrirPlace(g, g.membres[0]!)).statut).toBe(200)
    expect((await rejoindre(g, 'Eva')).r.statut).toBe(201)
    const colonnes = await sql<{ name: string }>(
      g,
      "SELECT name FROM pragma_table_info('participants') WHERE name = 'cible_changee_le'",
    )
    expect(colonnes).toHaveLength(1)
  })
})

describe('« au hasard » : le serveur tire qui cède, et ne le dit à personne', () => {
  it('ne répond rien d’identifiant, ne garde que « hasard » et le montre à personne', async () => {
    const g = await groupeTire()
    const r = await ouvrirPlace(g, 'hasard')
    expect([r.statut, r.json]).toEqual([200, { ok: true }])
    expect(await sql(g, 'SELECT place_tardive FROM groupe')).toEqual([{ place_tardive: 'hasard' }])
    const etat = await appeler('GET', `/groupes/${g.groupe}`, { jeton: g.organisateur })
    expect(etat.json.placeTardive).toBe(true)
    expect(Object.keys(etat.json).sort()).toEqual(
      [
        'dateEvenement',
        'evenement',
        'inscrits',
        'moi',
        'participants',
        'placeTardive',
        'reglages',
        'tire',
      ].sort(),
    )
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json).toEqual({
      tire: true,
      complet: false,
      dateEvenement: expect.any(String),
      placeTardive: true,
    })
  })

  it('tire A parmi les inscrits au moment de l’inscription : un seul change, les autres restent', async () => {
    const g = await groupeTire()
    const avant = await Promise.all(g.membres.map((m) => cibleDe(g, m)))
    await ouvrirPlace(g, 'hasard')
    const { r, membre: eva } = await rejoindre(g, 'Eva')
    expect(r.statut).toBe(201)
    const apres = await Promise.all(g.membres.map((m) => cibleDe(g, m)))
    const changes = g.membres.flatMap((_, i) => (apres[i] === avant[i] ? [] : [i]))
    expect(changes).toHaveLength(1)
    const i = changes[0]!
    expect(apres[i]).toBe(eva.id)
    expect(await cibleDe(g, eva)).toBe(avant[i])
    for (const [k, m] of g.membres.entries()) {
      const etat = await appeler('GET', `/groupes/${g.groupe}`, { jeton: m.jeton })
      expect(etat.json.moi.changee).toBe(k === i)
    }
    expect(await sql(g, 'SELECT place_tardive FROM groupe')).toEqual([{ place_tardive: null }])
  })

  it('tire sans favori : sur 30 groupes de 3, plus d’un inscrit est tiré', async () => {
    const tires = new Set<number>()
    for (let essai = 0; essai < 30; essai += 1) {
      const g = await creer()
      const membres: Membre[] = []
      for (const nom of ['A', 'B', 'C']) membres.push((await rejoindre(g, nom)).membre)
      await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
      await ouvrirPlace(g, 'hasard')
      const { membre: eva } = await rejoindre(g, 'Eva')
      for (const [i, m] of membres.entries()) if ((await cibleDe(g, m)) === eva.id) tires.add(i)
    }
    expect(tires.size).toBeGreaterThan(1)
  })

  it('le prévient comme avant : mail s’il a une adresse confirmée', async () => {
    const f = fauxClient()
    const g = await creer()
    const mail = adresse('seule')
    const seule = (await rejoindre(g, 'Seule', { mail })).membre
    await confirmer(f.envoyes, mail)
    await rejoindre(g, 'Autre')
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    await ouvrirPlace(g, 'hasard')
    const { membre: eva } = await rejoindre(g, 'Eva')
    const change = (await cibleDe(g, seule)) === eva.id
    expect(f.changements().length).toBe(change ? 1 : 0)
  })
})

describe('le scénario d’attaque : l’organisateur ne lit pas la cible de quelqu’un d’autre', () => {
  it('ouvre, s’inscrit lui-même, lit sa cible : il ne peut pas désigner X', async () => {
    const g = await creer()
    const membres: Membre[] = []
    for (const nom of ['Olivier', 'Xavier', 'Yann', 'Zoé']) {
      membres.push((await rejoindre(g, nom)).membre)
    }
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    const [olivier, xavier] = membres as [Membre, Membre]
    const cibleDeX = await cibleDe(g, xavier)
    const cibleDOlivier = await cibleDe(g, olivier)
    // Par id : refusé, quel que soit le jeton présenté.
    for (const corps of [
      { cede: xavier.id },
      { cede: xavier.id, jetonParticipant: olivier.jeton },
      { cede: 'moi', jetonParticipant: xavier.id },
      { cede: 'moi', jetonParticipant: 'x'.repeat(43) },
    ]) {
      const r = await appeler('POST', `/groupes/${g.groupe}/place-tardive`, {
        jeton: g.organisateur,
        corps,
      })
      expect(r.statut).toBeGreaterThanOrEqual(400)
    }
    expect((await appeler('GET', `/groupes/${g.groupe}/ouverture`)).json.placeTardive).toBe(false)
    // Avec « moi », il cède sa propre cible : en s'inscrivant il ne lit que ce qu'il savait déjà.
    expect((await ouvrirPlace(g, olivier)).statut).toBe(200)
    const { membre: pirate } = await rejoindre(g, 'Olivier bis')
    expect(await cibleDe(g, pirate)).toBe(cibleDOlivier)
    expect(await cibleDe(g, pirate)).not.toBe(cibleDeX)
  })
})

describe('mails', () => {
  it('ne prévient pas celui qui s’est désinscrit des mails', async () => {
    const f = fauxClient()
    const g = await creer()
    const mail = adresse('alice')
    const alice = (await rejoindre(g, 'Alice', { mail })).membre
    await confirmer(f.envoyes, mail)
    for (const nom of ['Bastien', 'Chloé']) await rejoindre(g, nom)
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    expect(
      (await appeler('DELETE', `/groupes/${g.groupe}/moi/mail`, { jeton: alice.jeton })).statut,
    ).toBe(204)
    await ouvrirPlace(g, alice)
    expect((await rejoindre(g, 'Eva')).r.statut).toBe(201)
    expect(f.changements()).toEqual([])
  })

  it('ne prévient pas celui qui s’est désinscrit en un clic depuis un mail', async () => {
    const f = fauxClient()
    const g = await creer()
    const mail = adresse('alice')
    const alice = (await rejoindre(g, 'Alice', { mail })).membre
    await confirmer(f.envoyes, mail)
    for (const nom of ['Bastien', 'Chloé']) await rejoindre(g, nom)
    await appeler('POST', `/groupes/${g.groupe}/tirage`, { jeton: g.organisateur })
    const lignes = await sql<{ jeton_rappel: string }>(
      g,
      `SELECT jeton_rappel FROM participants WHERE id = '${alice.id}'`,
    )
    expect(
      (await appeler('POST', `/groupes/${g.groupe}/rappels/${alice.id}/${lignes[0]!.jeton_rappel}`))
        .statut,
    ).toBe(204)
    await ouvrirPlace(g, alice)
    await rejoindre(g, 'Eva')
    expect(f.changements()).toEqual([])
  })
})

describe('messagerie : la numérotation ne revient pas en arrière', () => {
  it('le fil remplacé de B repart au-delà de l’ancien dernier numéro', async () => {
    const g = await groupeTire()
    const [a, b] = g.membres as [Membre, Membre, Membre, Membre]
    const cibleA = await cibleDe(g, a)
    const cible = g.membres.find((m) => m.id === cibleA) ?? b
    await runInDurableObject(env.GROUPES.getByName(g.groupe), (_i, e) => {
      e.storage.sql.exec('INSERT INTO fils (cible, cle_santa) VALUES (?, ?)', cibleA, 'k')
      for (const n of [1, 2, 3]) {
        e.storage.sql.exec(
          "INSERT INTO messages (cible, n, sens, contenu, cree_le) VALUES (?, ?, 'santa', 'x', 1)",
          cibleA,
          n,
        )
      }
    })
    await ouvrirPlace(g, a)
    const { membre: eva } = await rejoindre(g, 'Eva')
    const derniers = async (m: Membre) =>
      (await appeler('GET', `/groupes/${g.groupe}`, { jeton: m.jeton })).json.moi.derniers
    // Le fil est vide, mais B n'a rien de « plus ancien » à lire.
    expect((await derniers(cible)).recu).toBe(0)
    const paire = await genererPaireMessagerie()
    const ecrit = await appeler('POST', `/groupes/${g.groupe}/messages`, {
      jeton: eva.jeton,
      corps: {
        fil: 'donne',
        cleSanta: paire.publique,
        contenu: await chiffrerChamp(g.kg, 'idee', 'bonjour'),
      },
    })
    expect(ecrit.statut).toBe(201)
    // Au-delà de 3 : le compteur « lu » gardé par B dans son navigateur ne masque rien.
    expect(ecrit.json.n).toBe(4)
    expect((await derniers(cible)).recu).toBe(4)
    const lus = await appeler('GET', `/groupes/${g.groupe}/messages?fil=recu&apres=3`, {
      jeton: cible.jeton,
    })
    expect(lus.json.messages.map((m: { n: number }) => m.n)).toEqual([4])
  })

  it('A écrit au nouveau avec une paire neuve : pas de cle-differente', async () => {
    const g = await groupeTire()
    const a = g.membres[0]!
    const cibleA = await cibleDe(g, a)
    const ecrire = async (jeton: string, publique: string) =>
      appeler('POST', `/groupes/${g.groupe}/messages`, {
        jeton,
        corps: {
          fil: 'donne',
          cleSanta: publique,
          contenu: await chiffrerChamp(g.kg, 'idee', 'x'),
        },
      })
    expect((await ecrire(a.jeton, (await genererPaireMessagerie()).publique)).statut).toBe(201)
    await ouvrirPlace(g, a)
    const { membre: eva } = await rejoindre(g, 'Eva')
    // Le fil vers l'ancienne cible est parti : A en ouvre un neuf vers Eva, avec une autre clé.
    expect(await cibleDe(g, a)).toBe(eva.id)
    const r = await ecrire(a.jeton, (await genererPaireMessagerie()).publique)
    expect([r.statut, r.json.n]).toEqual([201, 1])
    // Et Eva, Santa de l'ancienne cible, ouvre aussi un fil neuf.
    expect((await ecrire(eva.jeton, (await genererPaireMessagerie()).publique)).statut).toBe(201)
    expect(cibleA).toBeTruthy()
  })

  it('un nouveau tirage remet les compteurs à zéro', async () => {
    const g = await groupeTire()
    const a = g.membres[0]!
    const cibleA = await cibleDe(g, a)
    await runInDurableObject(env.GROUPES.getByName(g.groupe), (_i, e) => {
      e.storage.sql.exec('INSERT INTO fils (cible, cle_santa) VALUES (?, ?)', cibleA, 'k')
      e.storage.sql.exec(
        "INSERT INTO messages (cible, n, sens, contenu, cree_le) VALUES (?, 5, 'santa', 'x', 1)",
        cibleA,
      )
    })
    await ouvrirPlace(g, a)
    await rejoindre(g, 'Eva')
    await appeler('POST', `/groupes/${g.groupe}/tirage/refaire`, { jeton: g.organisateur })
    expect(await sql(g, 'SELECT cible FROM plancher_fils')).toEqual([])
  })
})
