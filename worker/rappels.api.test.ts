import { env, exports } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chiffrerChamp, genererCleGroupe, genererPaireMessagerie } from '../src/crypto/groupe'
import { definirClientMail, type MailSortant } from './mail'

const JOUR = 86_400_000
const BASE = 'https://exemple.test/secretsanta/api'
let compteurIp = 0

async function appeler(
  methode: string,
  chemin: string,
  o: { ip?: string; jeton?: string; corps?: unknown } = {},
) {
  compteurIp += 1
  const en: Record<string, string> = {
    'CF-Connecting-IP': o.ip ?? `10.2.${(compteurIp >> 8) & 255}.${compteurIp & 255}`,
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

async function creer(date: string | null = dans(20)) {
  const kg = await genererCleGroupe()
  const r = await appeler('POST', '/groupes', {
    corps: {
      evenement: await chiffrerChamp(kg, 'evenement', '{}'),
      ...(date ? { dateEvenement: date } : {}),
      reglages: { messagerie: true, maxParticipants: 20 },
    },
  })
  expect(r.statut).toBe(201)
  return { kg, groupe: r.json.id as string, organisateur: r.json.jetonOrganisateur as string, date }
}

async function rejoindre(
  c: { kg: CryptoKey; groupe: string },
  nom: string,
  extra: Record<string, unknown> = {},
) {
  const paire = await genererPaireMessagerie()
  const r = await appeler('POST', `/groupes/${c.groupe}/participants`, {
    corps: {
      prenom: await chiffrerChamp(c.kg, 'prenom', nom),
      clePublique: paire.publique,
      ...extra,
    },
  })
  return { r, id: r.json?.participant as string, jeton: r.json?.jeton as string }
}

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
  return { envoyes, echecs }
}

beforeEach(() => definirClientMail(null))
afterEach(() => {
  definirClientMail(null)
  vi.useRealTimers()
})

const heureDe = (date: string, avant: number, heures = 8) =>
  Date.parse(`${date}T00:00:00Z`) - avant * JOUR + heures * 3_600_000

describe('adresse mail facultative', () => {
  it('s’inscrit avec une adresse, gardée en clair pour l’envoi seulement, jamais renvoyée', async () => {
    const c = await creer()
    const { r, id, jeton } = await rejoindre(c, 'Alice', {
      mail: 'alice@exemple.test',
      langue: 'fr',
    })
    expect(r.statut).toBe(201)
    const ligne = await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) =>
      e.storage.sql
        .exec<{ mail: string; langue: string }>(
          'SELECT mail, langue FROM participants WHERE id = ?',
          id,
        )
        .one(),
    )
    expect(ligne).toEqual({ mail: 'alice@exemple.test', langue: 'fr' })
    for (const jetonLecture of [jeton, c.organisateur]) {
      const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton: jetonLecture })
      expect(etat.texte).not.toContain('alice@exemple.test')
    }
    expect(r.texte).not.toContain('alice@exemple.test')
  })

  it('dit à son seul porteur qu’il a des rappels, sans montrer l’adresse', async () => {
    const c = await creer()
    const a = await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    const b = await rejoindre(c, 'Bastien')
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).json.moi.rappel).toBe(
      true,
    )
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: b.jeton })).json.moi.rappel).toBe(
      false,
    )
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).json.moi.rappel,
    ).toBe(false)
  })

  it('refuse une adresse mal formée, trop longue, ou qui tente d’injecter des en-têtes', async () => {
    const c = await creer()
    for (const mail of [
      'pas-une-adresse',
      'a b@c.fr',
      'a@b',
      'a@b.c\r\nBcc: x@y.fr',
      'a@b.fr\n',
      `${'x'.repeat(250)}@b.fr`,
      '',
      12,
      '<a@b.fr>',
    ]) {
      const { r } = await rejoindre(c, 'Alice', { mail })
      expect(r.statut, JSON.stringify(mail)).toBe(400)
    }
    expect((await rejoindre(c, 'Alice', { mail: 'a@b.fr', langue: 'de' })).r.statut).toBe(400)
  })

  it('s’ajoute, se remplace et se retire avec son propre jeton', async () => {
    const c = await creer()
    const a = await rejoindre(c, 'Alice')
    const sql = (q: string) =>
      runInDurableObject(
        env.GROUPES.getByName(c.groupe),
        (_i, e) => e.storage.sql.exec<{ mail: string | null }>(q).one().mail,
      )
    expect(
      await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
        jeton: a.jeton,
        corps: { mail: 'a1@exemple.test', langue: 'en' },
      }),
    ).toMatchObject({ statut: 200 })
    expect(await sql('SELECT mail FROM participants')).toBe('a1@exemple.test')
    await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
      jeton: a.jeton,
      corps: { mail: 'a2@exemple.test' },
    })
    expect(await sql('SELECT mail FROM participants')).toBe('a2@exemple.test')
    expect(
      (await appeler('DELETE', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton })).statut,
    ).toBe(204)
    expect(await sql('SELECT mail FROM participants')).toBeNull()
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).json.moi.rappel).toBe(
      false,
    )
  })

  it('refuse le jeton de l’organisateur, un faux jeton, ou celui d’un autre groupe', async () => {
    const c = await creer()
    const autre = await creer()
    const a = await rejoindre(c, 'Alice')
    const corps = { mail: 'a@exemple.test' }
    expect(
      (await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { jeton: c.organisateur, corps }))
        .statut,
    ).toBe(401)
    expect(
      (await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { jeton: 'x'.repeat(43), corps }))
        .statut,
    ).toBe(401)
    expect(
      (await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { jeton: autre.organisateur, corps }))
        .statut,
    ).toBe(401)
    expect((await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { corps })).statut).toBe(401)
    expect(
      (
        await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
          jeton: a.jeton,
          corps: { mail: 'a@exemple.test', x: 1 },
        })
      ).statut,
    ).toBe(400)
  })

  it('part avec l’inscrit retiré, et avec le groupe effacé', async () => {
    const c = await creer()
    const a = await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    expect(
      (
        await appeler('DELETE', `/groupes/${c.groupe}/participants/${a.id}`, {
          jeton: c.organisateur,
        })
      ).statut,
    ).toBe(204)
    const restants = await runInDurableObject(
      env.GROUPES.getByName(c.groupe),
      (_i, e) =>
        e.storage.sql
          .exec<{ n: number }>('SELECT COUNT(*) AS n FROM participants WHERE mail IS NOT NULL')
          .one().n,
    )
    expect(restants).toBe(0)

    const d = await creer()
    await rejoindre(d, 'Bob', { mail: 'bob@exemple.test' })
    expect(
      (await appeler('DELETE', `/groupes/${d.groupe}`, { jeton: d.organisateur })).statut,
    ).toBe(204)
    const tables = await runInDurableObject(env.GROUPES.getByName(d.groupe), (_i, e) =>
      e.storage.sql
        .exec<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(tables).toEqual([])
  })

  it('limite les changements d’adresse par groupe et par adresse IP', async () => {
    const c = await creer()
    const a = await rejoindre(c, 'Alice')
    const statuts: number[] = []
    for (let i = 0; i < 7; i++) {
      statuts.push(
        (
          await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
            ip: '203.0.113.90',
            jeton: a.jeton,
            corps: { mail: `a${i}@exemple.test` },
          })
        ).statut,
      )
    }
    expect(statuts.slice(0, 5)).toEqual(Array(5).fill(200))
    expect(statuts.slice(5)).toEqual([429, 429])
  })
})

describe('désinscription en un clic', () => {
  async function inscritAvecMail() {
    const c = await creer()
    const a = await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    const jetonRappel = await runInDurableObject(
      env.GROUPES.getByName(c.groupe),
      (_i, e) =>
        e.storage.sql.exec<{ jeton_rappel: string }>('SELECT jeton_rappel FROM participants').one()
          .jeton_rappel,
    )
    return { c, a, jetonRappel }
  }

  it('retire l’adresse sans jeton de connexion, avec le seul secret du mail', async () => {
    const { c, a, jetonRappel } = await inscritAvecMail()
    expect(jetonRappel).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const r = await appeler('POST', `/groupes/${c.groupe}/rappels/${a.id}/${jetonRappel}`)
    expect(r.statut).toBe(204)
    const mail = await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) =>
      e.storage.sql
        .exec<{ mail: string | null; jeton_rappel: string | null }>(
          'SELECT mail, jeton_rappel FROM participants',
        )
        .one(),
    )
    expect(mail).toEqual({ mail: null, jeton_rappel: null })
  })

  it('refuse un faux secret, un autre inscrit, un groupe inconnu ; le secret ne donne accès à rien d’autre', async () => {
    const { c, a, jetonRappel } = await inscritAvecMail()
    const b = await rejoindre(c, 'Bastien', { mail: 'bastien@exemple.test' })
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/rappels/${a.id}/${'x'.repeat(43)}`)).statut,
    ).toBe(401)
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/rappels/${b.id}/${jetonRappel}`)).statut,
    ).toBe(401)
    expect(
      (await appeler('POST', `/groupes/AAAAAAAAAAAAAAAAAAAAAA/rappels/${a.id}/${jetonRappel}`))
        .statut,
    ).toBe(404)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: jetonRappel })).statut).toBe(401)
  })

  it('est limitée par adresse IP', async () => {
    const { c, a } = await inscritAvecMail()
    const statuts: number[] = []
    for (let i = 0; i < 12; i++)
      statuts.push(
        (
          await appeler('POST', `/groupes/${c.groupe}/rappels/${a.id}/${'x'.repeat(43)}`, {
            ip: '203.0.113.91',
          })
        ).statut,
      )
    expect(statuts.slice(0, 10)).toEqual(Array(10).fill(401))
    expect(statuts.slice(10)).toEqual([429, 429])
  })
})

describe('alarme : rappels J-7 et J-1, puis effacement', () => {
  it('programme d’abord J-7 quand l’événement est lointain', async () => {
    const c = await creer(dans(20))
    const alarme = await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) =>
      e.storage.getAlarm(),
    )
    expect(alarme).toBe(heureDe(c.date!, 7))
  })

  it('programme J-1 quand J-7 est passé, et l’effacement quand les deux le sont', async () => {
    const proche = await creer(dans(3))
    expect(
      await runInDurableObject(env.GROUPES.getByName(proche.groupe), (_i, e) =>
        e.storage.getAlarm(),
      ),
    ).toBe(heureDe(proche.date!, 1))
    const ce = await creer(dans(0))
    expect(
      await runInDurableObject(env.GROUPES.getByName(ce.groupe), (_i, e) => e.storage.getAlarm()),
    ).toBe(Date.parse(`${ce.date}T00:00:00Z`) + 31 * JOUR)
  })

  it('sans date : aucun rappel, effacement à 90 jours', async () => {
    const avant = Date.now()
    const c = await creer(null)
    const alarme = await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) =>
      e.storage.getAlarm(),
    )
    expect(alarme).toBeGreaterThanOrEqual(avant + 90 * JOUR)
  })

  it('envoie J-7 à ceux qui ont une adresse seulement, sans prénom, cible ni lien secret', async () => {
    const { envoyes } = fauxClient()
    const c = await creer(dans(20))
    const a = await rejoindre(c, 'Alice', { mail: 'alice@exemple.test', langue: 'fr' })
    await rejoindre(c, 'Bastien')
    await rejoindre(c, 'Chloé', { mail: 'chloe@exemple.test', langue: 'en' })
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7, 8) + 60_000 })
    expect(await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))).toBe(true)
    expect(envoyes.map((m) => m.a).sort()).toEqual(['alice@exemple.test', 'chloe@exemple.test'])
    const fr = envoyes.find((m) => m.a === 'alice@exemple.test')!
    expect(fr.sujet).toBe('Ton Secret Santa a lieu dans 7 jours')
    expect(envoyes.find((m) => m.a === 'chloe@exemple.test')?.sujet).toBe(
      'Your Secret Santa is in 7 days',
    )
    expect(fr.de).toMatch(/@santa\.morain\.fr>?$/)
    for (const m of envoyes) {
      expect(m.texte).not.toMatch(/Alice|Bastien|Chloé/)
      expect(m.texte).not.toMatch(/#(p|g|o|1|2)\./)
    }
    // Désinscription : page à fragment (un aperçu de lien ne désinscrit personne) et en-tête « un clic ».
    expect(fr.texte).toMatch(
      new RegExp(
        `https://alexis\\.morain\\.fr/secretsanta/#r\\.${c.groupe}\\.${a.id}\\.[A-Za-z0-9_-]{43}`,
      ),
    )
    expect(fr.entetes?.['List-Unsubscribe']).toMatch(
      new RegExp(
        `^<https://alexis\\.morain\\.fr/secretsanta/api/groupes/${c.groupe}/rappels/${a.id}/[A-Za-z0-9_-]{43}>$`,
      ),
    )
    expect(fr.entetes?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
  })

  it('ne renvoie pas deux fois le même rappel, puis programme J-1 et enfin l’effacement', async () => {
    const { envoyes } = fauxClient()
    const c = await creer(dans(20))
    await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    await runDurableObjectAlarm(stub)
    expect(envoyes).toHaveLength(1)
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(
      heureDe(c.date!, 1),
    )

    // Une alarme qui sonnerait de nouveau avant J-1 n'envoie rien.
    await runDurableObjectAlarm(stub)
    expect(envoyes).toHaveLength(1)

    vi.setSystemTime(heureDe(c.date!, 1) + 60_000)
    await runDurableObjectAlarm(stub)
    expect(envoyes).toHaveLength(2)
    expect(envoyes[1]?.sujet).toBe('Ton Secret Santa a lieu demain')
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(
      Date.parse(`${c.date}T00:00:00Z`) + 31 * JOUR,
    )
  })

  it('n’envoie rien à quelqu’un qui s’est désinscrit ou a été retiré', async () => {
    const { envoyes } = fauxClient()
    const c = await creer(dans(20))
    const a = await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    const b = await rejoindre(c, 'Bastien', { mail: 'bastien@exemple.test' })
    await rejoindre(c, 'Chloé', { mail: 'chloe@exemple.test' })
    await appeler('DELETE', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton })
    await appeler('DELETE', `/groupes/${c.groupe}/participants/${b.id}`, { jeton: c.organisateur })
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))
    expect(envoyes.map((m) => m.a)).toEqual(['chloe@exemple.test'])
  })

  it('réessaie une heure plus tard si Resend refuse, sans doubler ceux déjà servis', async () => {
    const { envoyes, echecs } = fauxClient()
    const c = await creer(dans(20))
    await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    await rejoindre(c, 'Chloé', { mail: 'chloe@exemple.test' })
    const stub = env.GROUPES.getByName(c.groupe)
    const t0 = heureDe(c.date!, 7) + 60_000
    vi.useFakeTimers({ toFake: ['Date'], now: t0 })
    echecs.restants = 1 // le premier envoi échoue, le second réussit
    await runDurableObjectAlarm(stub)
    expect(envoyes).toHaveLength(1)
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(t0 + 3_600_000)
    vi.setSystemTime(t0 + 3_600_000)
    await runDurableObjectAlarm(stub)
    expect(envoyes.map((m) => m.a).sort()).toEqual(['alice@exemple.test', 'chloe@exemple.test'])
  })

  it('renonce après trois échecs et passe au rappel suivant', async () => {
    const { envoyes, echecs } = fauxClient()
    const c = await creer(dans(20))
    await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    echecs.restants = 99
    for (let i = 0; i < 3; i++) {
      await runDurableObjectAlarm(stub)
      vi.setSystemTime(Date.now() + 3_600_000)
    }
    expect(envoyes).toHaveLength(0)
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(
      heureDe(c.date!, 1),
    )
  })

  it('n’envoie plus rien si l’alarme sonne après l’événement, et efface après J+30', async () => {
    const { envoyes } = fauxClient()
    const c = await creer(dans(20))
    await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${c.date}T00:00:00Z`) + 2 * JOUR })
    await runDurableObjectAlarm(stub)
    expect(envoyes).toHaveLength(0)
    vi.setSystemTime(Date.parse(`${c.date}T00:00:00Z`) + 32 * JOUR)
    await runDurableObjectAlarm(stub)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).statut).toBe(
      404,
    )
  })

  it('sans clé Resend ni faux client, aucun envoi : l’alarme se déroule sans erreur', async () => {
    const c = await creer(dans(20))
    await rejoindre(c, 'Alice', { mail: 'alice@exemple.test' })
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    expect(await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))).toBe(true)
  })
})
