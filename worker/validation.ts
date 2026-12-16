import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { depuisBase64Url } from '../src/crypto/base64url'

/** Bornes du serveur : rien n'entre sans limite. */
export const BORNES = {
  corpsOctets: 16 * 1024,
  participantsMax: 50,
  /** n × (n - 1) pour 50 participants. */
  exclusionsMax: 2450,
  messagesParFil: 200,
  chaineEvenement: 6000,
  chainePrenom: 400,
  chaineIdee: 3000,
  chaineMessage: 3000,
  /** Un champ chiffré fait au moins vecteur (12) + étiquette (16) octets. */
  octetsChiffreMin: 28,
  joursAvantEvenementMax: 800,
  /** Liens courts : jusqu'à 100 missions de 4 Ko de clair rempli, soit 4124 octets chiffrés (5499 caractères en base64url). */
  missionsMax: 100,
  /** Places ajoutables après le tirage (une par retardataire) : le rang reste sous 1296, deux caractères en base 36. */
  missionsTardivesMax: 10,
  chaineMission: 5499,
  corpsTiragesOctets: 600 * 1024,
} as const

export class ErreurHttp extends Error {
  constructor(
    readonly statut: ContentfulStatusCode,
    readonly code: string,
    readonly detail?: Record<string, string>,
  ) {
    super(code)
  }
}

const refuser = (code = 'requete-invalide'): never => {
  throw new ErreurHttp(400, code)
}

export const IDENTIFIANT_GROUPE = /^[A-Za-z0-9_-]{22}$/
export const IDENTIFIANT_TIRAGE = /^[A-Za-z0-9_-]{8}$/
export const RANG_TIRAGE = /^[0-9a-z]{1,2}$/
export const IDENTIFIANT_PARTICIPANT = /^[0-9a-f]{24}$/
const JETON = /^Bearer ([A-Za-z0-9_-]{43})$/

export function jetonDe(c: Context): string | null {
  return JETON.exec(c.req.header('Authorization') ?? '')?.[1] ?? null
}

/** Corps JSON : type annoncé, JSON valide, objet simple. La taille est bornée en amont. */
export async function lireObjet(c: Context): Promise<Record<string, unknown>> {
  if (!(c.req.header('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
    throw new ErreurHttp(415, 'type-non-supporte')
  }
  let valeur: unknown
  try {
    valeur = JSON.parse(await c.req.text())
  } catch (e) {
    if (e instanceof ErreurHttp) throw e
    return refuser('json-invalide')
  }
  return objet(valeur)
}

export function objet(valeur: unknown): Record<string, unknown> {
  if (typeof valeur !== 'object' || valeur === null || Array.isArray(valeur)) return refuser()
  return valeur as Record<string, unknown>
}

/** Rejette les clés inconnues : un champ en trop est une erreur, pas un détail ignoré. */
export function cles(
  o: Record<string, unknown>,
  obligatoires: readonly string[],
  facultatives: readonly string[] = [],
): void {
  for (const cle of Object.keys(o)) {
    if (!obligatoires.includes(cle) && !facultatives.includes(cle)) refuser()
  }
  for (const cle of obligatoires) if (!(cle in o)) refuser()
}

/** Octets chiffrés (vecteur + texte + étiquette) en base64url, de taille bornée. */
export function champChiffre(valeur: unknown, longueurMax: number): string {
  if (typeof valeur !== 'string' || valeur.length > longueurMax) return refuser()
  const octets = depuisBase64Url(valeur)
  if (!octets || octets.length < BORNES.octetsChiffreMin) return refuser()
  return valeur
}

/** Clé publique ECDH P-256 brute : 65 octets, premier octet 0x04 (point non compressé). */
export function clePublique(valeur: unknown): string {
  if (typeof valeur !== 'string' || valeur.length !== 87) return refuser()
  const octets = depuisBase64Url(valeur)
  if (octets?.length !== 65 || octets[0] !== 4) return refuser()
  return valeur
}

export function booleen(valeur: unknown): boolean {
  return typeof valeur === 'boolean' ? valeur : refuser()
}

export function entier(valeur: unknown, min: number, max: number): number {
  if (typeof valeur !== 'number' || !Number.isInteger(valeur) || valeur < min || valeur > max) {
    return refuser()
  }
  return valeur
}

/** Un jeton de participant présenté dans un corps de requête (même forme que dans l'en-tête). */
export function jetonParticipant(valeur: unknown): string {
  return typeof valeur === 'string' && /^[A-Za-z0-9_-]{43}$/.test(valeur) ? valeur : refuser()
}

export function identifiantParticipant(valeur: unknown): string {
  return typeof valeur === 'string' && IDENTIFIANT_PARTICIPANT.test(valeur) ? valeur : refuser()
}

/** « AAAA-MM-JJ », jour réel, ni terminé depuis plus d'un jour ni lointain. */
export function dateEvenement(valeur: unknown, maintenant: number): string {
  if (typeof valeur !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return refuser()
  const debut = Date.parse(`${valeur}T00:00:00Z`)
  if (Number.isNaN(debut) || new Date(debut).toISOString().slice(0, 10) !== valeur) return refuser()
  const JOUR = 86_400_000
  if (debut + JOUR <= maintenant - JOUR) return refuser()
  if (debut > maintenant + BORNES.joursAvantEvenementMax * JOUR) return refuser()
  return valeur
}

/**
 * Une adresse mail : une seule, sans espace ni saut de ligne (pas d'injection d'en-têtes),
 * de 254 caractères au plus. Rien de plus fin : le serveur de Resend et le destinataire tranchent.
 */
export function adresseMail(valeur: unknown): string {
  if (typeof valeur !== 'string' || valeur.length > 254) return refuser()
  if (!/^[^\s@<>"',;:\\()[\]]+@[^\s@<>"',;:\\()[\]]+\.[^\s@<>"',;:\\()[\]]+$/.test(valeur))
    return refuser()
  return valeur
}

export function langueMail(valeur: unknown): 'fr' | 'en' {
  return valeur === 'fr' || valeur === 'en' ? valeur : refuser()
}

/** Le prénom de l'inscrit pour le seul mail de confirmation : du texte court, jamais gardé. */
export function prenomPourMail(valeur: unknown): string {
  if (typeof valeur !== 'string' || valeur.length > 80) return refuser()
  return valeur
}
