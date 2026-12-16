import { estMission, type Mission } from '../domain/evenement'
import { depuisBase64Url, versBase64Url } from './base64url'

/**
 * Deux formes de lien, un seul chiffrement : AES-GCM 128 bits par WebCrypto, une clé neuve
 * par lien, le chiffrement authentifié rejette tout texte modifié. Seul le contexte
 * authentifié (AAD) change, donc un texte d'une forme ne se déchiffre pas dans l'autre.
 *
 * - Lien long `1.<clé>.<vecteur + chiffré>` : tout dans le fragment (après #), que le
 *   navigateur n'envoie jamais au serveur. Marche sans serveur.
 * - Lien court : la clé reste dans le fragment, le texte chiffré (vecteur + chiffré) est gardé
 *   par le serveur. Le clair est rempli à des paliers fixes pour que le serveur ne lise pas la
 *   longueur des prénoms dans la taille des textes.
 */
const VERSION = '1'
const ALGO = 'AES-GCM'
const TAILLE_CLE = 16
const TAILLE_VECTEUR = 12
const TAILLE_ETIQUETTE = 16
const CONTEXTE_LONG = new TextEncoder().encode('secret-santa/lien/v1')
const CONTEXTE_COURT = new TextEncoder().encode('secret-santa/lien-court/v2')
/** Paliers du clair d'un lien court. Au-delà du dernier, la taille réelle (jamais atteinte en usage normal). */
const PALIERS = [256, 512, 1024, 2048, 4096]

/**
 * Le clair d'une mission : son JSON, complété d'espaces jusqu'au palier. Les espaces en fin de
 * JSON sont ignorés par JSON.parse : le déchiffrement n'a rien à défaire, et un texte non rempli
 * (liens « #1. » déjà envoyés) reste lisible.
 */
function clairDe(mission: Mission, remplir: boolean): Uint8Array<ArrayBuffer> {
  const json = new TextEncoder().encode(JSON.stringify(mission))
  const palier = remplir ? PALIERS.find((p) => p >= json.length) : undefined
  if (palier === undefined) return json
  const rempli = new Uint8Array(palier).fill(0x20)
  rempli.set(json)
  return rempli
}

async function chiffrer(
  mission: Mission,
  contexte: Uint8Array<ArrayBuffer>,
  remplir: boolean,
): Promise<{ cle: string; donnees: string }> {
  const cle = (await crypto.subtle.generateKey({ name: ALGO, length: TAILLE_CLE * 8 }, true, [
    'encrypt',
  ])) as CryptoKey
  const cleBrute = new Uint8Array((await crypto.subtle.exportKey('raw', cle)) as ArrayBuffer)
  return {
    cle: versBase64Url(cleBrute),
    donnees: await chiffrerAvec(cle, mission, contexte, remplir),
  }
}

/** Chiffre avec une clé donnée et un vecteur neuf : vecteur + texte chiffré, en base64url. */
async function chiffrerAvec(
  cle: CryptoKey,
  mission: Mission,
  contexte: Uint8Array<ArrayBuffer>,
  remplir: boolean,
): Promise<string> {
  const vecteur = crypto.getRandomValues(new Uint8Array(TAILLE_VECTEUR))
  const chiffre = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: ALGO, iv: vecteur, additionalData: contexte },
      cle,
      clairDe(mission, remplir),
    ),
  )
  const donnees = new Uint8Array(vecteur.length + chiffre.length)
  donnees.set(vecteur)
  donnees.set(chiffre, vecteur.length)
  return versBase64Url(donnees)
}

/** null pour tout texte illisible : clé fausse, contexte autre, contenu modifié ou tronqué. */
async function dechiffrer(
  cleTexte: string,
  donneesTexte: string,
  contexte: Uint8Array<ArrayBuffer>,
): Promise<Mission | null> {
  const cleBrute = depuisBase64Url(cleTexte)
  const donnees = depuisBase64Url(donneesTexte)
  if (cleBrute?.length !== TAILLE_CLE) return null
  if (!donnees || donnees.length < TAILLE_VECTEUR + TAILLE_ETIQUETTE) return null
  try {
    const cle = await crypto.subtle.importKey('raw', cleBrute, ALGO, false, ['decrypt'])
    const clair = await crypto.subtle.decrypt(
      { name: ALGO, iv: donnees.slice(0, TAILLE_VECTEUR), additionalData: contexte },
      cle,
      donnees.slice(TAILLE_VECTEUR),
    )
    // `ignoreBOM` : exigé par les types du projet Worker, qui ne le laissent pas facultatif (défaut inchangé).
    const valeur: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(clair),
    )
    return estMission(valeur) ? valeur : null
  } catch {
    return null
  }
}

// ---------- Lien long « #1. » : tout dans le fragment ----------

export async function chiffrerMission(mission: Mission): Promise<string> {
  const { cle, donnees } = await chiffrer(mission, CONTEXTE_LONG, false)
  return `${VERSION}.${cle}.${donnees}`
}

/** null pour tout lien illisible : format inconnu, clé fausse, contenu modifié. */
export async function dechiffrerMission(fragment: string): Promise<Mission | null> {
  const [version, cleTexte, donneesTexte, ...reste] = fragment.split('.')
  if (version !== VERSION || reste.length > 0 || !cleTexte || !donneesTexte) return null
  return dechiffrer(cleTexte, donneesTexte, CONTEXTE_LONG)
}

// ---------- Lien court « #2. » : la clé dans le fragment, le texte chez le serveur ----------

export function chiffrerMissionCourte(mission: Mission): Promise<{ cle: string; donnees: string }> {
  return chiffrer(mission, CONTEXTE_COURT, true)
}

/**
 * Une nouvelle mission pour un lien court qui existe déjà : même clé (celle lue dans le lien),
 * vecteur neuf, donc le lien ne change pas. Lève si la clé est illisible.
 */
export async function rechiffrerMissionCourte(mission: Mission, cleTexte: string): Promise<string> {
  const cleBrute = depuisBase64Url(cleTexte)
  if (cleBrute?.length !== TAILLE_CLE) throw new Error('Clé de lien illisible')
  const cle = await crypto.subtle.importKey('raw', cleBrute, ALGO, false, ['encrypt'])
  return chiffrerAvec(cle, mission, CONTEXTE_COURT, true)
}

export function dechiffrerMissionCourte(
  cleTexte: string,
  donneesTexte: string,
): Promise<Mission | null> {
  return dechiffrer(cleTexte, donneesTexte, CONTEXTE_COURT)
}
