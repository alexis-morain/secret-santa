import { chiffrerMissionCourte } from '../../src/crypto/lienChiffre'
import {
  chiffrerChamp,
  empreinteJeton,
  exporterCleGroupe,
  genererCleGroupe,
  genererJeton,
} from '../../src/crypto/groupe'
import { versBase64Url } from '../../src/crypto/base64url'
import { nettoyerEnvie } from '../../src/domain/envies'
import type { Evenement, Mission } from '../../src/domain/evenement'
import { hasardCrypto, melanger } from '../../src/domain/hasard'
import { cleNom, nettoyerNom } from '../../src/domain/noms'
import { tirer, verifierFaisable, type Exclusion } from '../../src/domain/tirage'
import { echeanceServeur, fragmentCourt } from '../../src/features/commun/liensCourts'
import { ErreurHttp, BORNES, dateEvenement } from '../validation'
import { textesDe, type Langue } from './textes'

/**
 * Ce que font les outils du MCP, sans le protocole : des entrées déjà typées (zod) vers des
 * résultats. Le Worker reçoit ici des prénoms en clair, le temps de l'appel : il tire, chiffre
 * chaque mission avec une clé neuve, publie les textes chiffrés dans le Durable Object `Tirage`
 * (comme le navigateur) et oublie le reste. Aucun prénom n'est écrit en base ni dans un journal.
 */

export type { Langue }

/**
 * Essais de permutation avant le repli par appariement. Le site en tente 200 000 dans le navigateur
 * de l'organisateur ; ici, c'est le CPU du Worker, ouvert à tous : 500 essais, puis le repli (toujours
 * valide). Les cas serrés sortent moins uniformes que sur le site, jamais invalides.
 */
export const ESSAIS_MAX = 500

/** Une erreur dite à celui qui appelle l'outil (jamais une panne : le LLM peut corriger et réessayer). */
export class ErreurOutil extends Error {}

export interface EntreesDonnees {
  participants: readonly string[]
  exclusions?: readonly Exclusion[] | undefined
  /** Chaque couple s'exclut dans les deux sens. */
  couples?: readonly (readonly [string, string])[] | undefined
}

export interface EntreesEvenement {
  date?: string | undefined
  lieu?: string | undefined
  budget?: string | undefined
  notes?: string | undefined
}

export interface EntreesTirage extends EntreesDonnees, EntreesEvenement {
  /** Idée de cadeau, par prénom de la personne qui la recevra. */
  idees?: Readonly<Record<string, string>> | undefined
  montrerPaires?: boolean | undefined
  langue?: Langue | undefined
}

export interface Lien {
  participant: string
  lien: string
}

export interface SortieTirage {
  liens: Lien[]
  /** Seulement si `montrer_paires` : qui offre à qui. */
  paires?: { de: string; pour: string }[]
  id: string
  jetonSuppression: string
  /** AAAA-MM-JJ : le serveur efface le tirage ce jour-là au plus tard. */
  effacementLe: string
}

/** Adresse d'un lien de participant ou d'organisateur sur le site, dans la langue demandée. */
export function adresseSite(env: Env, fragment: string, langue: Langue): string {
  const base = env.URL_PUBLIQUE.replace(/\/$/, '')
  return `${base}/${langue === 'en' ? 'en/' : ''}#${fragment}`
}

/** Prénoms nettoyés comme dans l'appli ; un nom vide est une erreur. Les doublons sont jugés par le moteur. */
function nomsPropres(participants: readonly string[], langue: Langue): string[] {
  const noms = participants.map(nettoyerNom)
  if (noms.some((n) => n === '')) {
    throw new ErreurOutil(textesDe(langue).prenomVide)
  }
  return noms
}

/** Les règles « de ne tire pas pour » : exclusions et couples, avec des noms qui doivent exister. */
function reglesDe(entrees: EntreesDonnees, noms: readonly string[], langue: Langue): Exclusion[] {
  const connus = new Map(noms.map((n) => [cleNom(n), n]))
  const trouver = (nom: string): string => {
    const connu = connus.get(cleNom(nom))
    if (connu === undefined) throw new ErreurOutil(textesDe(langue).inconnu(nom))
    return connu
  }
  const regles: Exclusion[] = []
  const sansSoi = (x: string, y: string) => {
    if (x === y) throw new ErreurOutil(textesDe(langue).soiMeme(x))
  }
  for (const { de, pour } of entrees.exclusions ?? []) {
    const [x, y] = [trouver(de), trouver(pour)]
    sansSoi(x, y)
    regles.push({ de: x, pour: y })
  }
  for (const [a, b] of entrees.couples ?? []) {
    const [x, y] = [trouver(a), trouver(b)]
    sansSoi(x, y)
    regles.push({ de: x, pour: y }, { de: y, pour: x })
  }
  return regles
}

function verifierTaille(noms: readonly string[], langue: Langue): void {
  if (noms.length > BORNES.missionsMax) throw new ErreurOutil(textesDe(langue).tropDeMonde)
}

/** Un tirage est-il possible ? Ne tire rien, ne garde rien. */
export function verifierTirage(
  entrees: EntreesDonnees,
  langue: Langue,
): { possible: true } | { possible: false; raison: string } {
  const noms = nomsPropres(entrees.participants, langue)
  verifierTaille(noms, langue)
  const echec = verifierFaisable(noms, reglesDe(entrees, noms, langue))
  return echec === null
    ? { possible: true }
    : { possible: false, raison: textesDe(langue).echec(echec) }
}

function evenementDe(entrees: EntreesEvenement, maintenant: number, langue: Langue): Evenement {
  let date = ''
  if (entrees.date !== undefined && entrees.date !== '') {
    try {
      date = dateEvenement(entrees.date, maintenant)
    } catch (e) {
      if (!(e instanceof ErreurHttp)) throw e
      throw new ErreurOutil(textesDe(langue).dateRefusee)
    }
  }
  return {
    date,
    lieu: entrees.lieu?.trim() ?? '',
    budget: entrees.budget?.trim() ?? '',
    notes: entrees.notes?.trim() ?? '',
  }
}

/** Tire, chiffre une mission par personne, publie les textes chiffrés et rend un lien par prénom. */
export async function creerTirage(
  env: Env,
  entrees: EntreesTirage,
  maintenant = Date.now(),
): Promise<SortieTirage> {
  const langue = entrees.langue ?? 'fr'
  const noms = nomsPropres(entrees.participants, langue)
  verifierTaille(noms, langue)
  const regles = reglesDe(entrees, noms, langue)
  const evenement = evenementDe(entrees, maintenant, langue)

  const idees = new Map<string, string>()
  for (const [nom, texte] of Object.entries(entrees.idees ?? {})) {
    const connu = noms.find((n) => cleNom(n) === cleNom(nom))
    if (connu === undefined) throw new ErreurOutil(textesDe(langue).inconnu(nom))
    const envie = nettoyerEnvie(texte)
    if (envie !== '') idees.set(connu, envie)
  }

  const resultat = tirer(noms, regles, hasardCrypto, { essaisMax: ESSAIS_MAX })
  if (!resultat.ok) throw new ErreurOutil(textesDe(langue).echec(resultat.echec))

  const courtes = await Promise.all(
    resultat.paires.map((paire) => {
      const envie = idees.get(paire.pour)
      const mission: Mission = { ...paire, ...evenement, ...(envie && { envie }) }
      return chiffrerMissionCourte(mission)
    }),
  )
  // Le rang ne suit pas l'ordre de la liste : il ne dit rien de la place de chacun.
  const ordre = melanger(courtes.map((_, i) => i))
  const date = evenement.date === '' ? null : evenement.date
  const jeton = genererJeton()
  const empreinte = await empreinteJeton(jeton)
  const missions = ordre.map((i) => courtes[i]?.donnees ?? '')

  let id: string | null = null
  // 48 bits : une collision est refaite, comme pour la publication du navigateur.
  for (let essai = 0; essai < 3 && id === null; essai++) {
    const candidat = versBase64Url(crypto.getRandomValues(new Uint8Array(6)))
    const r = await env.TIRAGES.getByName(candidat).creer({
      empreinte,
      missions,
      dateEvenement: date,
    })
    if (r.ok) id = candidat
    else if (r.code !== 'existe') throw new Error('publication-impossible')
  }
  if (id === null) throw new Error('publication-impossible')
  const publie = id

  const liens = noms.map((participant, i) => ({
    participant,
    lien: adresseSite(
      env,
      fragmentCourt({ id: publie, rang: ordre.indexOf(i), cle: courtes[i]?.cle ?? '' }),
      langue,
    ),
  }))
  return {
    liens,
    ...(entrees.montrerPaires === true && { paires: resultat.paires }),
    id: publie,
    jetonSuppression: jeton,
    effacementLe: new Date(echeanceServeur(date ?? undefined, maintenant))
      .toISOString()
      .slice(0, 10),
  }
}

export interface EntreesGroupe extends EntreesEvenement {
  messagerie?: boolean | undefined
  maxParticipants?: number | undefined
  langue?: Langue | undefined
}

/**
 * Un groupe « chacun s'inscrit » : ce que fait le navigateur, fait ici. La clé du groupe n'existe
 * que le temps de l'appel ; elle ne se retrouve que dans les liens rendus.
 */
export async function creerGroupe(
  env: Env,
  entrees: EntreesGroupe,
  maintenant = Date.now(),
): Promise<{ invitation: string; organisateur: string; id: string }> {
  const langue = entrees.langue ?? 'fr'
  const evenement = evenementDe(entrees, maintenant, langue)
  const kg = await genererCleGroupe()
  const chiffre = await chiffrerChamp(kg, 'evenement', JSON.stringify(evenement))
  const cle = await exporterCleGroupe(kg)
  const id = versBase64Url(crypto.getRandomValues(new Uint8Array(16)))
  const jeton = genererJeton()
  const r = await env.GROUPES.getByName(id).creer({
    id,
    empreinteOrganisateur: await empreinteJeton(jeton),
    evenement: chiffre,
    dateEvenement: evenement.date === '' ? null : evenement.date,
    reglages: {
      messagerie: entrees.messagerie ?? true,
      maxParticipants: entrees.maxParticipants ?? 20,
    },
  })
  if (!r.ok) throw new Error('publication-impossible')
  return {
    id,
    invitation: adresseSite(env, `g.${id}.${cle}`, langue),
    organisateur: adresseSite(env, `o.${id}.${jeton}.${cle}`, langue),
  }
}

/**
 * Efface un tirage avec son jeton de suppression. Rend false s'il n'existait plus (déjà effacé ou
 * inconnu) : un second appel n'est pas une erreur. Un mauvais jeton, lui, est refusé.
 */
export async function supprimerTirage(
  env: Env,
  id: string,
  jeton: string,
  langue: Langue,
): Promise<boolean> {
  const r = await env.TIRAGES.getByName(id).effacer(await empreinteJeton(jeton))
  if (r.ok) return true
  if (r.code === 'jeton') throw new ErreurOutil(textesDe(langue).jetonRefuse)
  return false
}
