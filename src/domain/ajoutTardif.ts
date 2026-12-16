import type { Evenement, Mission } from './evenement'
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

/**
 * Les deux missions d'un ajout A → Nouveau → B, la règle commune au site et au MCP : A offre
 * désormais au nouveau (avec l'idée donnée pour lui, `changee`), le nouveau offre à B avec l'idée
 * que A avait pour B. L'événement (date, lieu, budget, notes) est repris tel quel.
 */
export function missionsDeLAjout(
  a: { de?: string | undefined; pour: string; envie?: string | undefined },
  nouveau: string,
  evenement: Partial<Evenement>,
  idee: string,
): { missionA: Mission; missionNouveau: Mission } {
  return {
    missionA: {
      ...(a.de !== undefined && { de: a.de }),
      pour: nouveau,
      ...evenement,
      ...(idee && { envie: idee }),
      changee: true,
    },
    missionNouveau: {
      de: nouveau,
      pour: a.pour,
      ...evenement,
      ...(a.envie && { envie: a.envie }),
    },
  }
}
