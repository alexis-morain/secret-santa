import { estMission, type Mission } from '../domain/evenement'
import { depuisBase64Url, versBase64Url } from './base64url'

/**
 * Lien chiffré : `1.<clé>.<vecteur + texte chiffré>`, placé dans le fragment
 * de l'URL (après #), que le navigateur n'envoie jamais au serveur.
 * AES-GCM 128 bits par WebCrypto, une clé neuve par lien. Le chiffrement
 * authentifié rejette tout lien modifié.
 */
const VERSION = '1'
const ALGO = 'AES-GCM'
const TAILLE_CLE = 16
const TAILLE_VECTEUR = 12
const TAILLE_ETIQUETTE = 16
const CONTEXTE = new TextEncoder().encode('secret-santa/lien/v1')

export async function chiffrerMission(mission: Mission): Promise<string> {
  const cle = await crypto.subtle.generateKey({ name: ALGO, length: TAILLE_CLE * 8 }, true, [
    'encrypt',
  ])
  const vecteur = crypto.getRandomValues(new Uint8Array(TAILLE_VECTEUR))
  const clair = new TextEncoder().encode(JSON.stringify(mission))
  const chiffre = new Uint8Array(
    await crypto.subtle.encrypt({ name: ALGO, iv: vecteur, additionalData: CONTEXTE }, cle, clair),
  )
  const cleBrute = new Uint8Array(await crypto.subtle.exportKey('raw', cle))
  const donnees = new Uint8Array(vecteur.length + chiffre.length)
  donnees.set(vecteur)
  donnees.set(chiffre, vecteur.length)
  return `${VERSION}.${versBase64Url(cleBrute)}.${versBase64Url(donnees)}`
}

/** null pour tout lien illisible : format inconnu, clé fausse, contenu modifié. */
export async function dechiffrerMission(fragment: string): Promise<Mission | null> {
  const [version, cleTexte, donneesTexte, ...reste] = fragment.split('.')
  if (version !== VERSION || reste.length > 0 || !cleTexte || !donneesTexte) return null
  const cleBrute = depuisBase64Url(cleTexte)
  const donnees = depuisBase64Url(donneesTexte)
  if (cleBrute?.length !== TAILLE_CLE) return null
  if (!donnees || donnees.length < TAILLE_VECTEUR + TAILLE_ETIQUETTE) return null

  try {
    const cle = await crypto.subtle.importKey('raw', cleBrute, ALGO, false, ['decrypt'])
    const clair = await crypto.subtle.decrypt(
      { name: ALGO, iv: donnees.slice(0, TAILLE_VECTEUR), additionalData: CONTEXTE },
      cle,
      donnees.slice(TAILLE_VECTEUR),
    )
    const valeur: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(clair))
    return estMission(valeur) ? valeur : null
  } catch {
    return null
  }
}
