import { cleNom } from '../domain/noms'
import type { Exclusion, Paire } from '../domain/tirage'
import { versBase64Url } from './base64url'

/** Les paires d'un tirage passé, gardées sous forme d'empreintes SHA-256 salées. */
export interface TiragePasse {
  /** Date du tirage (AAAA-MM-JJ), pour l'afficher. */
  date: string
  sel: string
  empreintes: string[]
}

export function nouveauSel(): string {
  return versBase64Url(crypto.getRandomValues(new Uint8Array(16)))
}

async function empreinte(sel: string, de: string, pour: string): Promise<string> {
  const texte = new TextEncoder().encode(`${sel}\u0000${cleNom(de)}\u0000${cleNom(pour)}`)
  const octets = new Uint8Array(await crypto.subtle.digest('SHA-256', texte))
  return Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('')
}

/**
 * Empreintes des paires d'un tirage. Elles évitent de lire « qui a offert à qui »
 * d'un coup d'œil dans le fichier ; avec la liste des prénoms, on peut toutefois
 * les retrouver en essayant toutes les paires. Ce n'est pas un secret fort.
 */
export async function empreintesDesPaires(
  paires: readonly Paire[],
  sel: string,
): Promise<string[]> {
  return Promise.all(paires.map((p) => empreinte(sel, p.de, p.pour)))
}

/** Les paires d'un tirage passé qui concernent les participants de cette année, en exclusions. */
export async function exclusionsDepuisEmpreintes(
  participants: readonly string[],
  passe: TiragePasse,
): Promise<Exclusion[]> {
  const connues = new Set(passe.empreintes)
  const candidates = participants.flatMap((de) =>
    participants.filter((pour) => cleNom(de) !== cleNom(pour)).map((pour) => ({ de, pour })),
  )
  const empreintes = await Promise.all(candidates.map((p) => empreinte(passe.sel, p.de, p.pour)))
  return candidates.filter((_, i) => connues.has(empreintes[i] ?? ''))
}
