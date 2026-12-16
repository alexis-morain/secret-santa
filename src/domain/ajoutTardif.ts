import { cleNom, nettoyerNom } from './noms'
import type { Paire } from './tirage'

export type Insertion =
  | { ok: true; nom: string; paires: Paire[]; rang: number; nouvelle: Paire }
  | { ok: false; raison: 'vide' | 'inconnu' }
  | { ok: false; raison: 'doublon'; existant: string }

/**
 * Quelqu'un arrive après le tirage : on coupe la flèche A → B en A → Nouveau → B.
 * Seul A change de cible et Nouveau, sans exclusion, peut toujours s'insérer. Les paires
 * de l'an dernier ne sont pas vérifiées : un refus en dirait trop sur la cible de A.
 * La paire de A reste à sa place (`rang`), celle de Nouveau (`nouvelle`) est ajoutée à la fin.
 */
export function insererRetardataire(
  paires: readonly Paire[],
  saisie: string,
  cede: string,
): Insertion {
  const nom = nettoyerNom(saisie)
  if (nom === '') return { ok: false, raison: 'vide' }
  const existant = paires.find((p) => cleNom(p.de) === cleNom(nom))
  if (existant) return { ok: false, raison: 'doublon', existant: existant.de }
  const rang = paires.findIndex((p) => cleNom(p.de) === cleNom(cede))
  const paireDeA = paires[rang]
  if (!paireDeA) return { ok: false, raison: 'inconnu' }
  const nouvelle = { de: nom, pour: paireDeA.pour }
  const suite = paires.map((p, i) => (i === rang ? { de: p.de, pour: nom } : { ...p }))
  return { ok: true, nom, paires: [...suite, nouvelle], rang, nouvelle }
}
