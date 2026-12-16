import {
  chiffrerMissionCourte,
  dechiffrerMissionCourte,
  rechiffrerMissionCourte,
} from '../../src/crypto/lienChiffre'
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
import {
  echeanceServeur,
  fragmentCourt,
  lireFragmentCourt,
  type LienCourt,
} from '../../src/features/commun/liensCourts'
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
  /** Chaque couple s'exclut dans les deux sens. `{ a, b }`, ou l'ancienne forme `[a, b]`. */
  couples?: readonly Couple[] | undefined
}

/** La forme publiée est `{ a, b }` ; `[a, b]` (première version du MCP) reste acceptée. */
export type Couple = { a: string; b: string } | readonly string[]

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
  /** Vrai si l'effacement suit la date de l'événement (sinon, la création). */
  avecDate: boolean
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
  for (const couple of entrees.couples ?? []) {
    const [a, b] = 'a' in couple ? [couple.a, couple.b] : couple
    // Le schéma garantit deux prénoms ; on ne s'y fie pas pour autant.
    if (a === undefined || b === undefined) throw new ErreurOutil(textesDe(langue).prenomVide)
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
  const vus = new Set<string>()
  for (const [nom, texte] of Object.entries(entrees.idees ?? {})) {
    // Refus plutôt qu'oubli silencieux : une idée mal attribuée finirait chez la mauvaise personne.
    const connu = noms.find((n) => cleNom(n) === cleNom(nom))
    if (connu === undefined) throw new ErreurOutil(textesDe(langue).ideeInconnue(nettoyerNom(nom)))
    if (vus.has(connu)) throw new ErreurOutil(textesDe(langue).ideeEnDouble(connu))
    vus.add(connu)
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
    avecDate: date !== null,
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

export interface EntreesAjout {
  id: string
  jeton: string
  /** Liens de participants de ce tirage : au moins celui du donneur, tous pour le contrôle des doublons. */
  liens: readonly string[]
  nouveau: string
  /** Celui qui cède sa cible au nouveau ; absent : tiré au hasard parmi `liens`. */
  donneur?: string | undefined
  /** Idée de cadeau pour le nouveau, lue par son donneur. */
  idee?: string | undefined
  langue?: Langue | undefined
}

export interface SortieAjout {
  participant: string
  lien: string
  /** Seulement s'il a été choisi : au hasard, il n'est jamais nommé. */
  donneur?: string
}

/**
 * Quelqu'un arrive après le tirage : A → B devient A → Nouveau → B, comme sur le site.
 * Le Durable Object ne connaît aucun prénom : c'est le lien de A qui porte sa clé. Le Worker lit
 * le texte chiffré de chaque lien donné, le déchiffre le temps de l'appel (prénoms et paires,
 * comme pour create_draw), rechiffre la mission de A avec la même clé (son adresse ne change pas)
 * et range celle du nouveau au rang suivant. Le jeton est vérifié par le Durable Object.
 */
export async function ajouterAuTirage(env: Env, entrees: EntreesAjout): Promise<SortieAjout> {
  const langue = entrees.langue ?? 'fr'
  const t = textesDe(langue)
  const nom = nettoyerNom(entrees.nouveau)
  if (nom === '') throw new ErreurOutil(t.prenomVide)

  // Chaque lien, une fois : son rang, sa clé.
  const courts = new Map<number, LienCourt>()
  for (const brut of entrees.liens) {
    let court: LienCourt | null = null
    try {
      court = lireFragmentCourt(new URL(brut).hash.slice(1))
    } catch {
      court = null
    }
    if (court === null) throw new ErreurOutil(t.lienIllisible(brut))
    if (court.id !== entrees.id) throw new ErreurOutil(t.lienAutreTirage)
    courts.set(court.rang, court)
  }

  const tirage = env.TIRAGES.getByName(entrees.id)
  const lus: { court: LienCourt; mission: Mission }[] = []
  for (const court of courts.values()) {
    const r = await tirage.lire(court.rang)
    if (!r.ok) throw new ErreurOutil(t.tirageEfface)
    const mission = await dechiffrerMissionCourte(court.cle, r.mission)
    if (mission === null)
      throw new ErreurOutil(t.lienIllisible(adresseSite(env, fragmentCourt(court), langue)))
    lus.push({ court, mission })
  }

  // Chaque personne est la cible de quelqu'un : avec tous les liens, on connaît tout le monde.
  const connus = lus.flatMap(({ mission }) => [mission.de ?? '', mission.pour])
  const existant = connus.find((n) => cleNom(n) === cleNom(nom))
  if (existant !== undefined) throw new ErreurOutil(t.dejaDansLeTirage(existant))

  let choisi: { court: LienCourt; mission: Mission } | undefined
  if (entrees.donneur !== undefined && nettoyerNom(entrees.donneur) !== '') {
    const voulu = entrees.donneur
    choisi = lus.find(({ mission }) => cleNom(mission.de ?? '') === cleNom(voulu))
    if (choisi === undefined) throw new ErreurOutil(t.donneurAbsent(nettoyerNom(voulu)))
  } else {
    choisi = lus[hasardCrypto(lus.length)]
  }
  if (choisi === undefined) throw new ErreurOutil(t.lienIllisible(''))

  const { court: lienA, mission: ancienne } = choisi
  const evenement: Partial<Evenement> = {}
  for (const champ of ['date', 'lieu', 'budget', 'notes'] as const) {
    const valeur = ancienne[champ]
    if (valeur !== undefined) evenement[champ] = valeur
  }
  const idee = nettoyerEnvie(entrees.idee ?? '')
  const missionA: Mission = {
    ...(ancienne.de !== undefined && { de: ancienne.de }),
    pour: nom,
    ...evenement,
    ...(idee && { envie: idee }),
    changee: true,
  }
  // L'idée que A avait pour sa cible passe au nouveau, avec la cible.
  const missionNouveau: Mission = {
    de: nom,
    pour: ancienne.pour,
    ...evenement,
    ...(ancienne.envie && { envie: ancienne.envie }),
  }
  const remplace = await rechiffrerMissionCourte(missionA, lienA.cle)
  const neuf = await chiffrerMissionCourte(missionNouveau)
  const r = await tirage.ajouter(
    await empreinteJeton(entrees.jeton),
    lienA.rang,
    remplace,
    neuf.donnees,
  )
  if (!r.ok) {
    if (r.code === 'jeton') throw new ErreurOutil(t.jetonRefuse)
    if (r.code === 'complet') throw new ErreurOutil(t.tirageComplet)
    if (r.code === 'introuvable') throw new ErreurOutil(t.tirageEfface)
    throw new Error('ajout-impossible')
  }
  return {
    participant: nom,
    lien: adresseSite(env, fragmentCourt({ id: entrees.id, rang: r.rang, cle: neuf.cle }), langue),
    ...(entrees.donneur !== undefined &&
      nettoyerNom(entrees.donneur) !== '' &&
      ancienne.de !== undefined && { donneur: ancienne.de }),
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
