import { depuisBase64Url, versBase64Url } from './base64url'

/**
 * Cryptographie du mode « groupe » (navigateur et Worker, WebCrypto seul).
 *
 * - Clé de groupe `Kg` : AES-GCM 256, placée dans le fragment du lien
 *   d'invitation (après #), que le navigateur n'envoie jamais au serveur.
 *   Elle chiffre prénoms, idées et infos de l'événement.
 * - Jeton de participant : 32 octets aléatoires. Le serveur n'en garde que
 *   l'empreinte SHA-256.
 * - Messagerie Santa ↔ cible : ECDH P-256, HKDF, AES-GCM 256. Le serveur
 *   relaie des octets qu'il ne peut pas lire.
 *
 * Chaque usage a ses données associées (AAD) : un champ chiffré pour un usage
 * ne se déchiffre pas pour un autre, même avec la bonne clé.
 */

const ALGO = 'AES-GCM'
const TAILLE_CLE_GROUPE = 32
const TAILLE_VECTEUR = 12
const TAILLE_ETIQUETTE = 16
const TAILLE_JETON = 32
const COURBE = 'P-256'
const CONTEXTE_HKDF = new TextEncoder().encode('secret-santa/messagerie/v1')

export type UsageChamp = 'prenom' | 'idee' | 'evenement'
/** Qui écrit : le Santa (clé éphémère) ou sa cible (clé enregistrée à l'inscription). */
export type Emetteur = 'santa' | 'cible'

export interface PaireMessagerie {
  /** Clé publique brute (65 octets), base64url. */
  publique: string
  /** Clé privée PKCS#8, base64url. Ne quitte jamais le navigateur. */
  privee: string
}

const aad = (contexte: string) => new TextEncoder().encode(`secret-santa/groupe/v1/${contexte}`)

// ---------- Clé de groupe ----------

export async function genererCleGroupe(): Promise<CryptoKey> {
  const cle = await crypto.subtle.generateKey({ name: ALGO, length: TAILLE_CLE_GROUPE * 8 }, true, [
    'encrypt',
    'decrypt',
  ])
  return cle as CryptoKey
}

/** Fragment du lien d'invitation : 32 octets en base64url. */
export async function exporterCleGroupe(cle: CryptoKey): Promise<string> {
  return versBase64Url(await exporterOctets('raw', cle))
}

/** null pour tout fragment qui n'est pas une clé de groupe. */
export async function importerCleGroupe(fragment: string): Promise<CryptoKey | null> {
  const octets = depuisBase64Url(fragment)
  if (octets?.length !== TAILLE_CLE_GROUPE) return null
  return crypto.subtle.importKey('raw', octets, ALGO, true, ['encrypt', 'decrypt'])
}

// ---------- Champs chiffrés par Kg ----------

/** `vecteur + texte chiffré`, en base64url. */
export async function chiffrerChamp(
  cle: CryptoKey,
  usage: UsageChamp,
  texte: string,
): Promise<string> {
  return chiffrer(cle, aad(usage), texte)
}

/** null pour tout champ illisible : mauvaise clé, autre usage, contenu modifié. */
export async function dechiffrerChamp(
  cle: CryptoKey,
  usage: UsageChamp,
  chiffre: string,
): Promise<string | null> {
  return dechiffrer(cle, aad(usage), chiffre)
}

// ---------- Jeton de participant ----------

export function genererJeton(): string {
  return versBase64Url(crypto.getRandomValues(new Uint8Array(TAILLE_JETON)))
}

/** SHA-256 du jeton, en hexadécimal : tout ce que le serveur conserve. */
export async function empreinteJeton(jeton: string): Promise<string> {
  const condense = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(jeton))
  return [...new Uint8Array(condense)].map((o) => o.toString(16).padStart(2, '0')).join('')
}

// ---------- Messagerie ----------

export async function genererPaireMessagerie(): Promise<PaireMessagerie> {
  const paire = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: COURBE }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  return {
    publique: versBase64Url(await exporterOctets('raw', paire.publicKey)),
    privee: versBase64Url(await exporterOctets('pkcs8', paire.privateKey)),
  }
}

/**
 * Clé AES-GCM commune au Santa et à sa cible : ECDH puis HKDF-SHA-256.
 * Lève une erreur si une clé est mal formée.
 */
export async function deriverCleMessagerie(
  privee: string,
  publiqueAutre: string,
): Promise<CryptoKey> {
  const pkcs8 = depuisBase64Url(privee)
  const brute = depuisBase64Url(publiqueAutre)
  if (!pkcs8 || !brute) throw new Error('Clé de messagerie illisible')
  const miennePrivee = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8,
    { name: 'ECDH', namedCurve: COURBE },
    false,
    ['deriveBits'],
  )
  const autrePublique = await crypto.subtle.importKey(
    'raw',
    brute,
    { name: 'ECDH', namedCurve: COURBE },
    false,
    [],
  )
  // Variable intermédiaire : les types Workers appellent la propriété `$public`, le runtime `public`.
  const parametres = { name: 'ECDH', public: autrePublique }
  const secret = await crypto.subtle.deriveBits(parametres, miennePrivee, 256)
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: CONTEXTE_HKDF },
    base,
    { name: ALGO, length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export function chiffrerMessage(
  cle: CryptoKey,
  emetteur: Emetteur,
  texte: string,
): Promise<string> {
  return chiffrer(cle, aad(`message/${emetteur}`), texte)
}

/** null si le message n'est pas de cet émetteur, a été modifié ou vient d'un tiers. */
export function dechiffrerMessage(
  cle: CryptoKey,
  emetteur: Emetteur,
  chiffre: string,
): Promise<string | null> {
  return dechiffrer(cle, aad(`message/${emetteur}`), chiffre)
}

// ---------- Commun ----------

/** Les types Workers rendent `ArrayBuffer | JsonWebKey` : les formats raw et pkcs8 donnent des octets. */
async function exporterOctets(format: 'raw' | 'pkcs8', cle: CryptoKey): Promise<Uint8Array> {
  return new Uint8Array((await crypto.subtle.exportKey(format, cle)) as ArrayBuffer)
}

async function chiffrer(
  cle: CryptoKey,
  donneesAssociees: Uint8Array<ArrayBuffer>,
  texte: string,
): Promise<string> {
  const vecteur = crypto.getRandomValues(new Uint8Array(TAILLE_VECTEUR))
  const chiffre = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: ALGO, iv: vecteur, additionalData: donneesAssociees },
      cle,
      new TextEncoder().encode(texte),
    ),
  )
  const donnees = new Uint8Array(vecteur.length + chiffre.length)
  donnees.set(vecteur)
  donnees.set(chiffre, vecteur.length)
  return versBase64Url(donnees)
}

async function dechiffrer(
  cle: CryptoKey,
  donneesAssociees: Uint8Array<ArrayBuffer>,
  chiffre: string,
): Promise<string | null> {
  const donnees = depuisBase64Url(chiffre)
  if (!donnees || donnees.length < TAILLE_VECTEUR + TAILLE_ETIQUETTE) return null
  try {
    const clair = await crypto.subtle.decrypt(
      {
        name: ALGO,
        iv: donnees.slice(0, TAILLE_VECTEUR),
        additionalData: donneesAssociees,
      },
      cle,
      donnees.slice(TAILLE_VECTEUR),
    )
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(clair)
  } catch {
    return null
  }
}
