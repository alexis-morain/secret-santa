// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  chiffrerChamp,
  chiffrerMessage,
  dechiffrerChamp,
  dechiffrerMessage,
  deriverCleMessagerie,
  genererCleGroupe,
  genererPaireMessagerie,
} from '../src/crypto/groupe'
import { chiffrerMissionCourte, dechiffrerMissionCourte } from '../src/crypto/lienChiffre'
import { enTetesDe, lireEnTetes } from './enTetes'

/**
 * Parcours de bout en bout contre `wrangler dev` (local, rien en ligne) : le Worker,
 * le Durable Object et les assets du build, tels qu'ils partiront en production.
 * Lancé par `npm run parcours` (qui construit d'abord le site) ; ignoré sinon.
 */
const PORT = 8799
const RACINE = `http://127.0.0.1:${PORT}`
const API = `${RACINE}/secretsanta/api`

let serveur: ChildProcess | undefined

/**
 * Clés de TEST de Cloudflare (jamais celles de la production) : la paire « toujours valide » pour
 * le parcours, la paire « toujours refusée » pour le test d'échec. Posées par `--var` seulement.
 */
const TURNSTILE_VALIDE = {
  sitekey: '1x00000000000000000000AA',
  secret: '1x0000000000000000000000000000000AA',
}
const TURNSTILE_REFUSE = {
  sitekey: '2x00000000000000000000AB',
  secret: '2x0000000000000000000000000000000AA',
}
const varsDev = (t: typeof TURNSTILE_VALIDE) =>
  [
    ['TURNSTILE_SITEKEY', t.sitekey],
    ['TURNSTILE_SECRET', t.secret],
    ['TURNSTILE_HOTE', 'example.com'],
    ['SEL_ADRESSES', 'sel-de-parcours'],
  ].flatMap(([nom, valeur]) => ['--var', `${nom}:${valeur}`])

async function attendrePret(processus: ChildProcess): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let journal = ''
    const delai = setTimeout(
      () => reject(new Error(`wrangler dev n’a pas démarré :\n${journal}`)),
      90_000,
    )
    const lire = (morceau: Buffer) => {
      journal += morceau.toString()
      if (journal.includes('Ready on')) {
        clearTimeout(delai)
        resolve()
      }
    }
    processus.stdout?.on('data', lire)
    processus.stderr?.on('data', lire)
    processus.on('exit', (code) => reject(new Error(`wrangler dev arrêté (${code}) :\n${journal}`)))
  })
}

async function appeler(methode: string, chemin: string, jeton?: string, corps?: unknown) {
  const reponse = await fetch(`${API}${chemin}`, {
    method: methode,
    headers: {
      'X-Turnstile': 'jeton-de-parcours',
      ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      ...(corps === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
  })
  const texte = await reponse.text()
  return { statut: reponse.status, json: texte ? JSON.parse(texte) : null }
}

describe.skipIf(!process.env.PARCOURS_LOCAL)('wrangler dev : site et API', () => {
  beforeAll(async () => {
    serveur = spawn(
      'npx',
      [
        'wrangler',
        'dev',
        '--local',
        '--ip',
        '127.0.0.1',
        '--port',
        `${PORT}`,
        ...varsDev(TURNSTILE_VALIDE),
      ],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    await attendrePret(serveur)
  }, 120_000)

  afterAll(() => {
    serveur?.kill('SIGTERM')
  })

  it('sert les pages et leurs en-têtes comme config/_headers le décrit', async () => {
    const regles = lireEnTetes()
    for (const chemin of ['/secretsanta/', '/secretsanta/en/']) {
      const reponse = await fetch(`${RACINE}${chemin}`)
      expect(reponse.status).toBe(200)
      expect(await reponse.text()).toContain('<html')
      for (const [nom, valeur] of Object.entries(enTetesDe(regles, chemin))) {
        expect(reponse.headers.get(nom), `${chemin} ${nom}`).toBe(valeur)
      }
      expect(reponse.headers.get('content-security-policy')).toContain(
        "connect-src 'self' https://challenges.cloudflare.com",
      )
    }
  })

  it('les routes des bots répondent 503 tant que leurs secrets ne sont pas posés', async () => {
    for (const chemin of ['telegram', 'discord']) {
      const r = await fetch(`${API}/${chemin}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      expect(r.status, chemin).toBe(503)
      expect(await r.json()).toEqual({ erreur: 'bot-non-configure' })
    }
  })

  it('laisse les assets au site, et l’API au Worker', async () => {
    const inconnu = await fetch(`${RACINE}/secretsanta/page-qui-n-existe-pas`)
    expect(inconnu.status).toBe(404)
    expect((await inconnu.text()).includes('{"erreur"')).toBe(false)
    const api = await fetch(`${API}/nimporte`)
    expect(api.status).toBe(404)
    expect(await api.json()).toEqual({ erreur: 'introuvable' })
  })

  it('crée, inscrit quatre personnes, tire, lit sa cible et échange un message', async () => {
    const kg = await genererCleGroupe()
    const creation = await appeler('POST', '/groupes', undefined, {
      evenement: await chiffrerChamp(kg, 'evenement', '{"lieu":"Chez Maman"}'),
      reglages: { messagerie: true, maxParticipants: 10 },
    })
    expect(creation.statut).toBe(201)
    const { id, jetonOrganisateur } = creation.json

    const noms = ['Alice', 'Bastien', 'Chloé', 'David']
    const membres = []
    for (const nom of noms) {
      const paire = await genererPaireMessagerie()
      const r = await appeler('POST', `/groupes/${id}/participants`, undefined, {
        prenom: await chiffrerChamp(kg, 'prenom', nom),
        idee: await chiffrerChamp(kg, 'idee', `Idée de ${nom}`),
        clePublique: paire.publique,
      })
      expect(r.statut).toBe(201)
      membres.push({ nom, id: r.json.participant as string, jeton: r.json.jeton as string, paire })
    }

    const tirage = await appeler('POST', `/groupes/${id}/tirage`, jetonOrganisateur)
    expect(tirage).toEqual({ statut: 200, json: { tire: true } })

    const etat = await appeler('GET', `/groupes/${id}`, membres[0]?.jeton)
    expect(etat.json.inscrits).toBe(4)
    const prenoms = new Map<string, string>()
    for (const p of etat.json.participants) {
      prenoms.set(p.id, (await dechiffrerChamp(kg, 'prenom', p.prenom)) ?? '?')
    }

    const cibles = new Map<string, string>()
    for (const m of membres) {
      const r = await appeler('GET', `/groupes/${id}/moi/cible`, m.jeton)
      expect(r.statut).toBe(200)
      expect(r.json.cible).not.toBe(m.id)
      expect(noms).toContain(prenoms.get(r.json.cible))
      cibles.set(m.id, r.json.cible)
    }
    expect(new Set(cibles.values()).size).toBe(4)

    const santa = membres[0]!
    const cible = membres.find((m) => m.id === cibles.get(santa.id))!
    const ephemere = await genererPaireMessagerie()
    const cleSanta = await deriverCleMessagerie(ephemere.privee, cible.paire.publique)
    const envoi = await appeler('POST', `/groupes/${id}/messages`, santa.jeton, {
      fil: 'donne',
      cleSanta: ephemere.publique,
      contenu: await chiffrerMessage(cleSanta, 'santa', 'Quelle taille de gants ?'),
    })
    expect(envoi.statut).toBe(201)

    const recu = await appeler('GET', `/groupes/${id}/messages?fil=recu`, cible.jeton)
    const cleCible = await deriverCleMessagerie(cible.paire.privee, recu.json.cleSanta)
    expect(await dechiffrerMessage(cleCible, 'santa', recu.json.messages[0].contenu)).toBe(
      'Quelle taille de gants ?',
    )
    const reponse = await appeler('POST', `/groupes/${id}/messages`, cible.jeton, {
      fil: 'recu',
      contenu: await chiffrerMessage(cleCible, 'cible', 'Du M, merci !'),
    })
    expect(reponse.statut).toBe(201)

    const lu = await appeler('GET', `/groupes/${id}/messages?fil=donne`, santa.jeton)
    expect(await dechiffrerMessage(cleSanta, 'cible', lu.json.messages[1].contenu)).toBe(
      'Du M, merci !',
    )

    expect((await appeler('DELETE', `/groupes/${id}`, jetonOrganisateur)).statut).toBe(204)
    expect((await appeler('GET', `/groupes/${id}`, santa.jeton)).statut).toBe(404)
  })

  it('publie un tirage de liens courts, lit une mission, déchiffre avec la clé, supprime', async () => {
    const mission = { de: 'Alice', pour: 'Bastien', lieu: 'Chez Maman' }
    const a = await chiffrerMissionCourte(mission)
    const b = await chiffrerMissionCourte({ ...mission, de: 'Bastien', pour: 'Alice' })
    const publie = await appeler('POST', '/tirages', undefined, {
      missions: [a.donnees, b.donnees],
    })
    expect(publie.statut).toBe(201)
    const { id, jetonSuppression } = publie.json
    expect(id).toMatch(/^[\w-]{8}$/)

    const lu = await appeler('GET', `/tirages/${id}/1`)
    expect(lu.statut).toBe(200)
    expect(await dechiffrerMissionCourte(b.cle, lu.json.mission)).toMatchObject({ de: 'Bastien' })
    // Le texte du rang 1 ne s'ouvre pas avec la clé du rang 0.
    expect(await dechiffrerMissionCourte(a.cle, lu.json.mission)).toBeNull()

    expect((await appeler('DELETE', `/tirages/${id}`, jetonSuppression)).statut).toBe(204)
    expect((await appeler('GET', `/tirages/${id}/1`)).statut).toBe(404)
  })
})

describe.skipIf(!process.env.PARCOURS_LOCAL)('wrangler dev : Turnstile refuse', () => {
  const PORT_REFUS = PORT + 1
  let refus: ChildProcess | undefined

  beforeAll(async () => {
    refus = spawn(
      'npx',
      [
        'wrangler',
        'dev',
        '--local',
        '--ip',
        '127.0.0.1',
        '--port',
        `${PORT_REFUS}`,
        ...varsDev(TURNSTILE_REFUSE),
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    await attendrePret(refus)
  }, 120_000)

  afterAll(() => {
    refus?.kill('SIGTERM')
  })

  it('avec la paire « toujours refusée » : création et publication en 403, clé publique de test servie', async () => {
    const base = `http://127.0.0.1:${PORT_REFUS}/secretsanta/api`
    const kg = await genererCleGroupe()
    const post = (chemin: string, corps: unknown) =>
      fetch(`${base}${chemin}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Turnstile': 'jeton-de-parcours' },
        body: JSON.stringify(corps),
      })
    const creation = await post('/groupes', {
      evenement: await chiffrerChamp(kg, 'evenement', '{}'),
      reglages: { messagerie: true, maxParticipants: 5 },
    })
    expect(creation.status).toBe(403)
    expect(await creation.json()).toEqual({ erreur: 'verification-echouee' })
    expect((await post('/tirages', { missions: ['x'.repeat(40)] })).status).toBe(403)
    const config = await (await fetch(`${base}/config`)).json()
    expect(config).toMatchObject({ turnstile: TURNSTILE_REFUSE.sitekey })
    // Bots non créés : variables vides, rien à montrer.
    expect(config).toMatchObject({ telegram: null, discord: null })
  })
})
