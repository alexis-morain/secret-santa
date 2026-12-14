import { cheminLangue, type Langue } from '../../i18n/langue'

/** Accueil de l'appli : elle vit sous un sous-chemin (base Vite), jamais à la racine du site. */
export function adresseAccueil(): string {
  return import.meta.env.BASE_URL
}

/**
 * Lien d'un participant, sur le site où tourne l'appli, dans la langue de
 * l'organisateur. Le fragment ne part jamais au serveur.
 */
export function adresseLien(fragment: string, langue: Langue = 'fr'): string {
  return `${window.location.origin}${cheminLangue(langue)}#${fragment}`
}

export type Lien = { type: 'chiffre'; fragment: string } | { type: 'ancien'; code: string }

/** Ce que porte l'adresse ouverte : lien chiffré (#1.…), ancien lien Base64 (?data=), ou rien. */
export function lireLien(url: URL): Lien | null {
  const fragment = url.hash.slice(1)
  // « 1.xxx.yyy » : un numéro de version d'abord. Une simple ancre ne compte pas.
  if (/^\d+\./.test(fragment)) return { type: 'chiffre', fragment }
  const code = url.searchParams.get('data')
  if (code) return { type: 'ancien', code }
  return null
}
