import type { Evenement } from '../../domain/evenement'
import { chiffrerChamp, dechiffrerChamp } from '../../crypto/groupe'
import type { Derniers, EtatBrut, Reglages } from './api'

/** L'état d'un groupe tel que ce navigateur le lit : champs chiffrés ouverts avec Kg. */
export interface Inscrit {
  id: string
  /** null : illisible (mauvaise clé de groupe). */
  prenom: string | null
  idee: string | null
  clePublique: string
}

export interface Vue {
  /** null : illisible. */
  evenement: Evenement | null
  dateEvenement: string | null
  reglages: Reglages
  tire: boolean
  /** Une place est ouverte après le tirage. */
  placeTardive: boolean
  inscrits: Inscrit[]
  moi: {
    id: string | null
    organisateur: boolean
    derniers: Derniers | null
    rappel: boolean
    rappelEnAttente: boolean
    changee: boolean
  }
}

export function chiffrerEvenement(kg: CryptoKey, evenement: Evenement): Promise<string> {
  return chiffrerChamp(kg, 'evenement', JSON.stringify(evenement))
}

async function lireEvenement(kg: CryptoKey, chiffre: string): Promise<Evenement | null> {
  const clair = await dechiffrerChamp(kg, 'evenement', chiffre)
  if (clair === null) return null
  try {
    const v = JSON.parse(clair) as Record<string, unknown>
    const champ = (c: string) => (typeof v[c] === 'string' ? v[c] : '')
    return {
      date: champ('date'),
      lieu: champ('lieu'),
      budget: champ('budget'),
      notes: champ('notes'),
    }
  } catch {
    return null
  }
}

export async function dechiffrerEtat(etat: EtatBrut, kg: CryptoKey): Promise<Vue> {
  const inscrits = await Promise.all(
    etat.participants.map(async (p) => ({
      id: p.id,
      prenom: await dechiffrerChamp(kg, 'prenom', p.prenom),
      idee: p.idee === null ? null : await dechiffrerChamp(kg, 'idee', p.idee),
      clePublique: p.clePublique,
    })),
  )
  return {
    evenement: await lireEvenement(kg, etat.evenement),
    dateEvenement: etat.dateEvenement,
    reglages: etat.reglages,
    tire: etat.tire,
    placeTardive: etat.placeTardive,
    inscrits,
    moi: etat.moi,
  }
}

/**
 * Un nom lisible par inscrit : deux « Zoé » deviennent « Zoé » et « Zoé (2) ».
 * `illisible` remplace un prénom qui n'a pas pu être déchiffré.
 */
export function etiquettes(
  inscrits: readonly { id: string; prenom: string | null }[],
  illisible: string,
): Map<string, string> {
  const vus = new Map<string, number>()
  const noms = new Map<string, string>()
  for (const { id, prenom } of inscrits) {
    const base = prenom ?? illisible
    const n = (vus.get(base) ?? 0) + 1
    vus.set(base, n)
    noms.set(id, n === 1 ? base : `${base} (${n})`)
  }
  return noms
}
