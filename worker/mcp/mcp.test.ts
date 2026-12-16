import { env, exports } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dechiffrerMissionCourte } from '../../src/crypto/lienChiffre'
import { fragmentCourt, lireFragmentCourt } from '../../src/features/commun/liensCourts'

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
  it('initialize puis tools/list : cinq outils bien annotés', async () => {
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
      'add_to_draw',
      'check_draw',
      'create_draw',
      'create_group',
      'delete_draw',
    ])
    const par = Object.fromEntries(outils.map((o) => [o.name, o.annotations]))
    expect(par.check_draw).toMatchObject({ readOnlyHint: true, destructiveHint: false })
    expect(par.create_draw).toMatchObject({ readOnlyHint: false, destructiveHint: false })
    expect(par.delete_draw).toMatchObject({ destructiveHint: true, idempotentHint: true })
    // Changer la cible d'un lien déjà envoyé n'est pas un simple ajout : le client peut demander confirmation.
    expect(par.add_to_draw).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
    })
  })

  it('aucun schéma ne demande prefixItems (JSON Schema 2020-12 mal lu par certains clients)', async () => {
    const liste = await rpc('tools/list', {})
    expect(JSON.stringify(liste.json.result.tools)).not.toContain('prefixItems')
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

  it("les couples s'excluent dans les deux sens, sous la forme {a, b} comme l'ancienne [a, b]", async () => {
    // Trois personnes dont deux en couple : impossible, car le troisième ne peut pas offrir aux deux.
    for (const couple of [{ a: 'Zélie', b: 'Ysolde' }, ['Zélie', 'Ysolde']]) {
      const r = await appeler('check_draw', {
        participants: ['Zélie', 'Ysolde', 'Corentin'],
        couples: [couple],
      })
      expect(r.resultat.isError).toBeUndefined()
      expect(r.resultat.structuredContent.possible).toBe(false)
    }
    // Un couple à trois, ou à une personne, n'est pas un couple.
    for (const couple of [['Zélie', 'Ysolde', 'Corentin'], ['Zélie'], { a: 'Zélie' }]) {
      const r = await appeler('check_draw', { participants: PRENOMS, couples: [couple] })
      expect(r.resultat?.isError ?? r.json.error).toBeTruthy()
    }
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

  it("l'effacement se dit « 30 jours après la fin de l'événement », avec la date exacte", async () => {
    // Échange le 19 : effacé le 19 du mois suivant (fin du jour de l'événement + 30 jours).
    const dans = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
    const efface = new Date(Date.parse(`${dans}T00:00:00Z`) + 31 * 86_400_000)
      .toISOString()
      .slice(0, 10)
    const fr = await appeler('create_draw', { participants: PRENOMS, date: dans })
    expect(fr.resultat.content[0]?.text).toContain(efface)
    expect(fr.resultat.content[0]?.text).toContain("30 jours après la fin de l'événement")
    const en = await appeler('create_draw', { participants: PRENOMS, date: dans, langue: 'en' })
    expect(en.resultat.content[0]?.text).toContain('30 days after the end of the event')
    const sans = await appeler('create_draw', { participants: PRENOMS })
    expect(sans.resultat.content[0]?.text).toContain('90 jours après sa création')
    const liste = await rpc('tools/list', {})
    const outils = liste.json.result.tools as { name: string; description: string }[]
    expect(outils.find((o) => o.name === 'delete_draw')?.description).toMatch(
      /30 days after the end of the event/,
    )
  })

  it('idees : chaque clé doit être un participant, sinon refus clair et rien de publié', async () => {
    const publies = vi.spyOn(env.TIRAGES, 'getByName')
    const inconnu = await appeler('create_draw', {
      participants: PRENOMS,
      idees: { Gaspard: 'un livre' },
    })
    expect(inconnu.resultat.isError).toBe(true)
    expect(inconnu.resultat.content[0]?.text).toContain('Gaspard')
    expect(inconnu.resultat.content[0]?.text).toContain('idees')
    // Deux idées pour la même personne (casse près) : ambigu, refusé.
    const deux = await appeler('create_draw', {
      participants: PRENOMS,
      idees: { Ysolde: 'un livre', ysolde: 'un disque' },
    })
    expect(deux.resultat.isError).toBe(true)
    expect(deux.resultat.content[0]?.text).toContain('Ysolde')
    expect(publies).not.toHaveBeenCalled()
    // La casse et les espaces d'une clé ne comptent pas.
    const ok = await appeler('create_draw', {
      participants: PRENOMS,
      idees: { ' ysolde ': 'un livre' },
      montrer_paires: true,
    })
    expect(ok.resultat.isError).toBeUndefined()
    const liste = await rpc('tools/list', {})
    const outils = liste.json.result.tools as { name: string; inputSchema: any }[] // eslint-disable-line @typescript-eslint/no-explicit-any
    const schema = outils.find((o) => o.name === 'create_draw')?.inputSchema
    expect(schema.properties.idees.description).toMatch(/participants/)
    expect(schema.properties.idees.description).toMatch(/refused|rejected|error/i)
  })

  it("le texte de l'organisateur et la consigne au modèle sont deux blocs séparés", async () => {
    const r = await appeler('create_draw', { participants: PRENOMS })
    const [organisateur, consigne] = r.resultat.content as {
      text: string
      annotations?: { audience?: string[] }
    }[]
    const { id, jetonSuppression, liens } = r.resultat.structuredContent
    // Lisible par l'organisateur : la liste d'abord, puis l'id, le jeton et la date d'effacement.
    expect(organisateur?.text).toMatch(/^Tirage fait/)
    for (const { lien } of liens) expect(organisateur?.text).toContain(lien)
    expect(organisateur?.text).toContain(id)
    expect(organisateur?.text).toContain(jetonSuppression)
    expect(organisateur?.text).not.toMatch(/ne les ouvre pas|n'ouvre pas|assistant/i)
    expect(organisateur?.text.indexOf(liens[0].lien)).toBeLessThan(
      organisateur?.text.indexOf(jetonSuppression) ?? 0,
    )
    // La consigne : courte, pour le modèle seul.
    expect(consigne?.annotations?.audience).toEqual(['assistant'])
    expect(consigne?.text.length).toBeLessThan(300)
    expect(consigne?.text).toMatch(/n'ouvre aucun lien/i)
    const en = await appeler('create_draw', { participants: PRENOMS, langue: 'en' })
    expect(en.resultat.content[0]?.text).toMatch(/^Draw done/)
    expect(en.resultat.content[1]?.text).toMatch(/do not open/i)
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
    expect(d.add_to_draw).toMatch(/never open/i)
    expect(d.add_to_draw).toMatch(/same address/i)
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

describe('add_to_draw', () => {
  /** Un tirage de quatre, avec ses missions lues comme le site : par prénom, le lien et la cible. */
  async function tirage(args: Record<string, unknown> = {}) {
    const c = await appeler('create_draw', { participants: PRENOMS, lieu: 'Chez Zélie', ...args })
    const s = c.resultat.structuredContent as {
      id: string
      jetonSuppression: string
      liens: { participant: string; lien: string }[]
    }
    const cibles = new Map<string, string>()
    for (const { participant, lien } of s.liens) {
      cibles.set(participant, (await ouvrir(lien))?.pour ?? '')
    }
    return { ...s, cibles, tous: s.liens.map((l) => l.lien) }
  }
  const lienDe = (t: Awaited<ReturnType<typeof tirage>>, nom: string) =>
    t.liens.find((l) => l.participant === nom)?.lien ?? ''

  it('A choisi : le nouveau offre à l’ancienne cible de A, A au nouveau, même adresse pour A', async () => {
    const t = await tirage({ idees: { Ysolde: 'un livre' } })
    const ancienne = t.cibles.get('Zélie')!
    const r = await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: t.tous,
      nouveau: 'Gaspard',
      donneur: 'zélie',
      idee: 'des chaussettes',
    })
    expect(r.resultat.isError).toBeUndefined()
    const s = r.resultat.structuredContent
    expect(s).toMatchObject({ participant: 'Gaspard', donneur: 'Zélie' })
    expect(s.lien).toMatch(/^https:\/\/alexis\.morain\.fr\/secretsanta\/#2\./)
    expect(lireFragmentCourt(new URL(s.lien).hash.slice(1))?.id).toBe(t.id)

    const nouveau = await ouvrir(s.lien)
    expect(nouveau).toMatchObject({ de: 'Gaspard', pour: ancienne, lieu: 'Chez Zélie' })
    // L'idée que Zélie avait pour sa cible suit la cible.
    if (ancienne === 'Ysolde') expect(nouveau?.envie).toBe('un livre')
    const a = await ouvrir(lienDe(t, 'Zélie'))
    expect(a).toMatchObject({
      de: 'Zélie',
      pour: 'Gaspard',
      envie: 'des chaussettes',
      changee: true,
    })
    for (const nom of PRENOMS.filter((n) => n !== 'Zélie')) {
      expect((await ouvrir(lienDe(t, nom)))?.pour).toBe(t.cibles.get(nom))
    }
    // Aucune paire dans la réponse : ni flèche, ni l'ancienne cible de Zélie.
    const texte = r.resultat.content.map((c) => c.text).join('\n')
    expect(texte).not.toContain('→')
    expect(texte).not.toContain(ancienne)
    expect(JSON.stringify(s)).not.toContain(ancienne)
    expect(texte).toContain(s.lien)
    expect(texte).toMatch(/même adresse/)
  })

  it('au hasard : un seul des liens donnés change de cible, et la réponse ne le nomme pas', async () => {
    const t = await tirage()
    const r = await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: t.tous,
      nouveau: 'Gaspard',
      langue: 'en',
    })
    expect(r.resultat.isError).toBeUndefined()
    expect(r.resultat.structuredContent.donneur).toBeUndefined()
    const changes: string[] = []
    for (const nom of PRENOMS) {
      const m = await ouvrir(lienDe(t, nom))
      if (m?.pour === 'Gaspard') changes.push(nom)
      else expect(m?.pour).toBe(t.cibles.get(nom))
    }
    expect(changes).toHaveLength(1)
    const texte = r.resultat.content.map((c) => c.text).join('\n')
    expect(texte).not.toContain(changes[0])
    expect(texte).toMatch(/same address/)
    // Le nouveau lien est en anglais, et il s'ouvre.
    expect(r.resultat.structuredContent.lien).toMatch(/\/secretsanta\/en\/#2\./)
    expect((await ouvrir(r.resultat.structuredContent.lien))?.de).toBe('Gaspard')
  })

  it('on peut ajouter encore après un ajout (le lien du nouveau compte parmi les liens)', async () => {
    const t = await tirage()
    const un = await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: t.tous,
      nouveau: 'Gaspard',
      donneur: 'Ysolde',
    })
    const deux = await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: [...t.tous, un.resultat.structuredContent.lien],
      nouveau: 'Hortense',
      donneur: 'Gaspard',
    })
    expect(deux.resultat.isError).toBeUndefined()
    expect((await ouvrir(un.resultat.structuredContent.lien))?.pour).toBe('Hortense')
  })

  it('refus clairs, et rien ne change', async () => {
    const t = await tirage()
    const autre = await tirage()
    const base = { id: t.id, jeton: t.jetonSuppression, liens: t.tous }
    const cas: [Record<string, unknown>, RegExp][] = [
      // Déjà dans le tirage, casse et espaces près.
      [{ ...base, nouveau: ' corentin ' }, /Corentin/],
      [{ ...base, nouveau: 'Gaspard', donneur: 'Inconnu' }, /Inconnu/],
      // Le donneur doit être parmi les liens donnés.
      [{ ...base, liens: [lienDe(t, 'Ysolde')], nouveau: 'Gaspard', donneur: 'Zélie' }, /Zélie/],
      [{ ...base, jeton: 'A'.repeat(43), nouveau: 'Gaspard' }, /[Jj]eton/],
      [{ ...base, liens: [lienDe(autre, 'Zélie')], nouveau: 'Gaspard' }, /autre tirage/],
      [{ ...base, liens: ['https://exemple.test/'], nouveau: 'Gaspard' }, /lien/i],
      [{ ...base, nouveau: '  ' }, /vide/],
    ]
    for (const [args, message] of cas) {
      const r = await appeler('add_to_draw', args)
      expect(r.resultat.isError).toBe(true)
      expect(r.resultat.content[0]?.text).toMatch(message)
    }
    // Bonne forme, mauvaise clé : refus, sans redire le lien (sa clé n'a pas à repasser).
    const court = lireFragmentCourt(new URL(lienDe(t, 'Zélie')).hash.slice(1))!
    const faux = `https://alexis.morain.fr/secretsanta/#${fragmentCourt({ ...court, cle: 'A'.repeat(22) })}`
    const r = await appeler('add_to_draw', { ...base, liens: [faux], nouveau: 'Gaspard' })
    expect(r.resultat.isError).toBe(true)
    expect(r.resultat.content[0]?.text).not.toContain(faux)
    for (const nom of PRENOMS) {
      expect((await ouvrir(lienDe(t, nom)))?.pour).toBe(t.cibles.get(nom))
    }
  })

  it('un tirage effacé : refus qui le dit', async () => {
    const t = await tirage()
    await appeler('delete_draw', { id: t.id, jeton: t.jetonSuppression })
    const r = await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: t.tous,
      nouveau: 'Gaspard',
    })
    expect(r.resultat.isError).toBe(true)
    expect(r.resultat.content[0]?.text).toMatch(/effacé/)
  })

  it('le Durable Object ne garde toujours que des textes chiffrés, et aucun journal ne voit un prénom', async () => {
    const espions = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    )
    const t = await tirage()
    await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: t.tous,
      nouveau: 'Gaspard',
      donneur: 'Zélie',
      idee: 'un disque de Gustave',
    })
    // Un refus (doublon) non plus ne journalise rien.
    await appeler('add_to_draw', {
      id: t.id,
      jeton: t.jetonSuppression,
      liens: t.tous,
      nouveau: 'Zélie',
    })
    const base = await runInDurableObject(env.TIRAGES.getByName(t.id), (_i, etat) =>
      JSON.stringify(etat.storage.sql.exec('SELECT * FROM missions').toArray()),
    )
    for (const mot of [...PRENOMS, 'Gaspard', 'Gustave']) expect(base).not.toContain(mot)
    const journal = JSON.stringify(espions.flatMap((e) => e.mock.calls))
    for (const mot of [...PRENOMS, 'Gaspard']) expect(journal).not.toContain(mot)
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
