export type Langue = 'fr' | 'en'

const CLE = 'secret-santa:langue'
const base = () => import.meta.env.BASE_URL

/** La langue que porte l'adresse : /secretsanta/en/… en anglais, sinon français. */
export function langueDeLUrl(chemin: string): Langue {
  const reste = chemin.startsWith(base()) ? chemin.slice(base().length) : ''
  return /^en(\/|$)/.test(reste) ? 'en' : 'fr'
}

export function cheminLangue(langue: Langue): string {
  return langue === 'en' ? `${base()}en/` : base()
}

export function retenirLangue(langue: Langue): void {
  try {
    localStorage.setItem(CLE, langue)
  } catch {
    // Pas de stockage : le choix vaut pour cette page seulement.
  }
}

function langueRetenue(): Langue | null {
  try {
    const valeur = localStorage.getItem(CLE)
    return valeur === 'fr' || valeur === 'en' ? valeur : null
  } catch {
    return null
  }
}

/**
 * L'adresse /en/ décide. Sur l'adresse française : le choix fait à la main
 * s'il existe, sinon l'anglais pour un navigateur réglé en anglais.
 */
export function choisirLangue(chemin: string, languesNavigateur: readonly string[]): Langue {
  if (langueDeLUrl(chemin) === 'en') return 'en'
  const retenue = langueRetenue()
  if (retenue) return retenue
  return languesNavigateur[0]?.toLowerCase().startsWith('en') ? 'en' : 'fr'
}
