import { env, exports } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dechiffrerMissionCourte } from '../../src/crypto/lienChiffre'
import { lireFragmentCourt } from '../../src/features/commun/liensCourts'

/**
 * Le MCP public de bout en bout, dans le vrai runtime : protocole (initialize, tools/list,
 * tools/call), outils, et la promesse de confidentialité (aucun prénom en base ni dans un journal).
 */

const URL_MCP = 'https://alexis.morain.fr/secretsanta/mcp'
let compteurIp = 0
const ipNeuve = () => `10.9.${(++compteurIp >> 8) & 255}.${compteurIp & 255}`

afterEach(() => vi.restoreAllMocks())

async function rpc(methode: string, params: unknown, id = 1, ip = ipNeuve()) {
  const r = await exports.default.fetch(URL_MCP, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'CF-Connecting-IP': ip,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method: methode, params }),
  })
  const texte = await r.text()
  // Réponse JSON ou flux SSE (« data: {…} ») : on lit le message JSON-RPC dans les deux cas.
  const brut = texte.startsWith('{')
    ? texte
    : (texte
        .split('\n')
        .find((l) => l.startsWith('data: '))
        ?.slice(6) ?? 'null')
  return { statut: r.status, texte, json: JSON.parse(brut) as any } // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function appeler(outil: string, args: unknown, ip?: string) {
  const r = await rpc('tools/call', { name: outil, arguments: args }, 1, ip)
  return {
    ...r,
    resultat: r.json?.result as {
      isError?: boolean
      content: { text: string }[]
      structuredContent: any // eslint-disable-line @typescript-eslint/no-explicit-any
    },
  }
}

const BASE = 'https://exemple.test/secretsanta/api'
const PRENOMS = ['Zélie', 'Bartholomée', 'Ysolde', 'Corentin']

/** Lit une mission comme le fait le site : lien court → texte chiffré au serveur → déchiffré avec la clé du lien. */
async function ouvrir(lien: string) {
  const fragment = new URL(lien).hash.slice(1)
  const court = lireFragmentCourt(fragment)
  expect(court).not.toBeNull()
  const r = await exports.default.fetch(
    `${BASE}/tirages/${court!.id}/${court!.rang.toString(36)}`,
    {
      headers: { 'CF-Connecting-IP': ipNeuve() },
    },
  )
  expect(r.status).toBe(200)
  const { mission } = (await r.json()) as { mission: string }
  return dechiffrerMissionCourte(court!.cle, mission)
}

describe('protocole', () => {
  it('initialize puis tools/list : quatre outils bien annotés', async () => {
    const init = await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    })
    expect(init.statut).toBe(200)
    expect(init.json.result.serverInfo.name).toBe('secret-santa')

    const liste = await rpc('tools/list', {})
    const outils = liste.json.result.tools as {
      name: string
      annotations: Record<string, boolean>
    }[]
    expect(outils.map((o) => o.name).sort()).toEqual([
      'check_draw',
      'create_draw',
      'create_group',
      'delete_draw',
    ])
    const par = Object.fromEntries(outils.map((o) => [o.name, o.annotations]))
    expect(par.check_draw).toMatchObject({ readOnlyHint: true, destructiveHint: false })
    expect(par.create_draw).toMatchObject({ readOnlyHint: false, destructiveHint: false })
    expect(par.delete_draw).toMatchObject({ destructiveHint: true, idempotentHint: true })
  })

  it('GET et DELETE : 405, pas de flux ni de session', async () => {
    for (const method of ['GET', 'DELETE']) {
      const r = await exports.default.fetch(URL_MCP, {
        method,
        headers: { Accept: 'text/event-stream' },
      })
      expect(r.status).toBe(405)
      expect(r.headers.get('Allow')).toBe('POST')
      await r.text()
    }
  })

  it("l'API du site répond toujours, et le MCP n'écrit pas sur ses routes", async () => {
    const r = await exports.default.fetch(`${BASE}/tirages/AAAAAAAA/0`, {
      headers: { 'CF-Connecting-IP': ipNeuve() },
    })
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({ erreur: 'introuvable' })
  })

  it("une page web venue d'ailleurs est refusée ; le site et le poste local passent", async () => {
    const appel = (origine: string) =>
      exports.default.fetch(URL_MCP, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: origine,
          'CF-Connecting-IP': ipNeuve(),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      })
    expect((await appel('https://mauvais.example')).status).toBe(403)
    expect((await appel('pas une adresse')).status).toBe(403)
    expect((await appel('https://alexis.morain.fr')).status).toBe(200)
    expect((await appel('http://localhost:5173')).status).toBe(200)
  })

  it('un corps trop gros est refusé avant le protocole', async () => {
    const r = await exports.default.fetch(URL_MCP, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'CF-Connecting-IP': ipNeuve(),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'x', params: 'a'.repeat(600 * 1024) }),
    })
    expect(r.status).toBe(413)
  })

  it('au-delà de la limite par adresse : 429 avec Retry-After', async () => {
    const ip = ipNeuve()
    let dernier = 200
    let entete: string | null = null
    for (let i = 0; i < 130 && dernier !== 429; i++) {
      const r = await exports.default.fetch(URL_MCP, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'CF-Connecting-IP': ip,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: i, method: 'ping' }),
      })
      dernier = r.status
      entete = r.headers.get('Retry-After')
      await r.text()
    }
    expect(dernier).toBe(429)
    expect(entete).toBe('60')
  })
})

describe('check_draw', () => {
  it('possible', async () => {
    const r = await appeler('check_draw', { participants: PRENOMS })
    expect(r.resultat.isError).toBeUndefined()
    expect(r.resultat.structuredContent).toEqual({ possible: true })
  })

  it('impossible : dit qui bloque, dans la langue demandée', async () => {
    // Zélie, Bartholomée et Ysolde ne peuvent offrir qu'à Corentin : il manque une personne.
    const exclusions = [
      ['Zélie', 'Bartholomée'],
      ['Zélie', 'Ysolde'],
      ['Bartholomée', 'Zélie'],
      ['Bartholomée', 'Ysolde'],
      ['Ysolde', 'Zélie'],
      ['Ysolde', 'Bartholomée'],
    ].map(([de, pour]) => ({ de, pour }))
    const fr = await appeler('check_draw', { participants: PRENOMS, exclusions })
    expect(fr.resultat.structuredContent.possible).toBe(false)
    expect(fr.resultat.structuredContent.raison).toContain('ne peuvent offrir qu')
    expect(fr.resultat.structuredContent.raison).toContain('Corentin')
    const en = await appeler('check_draw', { participants: PRENOMS, exclusions, langue: 'en' })
    expect(en.resultat.structuredContent.raison).toContain('can only give to Corentin')
    // Personne à qui offrir : le nom de la personne en cause.
    const sans = await appeler('check_draw', {
      participants: ['Zélie', 'Ysolde'],
      exclusions: [{ de: 'Zélie', pour: 'Ysolde' }],
    })
    expect(sans.resultat.structuredContent.raison).toContain('Zélie')
  })

  it("les couples s'excluent dans les deux sens", async () => {
    // Trois personnes dont deux en couple : impossible, car le troisième ne peut pas offrir aux deux.
    const r = await appeler('check_draw', {
      participants: ['Zélie', 'Ysolde', 'Corentin'],
      couples: [['Zélie', 'Ysolde']],
    })
    expect(r.resultat.structuredContent.possible).toBe(false)
  })

  it('doublon (casse comprise), nom inconnu, vide, trop de monde', async () => {
    const doublon = await appeler('check_draw', { participants: ['Zélie', 'zélie'] })
    expect(doublon.resultat.structuredContent.possible).toBe(false)
    const inconnu = await appeler('check_draw', {
      participants: PRENOMS,
      exclusions: [{ de: 'Zélie', pour: 'Personne' }],
    })
    expect(inconnu.resultat.isError).toBe(true)
    const vide = await appeler('check_draw', { participants: ['Zélie', '   '] })
    expect(vide.resultat.isError).toBe(true)
    const foule = await appeler('check_draw', {
      participants: Array.from({ length: 101 }, (_, i) => `P${i}`),
    })
    expect(foule.json.error ?? foule.resultat.isError).toBeTruthy()
  })
})

describe('create_draw', () => {
  it("un lien par prénom, qui s'ouvre comme dans le site, sans les paires par défaut", async () => {
    const r = await appeler('create_draw', {
      participants: PRENOMS,
      lieu: 'Chez Zélie',
      budget: '20 €',
      idees: { Ysolde: 'un livre' },
    })
    expect(r.resultat.isError).toBeUndefined()
    const s = r.resultat.structuredContent
    expect(s.paires).toBeUndefined()
    expect(r.resultat.content[0]?.text).not.toContain('→')
    expect(s.liens.map((l: { participant: string }) => l.participant)).toEqual(PRENOMS)
    const cibles: string[] = []
    for (const { participant, lien } of s.liens) {
      expect(lien).toMatch(/^https:\/\/alexis\.morain\.fr\/secretsanta\/#2\./)
      const mission = await ouvrir(lien)
      expect(mission?.de).toBe(participant)
      expect(mission?.pour).not.toBe(participant)
      expect(mission?.lieu).toBe('Chez Zélie')
      if (mission?.pour === 'Ysolde') expect(mission.envie).toBe('un livre')
      cibles.push(mission?.pour ?? '')
    }
    // Chacun reçoit exactement une fois.
    expect([...cibles].sort()).toEqual([...PRENOMS].sort())
    expect(s.jetonSuppression).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(s.effacementLe).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('montrer_paires rend les paires, cohérentes avec les liens', async () => {
    const r = await appeler('create_draw', { participants: PRENOMS, montrer_paires: true })
    const s = r.resultat.structuredContent
    expect(s.paires).toHaveLength(4)
    for (const { participant, lien } of s.liens) {
      const mission = await ouvrir(lien)
      expect(s.paires).toContainEqual({ de: participant, pour: mission?.pour })
    }
    expect(r.resultat.content[0]?.text).toContain('→')
  })

  it('respecte les exclusions et les couples, et la langue des liens', async () => {
    const r = await appeler('create_draw', {
      participants: PRENOMS,
      couples: [['Zélie', 'Ysolde']],
      exclusions: [{ de: 'Corentin', pour: 'Bartholomée' }],
      montrer_paires: true,
      langue: 'en',
    })
    const { paires, liens } = r.resultat.structuredContent
    expect(paires).not.toContainEqual({ de: 'Zélie', pour: 'Ysolde' })
    expect(paires).not.toContainEqual({ de: 'Ysolde', pour: 'Zélie' })
    expect(paires).not.toContainEqual({ de: 'Corentin', pour: 'Bartholomée' })
    expect(liens[0].lien).toMatch(/\/secretsanta\/en\/#2\./)
  })

  it("la date règle l'effacement du serveur ; une date refusée est une erreur claire", async () => {
    const dans = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
    const ok = await appeler('create_draw', { participants: PRENOMS, date: dans })
    expect(ok.resultat.isError).toBeUndefined()
    const attendu = new Date(Date.parse(`${dans}T00:00:00Z`) + 31 * 86_400_000).toISOString()
    expect(ok.resultat.structuredContent.effacementLe).toBe(attendu.slice(0, 10))
    const mauvaise = await appeler('create_draw', { participants: PRENOMS, date: '2020-01-01' })
    expect(mauvaise.resultat.isError).toBe(true)
    expect(mauvaise.resultat.content[0]?.text).toContain('Date')
  })

  it('entrées invalides ou tirage impossible : une erreur, et rien de publié', async () => {
    const publies = vi.spyOn(env.TIRAGES, 'getByName')
    for (const args of [
      { participants: ['Zélie'] },
      { participants: ['Zélie', 'zélie', 'Corentin'] },
      { participants: ['Zélie', 'Ysolde', 'Corentin'], couples: [['Zélie', 'Ysolde']] },
      { participants: PRENOMS, idees: { Inconnu: 'x' } },
      { participants: PRENOMS, date: 'demain' },
    ]) {
      const r = await appeler('create_draw', args)
      expect(r.resultat?.isError ?? r.json.error).toBeTruthy()
    }
    expect(publies).not.toHaveBeenCalled()
  })

  it('cent participants : le maximum passe', async () => {
    const noms = Array.from({ length: 100 }, (_, i) => `Personne${i}`)
    const r = await appeler('create_draw', { participants: noms })
    expect(r.resultat.isError).toBeUndefined()
    expect(r.resultat.structuredContent.liens).toHaveLength(100)
  })
})

describe('bornes et coût', () => {
  it('un tirage possible mais très serré répond vite (repli par appariement)', async () => {
    // 50 personnes, chacune exclue de 48 autres : une seule permutation (le cercle) est valide.
    const noms = Array.from({ length: 50 }, (_, i) => `P${i}`)
    const exclusions = noms.flatMap((de, i) =>
      noms.filter((_, j) => j !== i && j !== (i + 1) % 50).map((pour) => ({ de, pour })),
    )
    const debut = performance.now()
    const r = await appeler('create_draw', {
      participants: noms,
      exclusions,
      montrer_paires: true,
    })
    const duree = performance.now() - debut
    expect(r.resultat.isError).toBeUndefined()
    expect(r.resultat.structuredContent.paires).toContainEqual({ de: 'P49', pour: 'P0' })
    expect(duree).toBeLessThan(400)
  })

  it("refuse une exclusion de quelqu'un envers lui-même, et un couple d'une seule personne", async () => {
    const soi = await appeler('check_draw', {
      participants: PRENOMS,
      exclusions: [{ de: 'Zélie', pour: 'zélie' }],
    })
    expect(soi.resultat.isError).toBe(true)
    const couple = await appeler('create_draw', {
      participants: PRENOMS,
      couples: [['Ysolde', 'Ysolde']],
    })
    expect(couple.resultat.isError).toBe(true)
  })

  it('les listes sont bornées comme le moteur et le Durable Object les acceptent', async () => {
    const trop = Array.from({ length: 101 }, (_, i) => `P${i}`)
    const a = await appeler('check_draw', { participants: trop })
    expect(a.resultat?.isError ?? a.json.error).toBeTruthy()
    const couples = Array.from({ length: 51 }, (_, i) => [`A${i}`, `B${i}`])
    const b = await appeler('check_draw', { participants: PRENOMS, couples })
    expect(b.resultat?.isError ?? b.json.error).toBeTruthy()
    const exclusions = Array.from({ length: 2451 }, () => ({ de: 'Zélie', pour: 'Ysolde' }))
    const c = await appeler('check_draw', { participants: PRENOMS, exclusions })
    expect(c.resultat?.isError ?? c.json.error).toBeTruthy()
  })
})

describe('limite des créations', () => {
  it('create_draw et create_group partagent 10 créations par minute et par adresse', async () => {
    const ip = ipNeuve()
    for (let i = 0; i < 5; i++) {
      expect(
        (await appeler('create_draw', { participants: PRENOMS }, ip)).resultat.isError,
      ).toBeUndefined()
      expect((await appeler('create_group', {}, ip)).resultat.isError).toBeUndefined()
    }
    const onzieme = await appeler('create_draw', { participants: PRENOMS }, ip)
    expect(onzieme.resultat.isError).toBe(true)
    expect(onzieme.resultat.content[0]?.text).toMatch(/minute/)
    expect((await appeler('create_group', {}, ip)).resultat.isError).toBe(true)
    // Le reste n'est pas touché, ni une autre adresse.
    expect(
      (await appeler('check_draw', { participants: PRENOMS }, ip)).resultat.isError,
    ).toBeUndefined()
    expect(
      (await appeler('create_draw', { participants: PRENOMS })).resultat.isError,
    ).toBeUndefined()
  })
})

describe('consignes au modèle', () => {
  it('create_draw dit de ne pas ouvrir les liens, create_group quand le préférer', async () => {
    const liste = await rpc('tools/list', {})
    const d = Object.fromEntries(
      liste.json.result.tools.map((t: { name: string; description: string }) => [
        t.name,
        t.description,
      ]),
    )
    expect(d.create_draw).toMatch(/never open/i)
    expect(d.create_draw).toMatch(/never (reveal|announce)/i)
    expect(d.create_draw).toMatch(/hand .*organizer/i)
    expect(d.create_draw).toMatch(/takes part|participates/i)
    expect(d.create_group).toMatch(/prefer/i)
    expect(d.create_group).toMatch(/nobody.*pairs|no one.*pairs/i)
    const r = await appeler('create_draw', { participants: PRENOMS })
    expect(r.resultat.content[0]?.text).toMatch(/ne les ouvre pas/i)
    const en = await appeler('create_draw', { participants: PRENOMS, langue: 'en' })
    expect(en.resultat.content[0]?.text).toMatch(/do not open/i)
  })
})

describe('delete_draw', () => {
  it('le bon jeton efface ; les liens ne marchent plus ; un mauvais jeton refuse', async () => {
    const c = await appeler('create_draw', { participants: PRENOMS })
    const { id, jetonSuppression, liens } = c.resultat.structuredContent

    const faux = await appeler('delete_draw', { id, jeton: 'A'.repeat(43) })
    expect(faux.resultat.isError).toBe(true)
    expect(await ouvrir(liens[0].lien)).not.toBeNull()

    const bon = await appeler('delete_draw', { id, jeton: jetonSuppression })
    expect(bon.resultat.isError).toBeUndefined()
    const court = lireFragmentCourt(new URL(liens[0].lien).hash.slice(1))!
    const lu = await exports.default.fetch(
      `${BASE}/tirages/${court.id}/${court.rang.toString(36)}`,
      {
        headers: { 'CF-Connecting-IP': ipNeuve() },
      },
    )
    expect(lu.status).toBe(404)

    // Idempotent : un second appel dit « déjà effacé », sans erreur.
    const encore = await appeler('delete_draw', { id, jeton: jetonSuppression })
    expect(encore.resultat.isError).toBeUndefined()
    expect(encore.resultat.structuredContent).toEqual({ efface: true })
  })

  it('refuse un identifiant ou un jeton mal formés', async () => {
    const r = await appeler('delete_draw', { id: 'court', jeton: 'x' })
    expect(r.resultat?.isError ?? r.json.error).toBeTruthy()
  })
})

describe('create_group', () => {
  it("rend une invitation et un lien d'organisateur qui ouvrent un vrai groupe", async () => {
    const dans = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)
    const r = await appeler('create_group', {
      date: dans,
      lieu: 'Au bureau',
      max_participants: 8,
      messagerie: false,
    })
    expect(r.resultat.isError).toBeUndefined()
    const { invitation, organisateur } = r.resultat.structuredContent
    const [, groupe, cle] = new URL(invitation).hash
      .slice(1)
      .match(/^g\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/)!
    expect(new URL(organisateur).hash.slice(1)).toMatch(
      new RegExp(`^o\\.${groupe}\\.[A-Za-z0-9_-]{43}\\.${cle}$`),
    )
    const jeton = new URL(organisateur).hash.slice(1).split('.')[2]
    const etat = await exports.default.fetch(`${BASE}/groupes/${groupe}`, {
      headers: { 'CF-Connecting-IP': ipNeuve(), Authorization: `Bearer ${jeton}` },
    })
    expect(etat.status).toBe(200)
    const corps = (await etat.json()) as {
      reglages: { maxParticipants: number; messagerie: boolean }
    }
    expect(corps.reglages).toEqual({ maxParticipants: 8, messagerie: false })
  })
})

describe('confidentialité : aucun prénom écrit, ni en base ni dans un journal', () => {
  /** Tout ce que garde un objet : chaque table, chaque ligne, en texte. */
  const toutLire = (etat: DurableObjectState): string => {
    const tables = etat.storage.sql
      .exec<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'",
      )
      .toArray()
    return JSON.stringify(
      tables.map((t) => etat.storage.sql.exec(`SELECT * FROM "${t.name}"`).toArray()),
    )
  }
  const contenuTirage = (id: string) =>
    runInDurableObject(env.TIRAGES.getByName(id), (_i, etat) => toutLire(etat))
  const contenuGroupe = (id: string) =>
    runInDurableObject(env.GROUPES.getByName(id), (_i, etat) => toutLire(etat))

  it('create_draw : le Durable Object ne garde que des textes chiffrés', async () => {
    const r = await appeler('create_draw', {
      participants: PRENOMS,
      lieu: 'Chez Zélie',
      idees: { Ysolde: 'un livre de Gustave' },
      montrer_paires: true,
    })
    const { id } = r.resultat.structuredContent
    const base = await contenuTirage(id)
    expect(base.length).toBeGreaterThan(100)
    for (const mot of [...PRENOMS, 'Gustave', 'Chez']) expect(base).not.toContain(mot)
    // Les codes UTF-8 d'un prénom accentué n'y sont pas non plus.
    expect(base).not.toMatch(/Z\\u00e9lie|Zélie/)
  })

  it('create_group : le groupe ne garde ni lieu ni clé', async () => {
    const r = await appeler('create_group', {
      lieu: 'Cabane de Gustave',
      notes: 'Apportez des crêpes',
    })
    const groupe = new URL(r.resultat.structuredContent.invitation).hash.slice(1).split('.')[1]!
    const cle = new URL(r.resultat.structuredContent.invitation).hash.slice(1).split('.')[2]!
    const base = await contenuGroupe(groupe)
    for (const mot of ['Gustave', 'crêpes', cle]) expect(base).not.toContain(mot)
  })

  it('aucun journal ne reçoit un prénom, en succès comme en échec', async () => {
    const espions = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    )
    await appeler('create_draw', { participants: PRENOMS, montrer_paires: true })
    await appeler('create_draw', { participants: ['Zélie', 'zélie'] })
    await appeler('check_draw', {
      participants: PRENOMS,
      exclusions: [{ de: 'Zélie', pour: 'Nul' }],
    })
    await appeler('create_draw', { participants: ['Zélie'] })
    const journal = JSON.stringify(espions.flatMap((e) => e.mock.calls))
    for (const mot of PRENOMS) expect(journal).not.toContain(mot)
  })
})
