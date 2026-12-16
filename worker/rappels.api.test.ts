import { env, exports } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chiffrerChamp, genererCleGroupe, genererPaireMessagerie } from '../src/crypto/groupe'
import { empreinteJeton } from '../src/crypto/groupe'
import { neufHeuresParis } from '../src/domain/rappels'
import { definirClientMail, type MailSortant } from './mail'

const JOUR = 86_400_000
const HEURE = 3_600_000
const BASE = 'https://exemple.test/secretsanta/api'
let compteurIp = 0

async function appeler(
  methode: string,
  chemin: string,
  o: { ip?: string; jeton?: string; corps?: unknown } = {},
) {
  compteurIp += 1
  const en: Record<string, string> = {
    'X-Turnstile': 'bon',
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
let compteurMail = 0
/** Une adresse neuve : le plafond global par adresse ne doit pas lier les tests entre eux. */
const adresse = (nom = 'inscrit') => `${nom}.${(compteurMail += 1)}.${Date.now()}@exemple.test`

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
  const rappels = () => envoyes.filter((m) => !/Confirm/.test(m.sujet))
  const confirmations = () => envoyes.filter((m) => /Confirm/.test(m.sujet))
  return { envoyes, echecs, rappels, confirmations }
}

/** Le lien de confirmation du dernier mail de confirmation envoyé à cette adresse. */
function lienConfirmation(envoyes: MailSortant[], a: string) {
  const m = [...envoyes].reverse().find((x) => x.a === a && /Confirm/.test(x.sujet))
  const f = /#c\.([A-Za-z0-9_-]{22})\.([0-9a-f]{24})\.([A-Za-z0-9_-]{43})/.exec(m?.texte ?? '')
  return f ? { groupe: f[1]!, participant: f[2]!, jeton: f[3]! } : null
}

async function confirmer(envoyes: MailSortant[], a: string) {
  const l = lienConfirmation(envoyes, a)
  expect(l, `pas de mail de confirmation pour ${a}`).not.toBeNull()
  return appeler('POST', `/groupes/${l!.groupe}/confirmations/${l!.participant}/${l!.jeton}`)
}

/** Une inscrite avec une adresse déjà confirmée. */
async function inscriteConfirmee(
  c: { kg: CryptoKey; groupe: string },
  nom: string,
  mail = adresse(nom.toLowerCase()),
  extra: Record<string, unknown> = {},
  envoyes: MailSortant[] = [],
) {
  const i = await rejoindre(c, nom, { mail, langue: 'fr', ...extra })
  expect(i.r.statut).toBe(201)
  if (envoyes.length >= 0) expect((await confirmer(envoyes, mail)).statut).toBe(204)
  return { ...i, mail }
}

beforeEach(() => definirClientMail(null))
afterEach(() => {
  definirClientMail(null)
  vi.useRealTimers()
})

const heureDe = (date: string, avant: number) => {
  const d = new Date(Date.parse(`${date}T00:00:00Z`) - avant * JOUR).toISOString().slice(0, 10)
  return neufHeuresParis(d)
}

const sqlGroupe = <T extends Record<string, string | number | null>>(
  groupe: string,
  requete: string,
) =>
  runInDurableObject(env.GROUPES.getByName(groupe), (_i, e) =>
    e.storage.sql.exec<T>(requete).toArray(),
  )

describe('adresse mail facultative, avec confirmation', () => {
  it('s’inscrit avec une adresse en attente : mail de confirmation, rien de lisible renvoyé', async () => {
    const { envoyes, confirmations } = fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    const { r, id, jeton } = await rejoindre(c, 'Alice', {
      mail,
      langue: 'fr',
      prenomMail: 'Alice',
    })
    expect(r.statut).toBe(201)
    const [ligne] = await sqlGroupe<{ mail: string; mail_confirme: number }>(
      c.groupe,
      'SELECT mail, mail_confirme FROM participants',
    )
    expect(ligne).toEqual({ mail, mail_confirme: 0 })
    expect(confirmations()).toHaveLength(1)
    expect(envoyes[0]?.a).toBe(mail)
    for (const j of [jeton, c.organisateur]) {
      expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: j })).texte).not.toContain(mail)
    }
    expect(r.texte).not.toContain(mail)
    const etat = await appeler('GET', `/groupes/${c.groupe}`, { jeton })
    expect(etat.json.moi).toMatchObject({ id, rappel: false, rappelEnAttente: true })
  })

  it('le mail de confirmation ne dit que le nécessaire : prénom de l’inscrit, un lien, ni cible ni lien personnel', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const mail = adresse('zoe')
    await rejoindre(c, 'Zoé', { mail, langue: 'fr', prenomMail: 'Zoé' })
    const m = envoyes[0]!
    expect(m.sujet).toBe('Confirme tes rappels Secret Santa')
    expect(m.texte).toContain('rappels du Secret Santa de Zoé')
    expect(m.texte).toContain('Ne réponds pas à ce mail.')
    expect([...m.texte.matchAll(/https?:\/\/\S+/g)]).toHaveLength(1)
    expect(m.texte).not.toMatch(/cible|#(p|g|o|1|2|r)\./i)
    expect(m.entetes?.['Reply-To']).toBeUndefined()
    expect(m.de).toMatch(/@santa\.morain\.fr>?$/)
    expect(lienConfirmation(envoyes, mail)).not.toBeNull()
  })

  it('le prénom du mail n’est jamais gardé par le serveur', async () => {
    fauxClient()
    const c = await creer()
    await rejoindre(c, 'Zoé', { mail: adresse(), prenomMail: 'ZoéClair' })
    const colonnes = await sqlGroupe<{ name: string }>(
      c.groupe,
      "SELECT name FROM pragma_table_info('participants')",
    )
    const tout = JSON.stringify(await sqlGroupe(c.groupe, 'SELECT * FROM participants'))
    expect(tout).not.toContain('ZoéClair')
    expect(colonnes.map((x) => x.name)).not.toContain('prenom_mail')
  })

  it('aucune adresse en clair en dehors de ce qu’il faut : jamais renvoyée, jamais dans l’état de l’organisateur', async () => {
    fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    await rejoindre(c, 'Alice', { mail })
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).json.moi.rappel,
    ).toBe(false)
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).texte,
    ).not.toContain(mail)
  })

  it('refuse une adresse mal formée, trop longue, ou qui tente d’injecter des en-têtes', async () => {
    fauxClient()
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
    expect((await rejoindre(c, 'Alice', { mail: adresse(), prenomMail: 12 })).r.statut).toBe(400)
  })

  it('s’ajoute, se remplace (nouvelle confirmation) et se retire avec son propre jeton', async () => {
    const { envoyes, confirmations } = fauxClient()
    const c = await creer()
    const a = await rejoindre(c, 'Alice')
    const m1 = adresse('a1')
    const m2 = adresse('a2')
    expect(
      (
        await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
          jeton: a.jeton,
          corps: { mail: m1, langue: 'en', prenomMail: 'Alice' },
        })
      ).statut,
    ).toBe(200)
    expect(confirmations()).toHaveLength(1)
    await confirmer(envoyes, m1)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).json.moi.rappel).toBe(
      true,
    )
    // Une autre adresse repart de zéro : en attente, l'ancienne confirmation ne vaut plus.
    await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton, corps: { mail: m2 } })
    const etat = (await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).json.moi
    expect(etat).toMatchObject({ rappel: false, rappelEnAttente: true })
    expect(
      (await appeler('DELETE', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton })).statut,
    ).toBe(204)
    const [l] = await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants')
    expect(l?.mail).toBeNull()
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).json.moi,
    ).toMatchObject({ rappel: false, rappelEnAttente: false })
  })

  it('refuse le jeton de l’organisateur, un faux jeton, celui d’un autre groupe, un champ en trop', async () => {
    fauxClient()
    const c = await creer()
    const autre = await creer()
    const a = await rejoindre(c, 'Alice')
    const corps = { mail: adresse() }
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
          corps: { ...corps, x: 1 },
        })
      ).statut,
    ).toBe(400)
  })

  it('part avec l’inscrit retiré, et avec le groupe effacé', async () => {
    fauxClient()
    const c = await creer()
    const a = await rejoindre(c, 'Alice', { mail: adresse() })
    expect(
      (
        await appeler('DELETE', `/groupes/${c.groupe}/participants/${a.id}`, {
          jeton: c.organisateur,
        })
      ).statut,
    ).toBe(204)
    expect(
      (
        await sqlGroupe<{ n: number }>(
          c.groupe,
          'SELECT COUNT(*) AS n FROM participants WHERE mail IS NOT NULL',
        )
      )[0]?.n,
    ).toBe(0)
    const d = await creer()
    await rejoindre(d, 'Bob', { mail: adresse() })
    expect(
      (await appeler('DELETE', `/groupes/${d.groupe}`, { jeton: d.organisateur })).statut,
    ).toBe(204)
    const tables = await sqlGroupe<{ name: string }>(
      d.groupe,
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    )
    expect(tables).toEqual([])
  })

  it('limite les changements d’adresse par groupe et par adresse IP', async () => {
    fauxClient()
    const c = await creer()
    const a = await rejoindre(c, 'Alice')
    const statuts: number[] = []
    for (let i = 0; i < 7; i++) {
      statuts.push(
        (
          await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
            ip: '203.0.113.90',
            jeton: a.jeton,
            corps: { mail: adresse() },
          })
        ).statut,
      )
    }
    expect(statuts.slice(0, 5)).toEqual(Array(5).fill(200))
    expect(statuts.slice(5)).toEqual([429, 429])
  })

  it('un mail de confirmation qui ne part pas annule la demande, sans rien garder', async () => {
    const { echecs } = fauxClient()
    const c = await creer()
    echecs.restants = 1
    const mail = adresse('alice')
    const { r } = await rejoindre(c, 'Alice', { mail })
    expect(r.statut).toBe(502)
    expect(r.json.erreur).toBe('envoi-impossible')
    // Aucune inscription à moitié faite : ni inscrit, ni adresse.
    expect(
      (await sqlGroupe<{ n: number }>(c.groupe, 'SELECT COUNT(*) AS n FROM participants'))[0]?.n,
    ).toBe(0)
  })
})

describe('confirmation de l’adresse', () => {
  it('active les rappels, avec le seul secret du mail', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    const a = await rejoindre(c, 'Alice', { mail })
    expect((await confirmer(envoyes, mail)).statut).toBe(204)
    const etat = (await appeler('GET', `/groupes/${c.groupe}`, { jeton: a.jeton })).json.moi
    expect(etat).toMatchObject({ rappel: true, rappelEnAttente: false })
  })

  it('refuse un faux secret, celui d’un autre inscrit, un groupe inconnu ; le secret ne donne accès à rien d’autre', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const ma = adresse('alice')
    const mb = adresse('bastien')
    const a = await rejoindre(c, 'Alice', { mail: ma })
    const b = await rejoindre(c, 'Bastien', { mail: mb })
    const la = lienConfirmation(envoyes, ma)!
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${a.id}/${'x'.repeat(43)}`))
        .statut,
    ).toBe(401)
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${b.id}/${la.jeton}`)).statut,
    ).toBe(401)
    expect(
      (await appeler('POST', `/groupes/AAAAAAAAAAAAAAAAAAAAAA/confirmations/${a.id}/${la.jeton}`))
        .statut,
    ).toBe(404)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: la.jeton })).statut).toBe(401)
  })

  it('refuse après 48 h, et efface l’adresse non confirmée', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    await rejoindre(c, 'Alice', { mail })
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 49 * HEURE })
    const r = await confirmer(envoyes, mail)
    expect(r.statut).toBe(410)
    expect(
      (await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants'))[0]
        ?.mail,
    ).toBeNull()
  })

  it('ne se rejoue pas : un second clic ne change rien et dit « déjà confirmée » (409), à qui détient le secret seulement', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    const a = await rejoindre(c, 'Alice', { mail })
    expect((await confirmer(envoyes, mail)).statut).toBe(204)
    const encore = await confirmer(envoyes, mail)
    expect(encore.statut).toBe(409)
    expect(encore.json).toEqual({ erreur: 'deja-confirme' })
    // Un faux secret, lui, ne apprend rien : 401 comme avant.
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${a.id}/${'x'.repeat(43)}`))
        .statut,
    ).toBe(401)
  })

  it('le lien reste inutile après une désinscription ou un changement d’adresse : 401 neutre', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    const a = await rejoindre(c, 'Alice', { mail })
    const ancien = lienConfirmation(envoyes, mail)!
    expect((await confirmer(envoyes, mail)).statut).toBe(204)
    await appeler('DELETE', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton })
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${a.id}/${ancien.jeton}`)).statut,
    ).toBe(401)
    const m2 = adresse('alice2')
    await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton, corps: { mail: m2 } })
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${a.id}/${ancien.jeton}`)).statut,
    ).toBe(401)
  })

  it('est limitée par adresse IP', async () => {
    fauxClient()
    const c = await creer()
    const statuts: number[] = []
    for (let i = 0; i < 12; i++) {
      statuts.push(
        (
          await appeler(
            'POST',
            `/groupes/${c.groupe}/confirmations/${'0'.repeat(24)}/${'x'.repeat(43)}`,
            { ip: '203.0.113.92' },
          )
        ).statut,
      )
    }
    expect(statuts.slice(0, 10)).toEqual(Array(10).fill(401))
    expect(statuts.slice(10)).toEqual([429, 429])
  })

  it('efface une adresse jamais confirmée au bout de 48 h, par l’alarme', async () => {
    fauxClient()
    const c = await creer()
    await rejoindre(c, 'Alice', { mail: adresse() })
    const stub = env.GROUPES.getByName(c.groupe)
    const t0 = Date.now()
    // La première alarme est celle de l'expiration, avant J-7.
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBeLessThanOrEqual(
      t0 + 48 * HEURE + 5000,
    )
    vi.useFakeTimers({ toFake: ['Date'], now: t0 + 49 * HEURE })
    await runDurableObjectAlarm(stub)
    expect(
      (await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants'))[0]
        ?.mail,
    ).toBeNull()
  })
})

describe('secret de confirmation : jamais en clair dans la base', () => {
  it('seule l’empreinte SHA-256 du secret est gardée, avant et après la confirmation', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const mail = adresse('alice')
    await rejoindre(c, 'Alice', { mail })
    const secret = lienConfirmation(envoyes, mail)!.jeton
    const lire = () =>
      sqlGroupe<{ jeton_confirmation: string | null; empreinte_confirmation: string | null }>(
        c.groupe,
        'SELECT jeton_confirmation, empreinte_confirmation FROM participants',
      )
    expect(await lire()).toEqual([
      { jeton_confirmation: null, empreinte_confirmation: await empreinteJeton(secret) },
    ])
    expect((await confirmer(envoyes, mail)).statut).toBe(204)
    expect(await lire()).toEqual([
      { jeton_confirmation: null, empreinte_confirmation: await empreinteJeton(secret) },
    ])
    expect(JSON.stringify(await sqlGroupe(c.groupe, 'SELECT * FROM participants'))).not.toContain(
      secret,
    )
  })

  it('migration : un secret resté en clair (ancienne version) est converti en empreinte, puis vidé', async () => {
    const { envoyes } = fauxClient()
    const c = await creer()
    const attente = adresse('attente')
    const confirmee = adresse('confirmee')
    await rejoindre(c, 'Alice', { mail: attente })
    await rejoindre(c, 'Bastien', { mail: confirmee })
    await confirmer(envoyes, confirmee)
    const clairA = 'a'.repeat(43)
    const clairB = 'b'.repeat(43)
    // L'état d'avant : secret en clair, pas d'empreinte (la confirmée l'a gardé, jamais vidé).
    await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) => {
      const ids = e.storage.sql
        .exec<{ id: string }>('SELECT id FROM participants ORDER BY cree_le, id')
        .toArray()
      e.storage.sql.exec(
        'UPDATE participants SET jeton_confirmation = ?, empreinte_confirmation = NULL WHERE id = ?',
        clairA,
        ids[0]!.id,
      )
      e.storage.sql.exec(
        'UPDATE participants SET jeton_confirmation = ?, empreinte_confirmation = NULL WHERE id = ?',
        clairB,
        ids[1]!.id,
      )
    })
    await runInDurableObject(env.GROUPES.getByName(c.groupe), (i) => i.migrerSecrets())
    const lignes = await sqlGroupe<{
      id: string
      jeton_confirmation: string | null
      empreinte_confirmation: string | null
    }>(
      c.groupe,
      'SELECT id, jeton_confirmation, empreinte_confirmation FROM participants ORDER BY cree_le, id',
    )
    expect(lignes.map((l) => l.jeton_confirmation)).toEqual([null, null])
    expect(lignes.map((l) => l.empreinte_confirmation).sort()).toEqual(
      [await empreinteJeton(clairA), await empreinteJeton(clairB)].sort(),
    )
    // Le lien d'avant marche toujours : la non confirmée se confirme, la confirmée répond 409.
    const [premier, second] = lignes
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${premier!.id}/${clairA}`)).statut,
    ).toBeOneOf([204, 409])
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/confirmations/${second!.id}/${clairB}`)).statut,
    ).toBeOneOf([204, 409])
    // Rejouer la migration ne change rien.
    await runInDurableObject(env.GROUPES.getByName(c.groupe), (i) => i.migrerSecrets())
    expect(await sqlGroupe(c.groupe, 'SELECT jeton_confirmation FROM participants')).toEqual([
      { jeton_confirmation: null },
      { jeton_confirmation: null },
    ])
  })
})

describe('une adresse par groupe', () => {
  it('refuse clairement la même adresse pour un autre inscrit, sans tenir compte de la casse', async () => {
    fauxClient()
    const c = await creer()
    const mail = adresse('partagee')
    expect((await rejoindre(c, 'Alice', { mail })).r.statut).toBe(201)
    const b = await rejoindre(c, 'Bastien', { mail: mail.toUpperCase() })
    expect(b.r.statut).toBe(409)
    expect(b.r.json.erreur).toBe('mail-deja-utilise')
    expect(
      (await sqlGroupe<{ n: number }>(c.groupe, 'SELECT COUNT(*) AS n FROM participants'))[0]?.n,
    ).toBe(1)
    const bs = await rejoindre(c, 'Bastien')
    const r = await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, {
      jeton: bs.jeton,
      corps: { mail },
    })
    expect(r.statut).toBe(409)
  })

  it('laisse le même inscrit remettre son adresse, et deux groupes avoir la même', async () => {
    fauxClient()
    const c = await creer()
    const d = await creer()
    const mail = adresse('alice')
    const a = await rejoindre(c, 'Alice', { mail })
    expect(
      (await appeler('PUT', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton, corps: { mail } }))
        .statut,
    ).toBe(200)
    expect((await rejoindre(d, 'Alice', { mail })).r.statut).toBe(201)
  })
})

describe('plafond global par adresse', () => {
  it('au plus 3 mails de confirmation par adresse et par 24 h, tous groupes confondus', async () => {
    const { confirmations } = fauxClient()
    const mail = adresse('cible')
    const statuts: number[] = []
    for (let i = 0; i < 5; i++) {
      const c = await creer()
      statuts.push((await rejoindre(c, 'Alice', { mail })).r.statut)
    }
    expect(statuts).toEqual([201, 201, 201, 429, 429])
    expect(confirmations()).toHaveLength(3)
    const refus = await rejoindre(await creer(), 'Alice', { mail })
    expect(refus.r.json).toEqual({ erreur: 'trop-de-confirmations' })
    // Une autre adresse n'est pas touchée, et la casse ne contourne pas le plafond.
    expect((await rejoindre(await creer(), 'Alice', { mail: adresse('autre') })).r.statut).toBe(201)
    expect((await rejoindre(await creer(), 'Alice', { mail: mail.toUpperCase() })).r.statut).toBe(
      429,
    )
  })

  it('se libère après 24 h', async () => {
    fauxClient()
    const mail = adresse('cible')
    for (let i = 0; i < 3; i++) await rejoindre(await creer(), 'Alice', { mail })
    expect((await rejoindre(await creer(), 'Alice', { mail })).r.statut).toBe(429)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * HEURE })
    expect((await rejoindre(await creer(), 'Alice', { mail })).r.statut).toBe(201)
  })

  it('ne garde que des empreintes, jamais l’adresse', async () => {
    fauxClient()
    const mail = adresse('secrete')
    await rejoindre(await creer(), 'Alice', { mail })
    const lignes = await runInDurableObject(env.ADRESSES.getByName('central'), (_i, e) =>
      e.storage.sql.exec<{ empreinte: string }>('SELECT * FROM confirmations').toArray(),
    )
    expect(lignes.length).toBeGreaterThan(0)
    const tout = JSON.stringify(lignes)
    expect(tout).not.toContain(mail)
    expect(tout).not.toContain('secrete')
    expect(lignes.every((l) => /^[0-9a-f]{64}$/.test(l.empreinte))).toBe(true)
  })

  it('un envoi refusé par le plafond ne consomme pas de confirmation de plus', async () => {
    const { confirmations } = fauxClient()
    const mail = adresse('cible')
    for (let i = 0; i < 4; i++) await rejoindre(await creer(), 'Alice', { mail })
    expect(confirmations()).toHaveLength(3)
  })
})

describe('désinscription en un clic', () => {
  async function inscritConfirme() {
    const f = fauxClient()
    const c = await creer()
    const a = await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const [l] = await sqlGroupe<{ jeton_rappel: string }>(
      c.groupe,
      'SELECT jeton_rappel FROM participants',
    )
    return { c, a, jetonRappel: l!.jeton_rappel, ...f }
  }

  it('retire l’adresse sans jeton de connexion, avec le seul secret du mail', async () => {
    const { c, a, jetonRappel } = await inscritConfirme()
    expect(jetonRappel).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(
      (await appeler('POST', `/groupes/${c.groupe}/rappels/${a.id}/${jetonRappel}`)).statut,
    ).toBe(204)
    expect(
      (
        await sqlGroupe(
          c.groupe,
          'SELECT mail, jeton_rappel, jeton_confirmation, empreinte_confirmation FROM participants',
        )
      )[0],
    ).toEqual({
      mail: null,
      jeton_rappel: null,
      jeton_confirmation: null,
      empreinte_confirmation: null,
    })
  })

  it('refuse un faux secret, un autre inscrit, un groupe inconnu ; le secret ne donne accès à rien d’autre', async () => {
    const { c, a, jetonRappel, envoyes } = await inscritConfirme()
    const b = await inscriteConfirmee(c, 'Bastien', undefined, {}, envoyes)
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
    const { c, a } = await inscritConfirme()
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

describe('quand des rappels sont possibles', () => {
  it('refuse une adresse quand l’événement n’a pas de date', async () => {
    fauxClient()
    const c = await creer(null)
    const r = await rejoindre(c, 'Alice', { mail: adresse() })
    expect(r.r.statut).toBe(409)
    expect(r.r.json.erreur).toBe('sans-rappel')
    expect(
      (await sqlGroupe<{ n: number }>(c.groupe, 'SELECT COUNT(*) AS n FROM participants'))[0]?.n,
    ).toBe(0)
  })

  it('refuse une adresse quand l’événement est trop proche pour un rappel', async () => {
    fauxClient()
    const c = await creer(dans(0))
    expect((await rejoindre(c, 'Alice', { mail: adresse() })).r.json.erreur).toBe('sans-rappel')
  })

  it('accepte quand seule la veille reste possible', async () => {
    fauxClient()
    const c = await creer(dans(3))
    expect((await rejoindre(c, 'Alice', { mail: adresse() })).r.statut).toBe(201)
  })

  it('dit la date dans l’ouverture des inscriptions, sans jeton', async () => {
    const c = await creer(dans(20))
    expect((await appeler('GET', `/groupes/${c.groupe}/ouverture`)).json).toEqual({
      tire: false,
      complet: false,
      dateEvenement: c.date,
      placeTardive: false,
    })
    const sans = await creer(null)
    expect(
      (await appeler('GET', `/groupes/${sans.groupe}/ouverture`)).json.dateEvenement,
    ).toBeNull()
  })
})

describe('alarme : rappels J-7 et J-1, puis effacement', () => {
  it('programme d’abord J-7 (9 h à Paris) quand l’événement est lointain', async () => {
    const c = await creer(dans(20))
    expect(
      await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) => e.storage.getAlarm()),
    ).toBe(heureDe(c.date!, 7))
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
    expect(
      await runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) => e.storage.getAlarm()),
    ).toBeGreaterThanOrEqual(avant + 90 * JOUR)
  })

  it('envoie J-7 aux seules adresses confirmées, sans prénom, cible ni lien secret', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    const a = await inscriteConfirmee(c, 'Alice', adresse('alice'), { langue: 'fr' }, f.envoyes)
    await rejoindre(c, 'Bastien')
    const m = adresse('chloe')
    await inscriteConfirmee(c, 'Chloé', m, { langue: 'en' }, f.envoyes)
    await rejoindre(c, 'David', { mail: adresse('david') }) // jamais confirmée
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    expect(await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))).toBe(true)
    const rappels = f.rappels()
    expect(rappels.map((x) => x.a).sort()).toEqual([a.mail, m].sort())
    const fr = rappels.find((x) => x.a === a.mail)!
    expect(fr.sujet).toBe('Ton Secret Santa a lieu dans 7 jours')
    expect(rappels.find((x) => x.a === m)?.sujet).toBe('Your Secret Santa is in 7 days')
    expect(fr.de).toMatch(/@santa\.morain\.fr>?$/)
    for (const x of rappels) {
      expect(x.texte).not.toMatch(/Alice|Bastien|Chloé|David/)
      expect(x.texte).not.toMatch(/#(p|g|o|1|2)\./)
      expect(x.entetes?.['Reply-To']).toBeUndefined()
    }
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

  it('ne renvoie pas deux fois le même rappel, programme J-1, efface l’adresse après J-1, puis le groupe', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(1)
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(
      heureDe(c.date!, 1),
    )
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(1)
    // Entre J-7 et J-1, l'adresse est encore gardée.
    expect(
      (await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants'))[0]
        ?.mail,
    ).not.toBeNull()

    vi.setSystemTime(heureDe(c.date!, 1) + 60_000)
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(2)
    expect(f.rappels()[1]?.sujet).toBe('Ton Secret Santa a lieu demain')
    // Minimisation : plus aucun rappel à envoyer, l'adresse est effacée tout de suite, pas à J+30.
    expect(
      await sqlGroupe(
        c.groupe,
        'SELECT mail, mail_cle, langue, jeton_rappel, jeton_confirmation, empreinte_confirmation FROM participants',
      ),
    ).toEqual([
      {
        mail: null,
        mail_cle: null,
        langue: null,
        jeton_rappel: null,
        jeton_confirmation: null,
        empreinte_confirmation: null,
      },
    ])
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(
      Date.parse(`${c.date}T00:00:00Z`) + 31 * JOUR,
    )
  })

  it('efface aussi les adresses quand le dernier rappel est abandonné après l’événement', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${c.date}T00:00:00Z`) + 2 * JOUR })
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(0)
    expect(
      (await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants'))[0]
        ?.mail,
    ).toBeNull()
  })

  it('n’envoie rien à quelqu’un qui s’est désinscrit ou a été retiré', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    const a = await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const b = await inscriteConfirmee(c, 'Bastien', undefined, {}, f.envoyes)
    const ch = await inscriteConfirmee(c, 'Chloé', undefined, {}, f.envoyes)
    await appeler('DELETE', `/groupes/${c.groupe}/moi/mail`, { jeton: a.jeton })
    await appeler('DELETE', `/groupes/${c.groupe}/participants/${b.id}`, { jeton: c.organisateur })
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))
    expect(f.rappels().map((m) => m.a)).toEqual([ch.mail])
  })

  it('réessaie une heure plus tard si Resend refuse, sans doubler ceux déjà servis', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    const a = await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const ch = await inscriteConfirmee(c, 'Chloé', undefined, {}, f.envoyes)
    const stub = env.GROUPES.getByName(c.groupe)
    const t0 = heureDe(c.date!, 7) + 60_000
    vi.useFakeTimers({ toFake: ['Date'], now: t0 })
    f.echecs.restants = 1
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(1)
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(t0 + HEURE)
    vi.setSystemTime(t0 + HEURE)
    await runDurableObjectAlarm(stub)
    expect(
      f
        .rappels()
        .map((m) => m.a)
        .sort(),
    ).toEqual([a.mail, ch.mail].sort())
  })

  it('renonce après trois échecs et passe au rappel suivant', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    f.echecs.restants = 99
    for (let i = 0; i < 3; i++) {
      await runDurableObjectAlarm(stub)
      vi.setSystemTime(Date.now() + HEURE)
    }
    expect(f.rappels()).toHaveLength(0)
    expect(await runInDurableObject(stub, (_i, e) => e.storage.getAlarm())).toBe(
      heureDe(c.date!, 1),
    )
  })

  it('efface le groupe après J+30', async () => {
    fauxClient()
    const c = await creer(dans(20))
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${c.date}T00:00:00Z`) + 32 * JOUR })
    await runDurableObjectAlarm(stub)
    expect((await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).statut).toBe(
      404,
    )
  })

  it('sans clé Resend ni faux client, aucun envoi : l’alarme se déroule sans erreur', async () => {
    const c = await creer(dans(20))
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    expect(await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))).toBe(true)
  })
})

describe('tirage pas encore fait au moment du rappel', () => {
  async function groupeAvecAdresse(tirer: boolean) {
    const f = fauxClient()
    const c = await creer(dans(20))
    await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    await inscriteConfirmee(c, 'Bastien', undefined, {}, f.envoyes)
    if (tirer)
      expect(
        (await appeler('POST', `/groupes/${c.groupe}/tirage`, { jeton: c.organisateur })).statut,
      ).toBe(200)
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    await runDurableObjectAlarm(env.GROUPES.getByName(c.groupe))
    return f.rappels()
  }

  it('le dit au lieu d’envoyer vers une cible qui n’existe pas', async () => {
    const rappels = await groupeAvecAdresse(false)
    expect(rappels).toHaveLength(2)
    for (const m of rappels) {
      expect(m.texte).toContain('le tirage n’est pas encore fait')
      expect(m.texte).toContain('ton organisateur va le lancer')
    }
  })

  it('texte normal quand le tirage est fait', async () => {
    const rappels = await groupeAvecAdresse(true)
    for (const m of rappels) {
      expect(m.texte).not.toContain('pas encore fait')
      expect(m.texte).toContain('retrouver ta cible')
    }
  })
})

describe('date de l’événement modifiée par l’organisateur', () => {
  async function modifier(
    c: { groupe: string; organisateur: string; kg: CryptoKey },
    date: string | null,
  ) {
    return appeler('PUT', `/groupes/${c.groupe}/evenement`, {
      jeton: c.organisateur,
      corps: {
        evenement: await chiffrerChamp(c.kg, 'evenement', '{"x":1}'),
        ...(date ? { dateEvenement: date } : {}),
      },
    })
  }
  const alarme = (c: { groupe: string }) =>
    runInDurableObject(env.GROUPES.getByName(c.groupe), (_i, e) => e.storage.getAlarm())

  it('repoussée : les rappels et l’alarme suivent la nouvelle date', async () => {
    fauxClient()
    const c = await creer(dans(20))
    const nouvelle = dans(40)
    expect((await modifier(c, nouvelle)).statut).toBe(200)
    expect(await alarme(c)).toBe(heureDe(nouvelle, 7))
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).json.dateEvenement,
    ).toBe(nouvelle)
    const rappels = await sqlGroupe<{ type: string; echeance: number }>(
      c.groupe,
      'SELECT type, echeance FROM rappels ORDER BY echeance',
    )
    expect(rappels).toEqual([
      { type: 'j7', echeance: heureDe(nouvelle, 7) },
      { type: 'j1', echeance: heureDe(nouvelle, 1) },
    ])
  })

  it('avancée tout près : seule la veille reste, adresses gardées', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    const a = await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const nouvelle = dans(3)
    expect((await modifier(c, nouvelle)).statut).toBe(200)
    expect(await alarme(c)).toBe(heureDe(nouvelle, 1))
    expect(
      (await sqlGroupe<{ type: string }>(c.groupe, 'SELECT type FROM rappels')).map((r) => r.type),
    ).toEqual(['j1'])
    expect(
      (await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants'))[0]
        ?.mail,
    ).toBe(a.mail)
  })

  it('un rappel déjà envoyé pour l’ancienne date est renvoyé pour la nouvelle', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const stub = env.GROUPES.getByName(c.groupe)
    vi.useFakeTimers({ toFake: ['Date'], now: heureDe(c.date!, 7) + 60_000 })
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(1)
    const nouvelle = new Date(Date.now() + 30 * JOUR).toISOString().slice(0, 10)
    expect((await modifier(c, nouvelle)).statut).toBe(200)
    vi.setSystemTime(heureDe(nouvelle, 7) + 60_000)
    await runDurableObjectAlarm(stub)
    expect(f.rappels()).toHaveLength(2)
    expect(f.rappels()[1]?.texte).toContain(
      new Date(`${nouvelle}T00:00:00Z`).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    )
  })

  it('supprimée : plus de rappel, adresses effacées, effacement à 90 jours', async () => {
    const f = fauxClient()
    const c = await creer(dans(20))
    await inscriteConfirmee(c, 'Alice', undefined, {}, f.envoyes)
    const avant = Date.now()
    expect((await modifier(c, null)).statut).toBe(200)
    expect(await sqlGroupe(c.groupe, 'SELECT type FROM rappels')).toEqual([])
    expect(
      (await sqlGroupe<{ mail: string | null }>(c.groupe, 'SELECT mail FROM participants'))[0]
        ?.mail,
    ).toBeNull()
    expect(await alarme(c)).toBeGreaterThanOrEqual(avant + 90 * JOUR - 60_000)
    expect(
      (await appeler('GET', `/groupes/${c.groupe}`, { jeton: c.organisateur })).json.dateEvenement,
    ).toBeNull()
  })

  it('ajoutée à un groupe qui n’en avait pas : les rappels deviennent possibles', async () => {
    fauxClient()
    const c = await creer(null)
    const nouvelle = dans(20)
    expect((await modifier(c, nouvelle)).statut).toBe(200)
    expect(await alarme(c)).toBe(heureDe(nouvelle, 7))
    expect((await rejoindre(c, 'Alice', { mail: adresse() })).r.statut).toBe(201)
  })

  it('déplace aussi l’effacement automatique', async () => {
    fauxClient()
    const c = await creer(dans(0))
    const nouvelle = dans(0)
    expect((await modifier(c, nouvelle)).statut).toBe(200)
    expect(await alarme(c)).toBe(Date.parse(`${nouvelle}T00:00:00Z`) + 31 * JOUR)
  })

  it('refuse une date absurde, un autre porteur de jeton, un champ en trop, un événement terminé', async () => {
    fauxClient()
    const c = await creer(dans(20))
    expect((await modifier(c, '2001-01-01')).statut).toBe(400)
    expect((await modifier(c, '2999-01-01')).statut).toBe(400)
    const a = await rejoindre(c, 'Alice')
    const evenement = await chiffrerChamp(c.kg, 'evenement', '{}')
    expect(
      (
        await appeler('PUT', `/groupes/${c.groupe}/evenement`, {
          jeton: a.jeton,
          corps: { evenement },
        })
      ).statut,
    ).toBe(401)
    expect(
      (await appeler('PUT', `/groupes/${c.groupe}/evenement`, { corps: { evenement } })).statut,
    ).toBe(401)
    expect(
      (
        await appeler('PUT', `/groupes/${c.groupe}/evenement`, {
          jeton: c.organisateur,
          corps: { evenement, x: 1 },
        })
      ).statut,
    ).toBe(400)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * JOUR })
    expect((await modifier(c, dans(5))).statut).toBe(410)
  })
})
