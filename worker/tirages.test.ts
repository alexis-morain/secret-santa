import { env, exports } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { versBase64Url } from '../src/crypto/base64url'
import { empreinteJeton } from '../src/crypto/groupe'

const JOUR = 86_400_000
const BASE = 'https://exemple.test/secretsanta/api'

afterEach(() => vi.useRealTimers())

let compteurIp = 0

interface Appel {
  ip?: string
  jeton?: string
  corps?: unknown
  brut?: string
  type?: string
}

async function appeler(methode: string, chemin: string, o: Appel = {}) {
  compteurIp += 1
  const entetes: Record<string, string> = {
    'X-Turnstile': 'bon',
    'CF-Connecting-IP': o.ip ?? `10.1.${(compteurIp >> 8) & 255}.${compteurIp & 255}`,
  }
  if (o.jeton) entetes.Authorization = `Bearer ${o.jeton}`
  const brut = o.brut ?? (o.corps === undefined ? undefined : JSON.stringify(o.corps))
  if (brut !== undefined) entetes['Content-Type'] = o.type ?? 'application/json'
  const r = await exports.default.fetch(`${BASE}${chemin}`, {
    method: methode,
    headers: entetes,
    ...(brut === undefined ? {} : { body: brut }),
  })
  const texte = await r.text()
  return {
    statut: r.status,
    entetes: r.headers,
    texte,
    json: (texte ? JSON.parse(texte) : null) as any, // eslint-disable-line @typescript-eslint/no-explicit-any
  }
}

/** Des textes de la bonne forme (284 octets : 256 de clair rempli + vecteur + étiquette), distincts. */
async function textes(n: number): Promise<string[]> {
  return Array.from({ length: n }, () => versBase64Url(crypto.getRandomValues(new Uint8Array(284))))
}

function dans(jours: number): string {
  return new Date(Date.now() + jours * JOUR).toISOString().slice(0, 10)
}

async function publier(n = 6, extra: Record<string, unknown> = {}) {
  const missions = await textes(n)
  const r = await appeler('POST', '/tirages', { corps: { missions, ...extra } })
  expect(r.statut).toBe(201)
  return { missions, id: r.json.id as string, jeton: r.json.jetonSuppression as string }
}

describe('création d’un tirage', () => {
  it('rend un id court de 8 caractères et un jeton de suppression, et ne garde que son empreinte', async () => {
    const { id, jeton } = await publier()
    expect(id).toMatch(/^[A-Za-z0-9_-]{8}$/)
    expect(jeton).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const stub = env.TIRAGES.getByName(id)
    const ligne = await runInDurableObject(stub, (_i, etat) =>
      etat.storage.sql.exec<{ jeton: string }>('SELECT jeton FROM tirage').one(),
    )
    expect(ligne.jeton).toBe(await empreinteJeton(jeton))
    expect(ligne.jeton).not.toBe(jeton)
  })

  it('répond sans cache ni sniffing', async () => {
    const r = await appeler('POST', '/tirages', { corps: { missions: await textes(2) } })
    expect(r.entetes.get('cache-control')).toBe('no-store')
    expect(r.entetes.get('x-content-type-options')).toBe('nosniff')
  })

  it('borne le nombre de missions (1 à 100) et leur taille (4 Ko de clair rempli, soit 5499 caractères)', async () => {
    const cent = await appeler('POST', '/tirages', { corps: { missions: await textes(100) } })
    expect(cent.statut).toBe(201)
    expect(
      (await appeler('POST', '/tirages', { corps: { missions: await textes(101) } })).statut,
    ).toBe(400)
    expect((await appeler('POST', '/tirages', { corps: { missions: [] } })).statut).toBe(400)
    const grosse = 'A'.repeat(5500)
    expect((await appeler('POST', '/tirages', { corps: { missions: [grosse] } })).statut).toBe(400)
    const limite = 'A'.repeat(5499)
    expect((await appeler('POST', '/tirages', { corps: { missions: [limite] } })).statut).toBe(201)
  })

  it('valide strictement : forme, champs en trop, clés refusées, type, taille du corps', async () => {
    const bon = await textes(2)
    for (const missions of [[12], ['pas du base64 !'], ['AAAA'], [''], 'texte', null]) {
      expect((await appeler('POST', '/tirages', { corps: { missions } })).statut).toBe(400)
    }
    // Le serveur ne reçoit jamais de clé : un champ « cle » est une erreur, pas un détail ignoré.
    expect(
      (await appeler('POST', '/tirages', { corps: { missions: bon, cles: ['x'] } })).statut,
    ).toBe(400)
    expect((await appeler('POST', '/tirages', { brut: '[]' })).statut).toBe(400)
    expect((await appeler('POST', '/tirages', { brut: '{pas du json' })).statut).toBe(400)
    expect(
      (
        await appeler('POST', '/tirages', {
          brut: JSON.stringify({ missions: bon }),
          type: 'text/plain',
        })
      ).statut,
    ).toBe(415)
    const enorme = await appeler('POST', '/tirages', {
      brut: JSON.stringify({ missions: bon, x: 'A'.repeat(700_000) }),
    })
    expect(enorme.statut).toBe(413)
  })

  it('refuse une date d’événement absurde', async () => {
    const missions = await textes(2)
    for (const dateEvenement of ['2026-13-40', '2001-01-01', '2999-01-01', 12]) {
      expect(
        (await appeler('POST', '/tirages', { corps: { missions, dateEvenement } })).statut,
      ).toBe(400)
    }
  })
})

describe('lecture d’une mission', () => {
  it('rend le texte chiffré de chaque rang, tel qu’il a été reçu', async () => {
    const { id, missions } = await publier(40)
    for (const rang of [0, 1, 9, 10, 35, 36, 39]) {
      const r = await appeler('GET', `/tirages/${id}/${rang.toString(36)}`)
      expect(r.statut).toBe(200)
      expect(r.json).toEqual({ mission: missions[rang] })
    }
  })

  it('répond 404 pour un rang absent, un id inconnu ou mal formé', async () => {
    const { id } = await publier(3)
    expect((await appeler('GET', `/tirages/${id}/3`)).statut).toBe(404)
    expect((await appeler('GET', `/tirages/${id}/zz`)).statut).toBe(404)
    expect((await appeler('GET', `/tirages/${id}/A`)).statut).toBe(404)
    expect((await appeler('GET', `/tirages/${id}/000`)).statut).toBe(404)
    expect((await appeler('GET', '/tirages/AAAAAAAA/0')).statut).toBe(404)
    expect((await appeler('GET', '/tirages/court/0')).statut).toBe(404)
  })

  it('ne crée rien en sondant un id inconnu', async () => {
    await appeler('GET', '/tirages/BBBBBBBB/0')
    const stub = env.TIRAGES.getByName('BBBBBBBB')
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

describe('suppression', () => {
  it('efface le tirage avec le jeton de suppression, et seulement avec lui', async () => {
    const { id, jeton } = await publier()
    expect((await appeler('DELETE', `/tirages/${id}`)).statut).toBe(401)
    expect((await appeler('DELETE', `/tirages/${id}`, { jeton: 'x'.repeat(43) })).statut).toBe(401)
    expect((await appeler('DELETE', `/tirages/${id}`, { jeton: 'pas un jeton' })).statut).toBe(401)
    expect((await appeler('GET', `/tirages/${id}/0`)).statut).toBe(200)
    expect((await appeler('DELETE', `/tirages/${id}`, { jeton })).statut).toBe(204)
    expect((await appeler('GET', `/tirages/${id}/0`)).statut).toBe(404)
    expect((await appeler('DELETE', `/tirages/${id}`, { jeton })).statut).toBe(404)
  })

  it('le jeton d’un tirage n’ouvre pas celui d’un autre', async () => {
    const a = await publier()
    const b = await publier()
    expect((await appeler('DELETE', `/tirages/${b.id}`, { jeton: a.jeton })).statut).toBe(401)
    expect((await appeler('GET', `/tirages/${b.id}/0`)).statut).toBe(200)
  })

  it('un nouveau tirage remplace l’ancien : l’ancien disparaît quand on le supprime', async () => {
    const ancien = await publier(4)
    const nouveau = await publier(4)
    expect((await appeler('DELETE', `/tirages/${ancien.id}`, { jeton: ancien.jeton })).statut).toBe(
      204,
    )
    expect((await appeler('GET', `/tirages/${ancien.id}/0`)).statut).toBe(404)
    expect((await appeler('GET', `/tirages/${nouveau.id}/0`)).statut).toBe(200)
  })
})

describe('effacement automatique', () => {
  it('planifie l’alarme 30 jours après la fin du jour de l’événement', async () => {
    const date = dans(10)
    const { id } = await publier(3, { dateEvenement: date })
    const alarme = await runInDurableObject(env.TIRAGES.getByName(id), (_i, e) =>
      e.storage.getAlarm(),
    )
    expect(alarme).toBe(Date.parse(`${date}T00:00:00Z`) + 31 * JOUR)
  })

  it('planifie l’alarme 90 jours après la création sans date', async () => {
    const avant = Date.now()
    const { id } = await publier(3)
    const alarme = await runInDurableObject(env.TIRAGES.getByName(id), (_i, e) =>
      e.storage.getAlarm(),
    )
    expect(alarme).toBeGreaterThanOrEqual(avant + 90 * JOUR)
    expect(alarme).toBeLessThan(Date.now() + 90 * JOUR + 1000)
  })

  it('efface tout quand l’alarme sonne', async () => {
    const { id } = await publier(3)
    const stub = env.TIRAGES.getByName(id)
    expect(await runDurableObjectAlarm(stub)).toBe(true)
    expect((await appeler('GET', `/tirages/${id}/0`)).statut).toBe(404)
    const reste = await runInDurableObject(stub, (_i, e) =>
      e.storage.sql
        .exec<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(reste).toEqual([])
  })
})

describe('limitation de débit', () => {
  it('limite les créations par adresse, sans gêner les autres', async () => {
    const missions = await textes(2)
    const statuts: number[] = []
    for (let i = 0; i < 12; i++) {
      statuts.push(
        (await appeler('POST', '/tirages', { ip: '203.0.113.50', corps: { missions } })).statut,
      )
    }
    expect(statuts.slice(0, 10)).toEqual(Array(10).fill(201))
    expect(statuts.slice(10)).toEqual([429, 429])
    const r = await appeler('POST', '/tirages', { ip: '203.0.113.50', corps: { missions } })
    expect(r.json).toEqual({ erreur: 'trop-de-requetes' })
    expect(r.entetes.get('retry-after')).toBe('60')
    expect(
      (await appeler('POST', '/tirages', { ip: '203.0.113.51', corps: { missions } })).statut,
    ).toBe(201)
  })

  it('limite les lectures par adresse (60 par minute)', async () => {
    const { id } = await publier(2)
    const statuts: number[] = []
    for (let i = 0; i < 62; i++)
      statuts.push((await appeler('GET', `/tirages/${id}/0`, { ip: '203.0.113.60' })).statut)
    expect(statuts.slice(0, 60)).toEqual(Array(60).fill(200))
    expect(statuts.slice(60)).toEqual([429, 429])
    expect((await appeler('GET', `/tirages/${id}/0`, { ip: '203.0.113.61' })).statut).toBe(200)
  })
})

describe('suppression : limitation de débit', () => {
  it('limite les suppressions par adresse, même avec un mauvais jeton ou un id inconnu', async () => {
    const { id } = await publier(2)
    const statuts: number[] = []
    for (let i = 0; i < 12; i++) {
      statuts.push(
        (await appeler('DELETE', `/tirages/${id}`, { ip: '203.0.113.70', jeton: 'x'.repeat(43) }))
          .statut,
      )
    }
    expect(statuts.slice(0, 10)).toEqual(Array(10).fill(401))
    expect(statuts.slice(10)).toEqual([429, 429])
    expect(
      (await appeler('DELETE', `/tirages/${id}`, { ip: '203.0.113.71', jeton: 'x'.repeat(43) }))
        .statut,
    ).toBe(401)
  })
})

describe('alarme d’effacement', () => {
  it('fait échouer la création, sans rien garder, si l’alarme ne peut pas être posée', async () => {
    const stub = env.TIRAGES.getByName('CCCCCCCC')
    const resultat = await runInDurableObject(stub, async (instance, etat) => {
      vi.spyOn(etat.storage, 'setAlarm').mockRejectedValue(new Error('alarme refusée'))
      return instance.creer({
        empreinte: 'e'.repeat(64),
        missions: await textes(2),
        dateEvenement: null,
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
    expect((await appeler('GET', '/tirages/CCCCCCCC/0')).statut).toBe(404)
  })

  it('pose bien l’alarme avant de répondre (jamais de tirage sans date d’effacement)', async () => {
    const { id } = await publier(2)
    const alarme = await runInDurableObject(env.TIRAGES.getByName(id), (_i, e) =>
      e.storage.getAlarm(),
    )
    expect(alarme).not.toBeNull()
  })
})

describe('ajout après le tirage', () => {
  it('remplace le texte de A, range le nouveau au rang suivant et rend ce rang', async () => {
    const { id, jeton, missions } = await publier(4)
    const [remplace, nouvelle] = await textes(2)
    const r = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton,
      corps: { rang: 2, remplace, nouvelle },
    })
    expect(r.statut).toBe(200)
    expect(r.json).toEqual({ rang: 4 })
    expect((await appeler('GET', `/tirages/${id}/2`)).json.mission).toBe(remplace)
    expect((await appeler('GET', `/tirages/${id}/4`)).json.mission).toBe(nouvelle)
    // Les autres ne bougent pas.
    expect((await appeler('GET', `/tirages/${id}/1`)).json.mission).toBe(missions[1])
    expect((await appeler('GET', `/tirages/${id}/3`)).json.mission).toBe(missions[3])
  })

  it('enchaîne les ajouts : max + 1 à chaque fois', async () => {
    const { id, jeton } = await publier(2)
    const a = await textes(4)
    const un = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton,
      corps: { rang: 0, remplace: a[0], nouvelle: a[1] },
    })
    const deux = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton,
      corps: { rang: 1, remplace: a[2], nouvelle: a[3] },
    })
    expect([un.json.rang, deux.json.rang]).toEqual([2, 3])
  })

  it('refuse sans jeton ou avec un mauvais jeton, sans rien changer', async () => {
    const { id, missions } = await publier(3)
    const [remplace, nouvelle] = await textes(2)
    const corps = { rang: 0, remplace, nouvelle }
    expect((await appeler('POST', `/tirages/${id}/ajout`, { corps })).statut).toBe(401)
    expect(
      (await appeler('POST', `/tirages/${id}/ajout`, { jeton: 'x'.repeat(43), corps })).statut,
    ).toBe(401)
    expect((await appeler('GET', `/tirages/${id}/0`)).json.mission).toBe(missions[0])
    expect((await appeler('GET', `/tirages/${id}/3`)).statut).toBe(404)
  })

  it('répond 404 pour un rang inconnu, sans rien écrire', async () => {
    const { id, jeton } = await publier(3)
    const [remplace, nouvelle] = await textes(2)
    const r = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton,
      corps: { rang: 3, remplace, nouvelle },
    })
    expect(r.statut).toBe(404)
    expect((await appeler('GET', `/tirages/${id}/3`)).statut).toBe(404)
  })

  it('répond 404 pour un tirage inconnu ou un id mal formé, sans créer de stockage', async () => {
    const [remplace, nouvelle] = await textes(2)
    const corps = { rang: 0, remplace, nouvelle }
    const jeton = 'a'.repeat(43)
    expect((await appeler('POST', '/tirages/ZZZZZZZZ/ajout', { jeton, corps })).statut).toBe(404)
    expect((await appeler('POST', '/tirages/court/ajout', { jeton, corps })).statut).toBe(404)
    const tables = await runInDurableObject(env.TIRAGES.getByName('ZZZZZZZZ'), (_i, etat) =>
      etat.storage.sql
        .exec<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(tables).toEqual([])
  })

  it('valide le corps : champs en trop ou manquants, rang invalide, textes trop courts', async () => {
    const { id, jeton } = await publier(3)
    const [remplace, nouvelle] = await textes(2)
    const mauvais: unknown[] = [
      { rang: 0, remplace },
      { rang: 0, remplace, nouvelle, extra: 1 },
      { rang: -1, remplace, nouvelle },
      { rang: 1.5, remplace, nouvelle },
      { rang: '0', remplace, nouvelle },
      { rang: 0, remplace: 'AAAA', nouvelle },
      { rang: 0, remplace, nouvelle: 'x'.repeat(5500) },
    ]
    for (const corps of mauvais) {
      expect((await appeler('POST', `/tirages/${id}/ajout`, { jeton, corps })).statut).toBe(400)
    }
  })

  it('valide le corps avant de comparer le jeton : mauvais jeton et corps invalide donnent 400', async () => {
    const { id } = await publier(3)
    const r = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton: 'x'.repeat(43),
      corps: { rang: -1 },
    })
    expect(r.statut).toBe(400)
  })

  it('refuse au plafond (100 missions + 10 places) et ne dépasse jamais le rang 1295', async () => {
    const { id, jeton } = await publier(100)
    for (let i = 0; i < 10; i++) {
      const [remplace, nouvelle] = await textes(2)
      const r = await appeler('POST', `/tirages/${id}/ajout`, {
        jeton,
        corps: { rang: 0, remplace, nouvelle },
      })
      expect(r.json).toEqual({ rang: 100 + i })
    }
    const [remplace, nouvelle] = await textes(2)
    const plein = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton,
      corps: { rang: 0, remplace, nouvelle },
    })
    expect(plein.statut).toBe(409)
    expect(plein.json).toEqual({ erreur: 'complet' })
    // Refusé en entier : le texte de A n'a pas été remplacé.
    expect((await appeler('GET', `/tirages/${id}/0`)).json.mission).not.toBe(remplace)
  })

  it('limite les ajouts par adresse, même avec un mauvais jeton', async () => {
    const { id } = await publier(2)
    const [remplace, nouvelle] = await textes(2)
    const statuts: number[] = []
    for (let i = 0; i < 12; i++) {
      statuts.push(
        (
          await appeler('POST', `/tirages/${id}/ajout`, {
            ip: '203.0.113.80',
            jeton: 'x'.repeat(43),
            corps: { rang: 0, remplace, nouvelle },
          })
        ).statut,
      )
    }
    expect(statuts.slice(0, 10)).toEqual(Array(10).fill(401))
    expect(statuts.slice(10)).toEqual([429, 429])
  })

  it('refuse sur un tirage effacé', async () => {
    const { id, jeton } = await publier(2)
    await appeler('DELETE', `/tirages/${id}`, { jeton })
    const [remplace, nouvelle] = await textes(2)
    const r = await appeler('POST', `/tirages/${id}/ajout`, {
      jeton,
      corps: { rang: 0, remplace, nouvelle },
    })
    expect(r.statut).toBe(404)
  })
})
