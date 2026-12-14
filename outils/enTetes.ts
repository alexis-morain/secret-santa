import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export interface Regle {
  motif: string
  enTetes: Record<string, string>
}

const FICHIER = fileURLToPath(new URL('../config/_headers', import.meta.url))

/** Lit config/_headers (format Cloudflare : un motif, puis ses en-têtes indentés). */
export function lireEnTetes(texte = readFileSync(FICHIER, 'utf8')): Regle[] {
  const regles: Regle[] = []
  for (const ligne of texte.split('\n')) {
    if (!ligne.trim() || ligne.trimStart().startsWith('#')) continue
    if (!/^\s/.test(ligne)) {
      regles.push({ motif: ligne.trim(), enTetes: {} })
      continue
    }
    const separateur = ligne.indexOf(':')
    const regle = regles.at(-1)
    if (!regle || separateur === -1) throw new Error(`_headers : ligne illisible « ${ligne} »`)
    regle.enTetes[ligne.slice(0, separateur).trim()] = ligne.slice(separateur + 1).trim()
  }
  return regles
}

/** Les en-têtes qui s'appliquent à un chemin (« * » couvre n'importe quelle suite). */
export function enTetesDe(regles: readonly Regle[], chemin: string): Record<string, string> {
  const resultat: Record<string, string> = {}
  for (const { motif, enTetes } of regles) {
    const expression = new RegExp(
      `^${motif.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`,
    )
    if (expression.test(chemin)) Object.assign(resultat, enTetes)
  }
  return resultat
}
