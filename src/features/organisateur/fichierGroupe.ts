import { empreintesDesPaires, nouveauSel, type TiragePasse } from '../../crypto/empreintes'
import type { Evenement } from '../../domain/evenement'
import type { Exclusion } from '../../domain/tirage'
import {
  estEvenement,
  estExclusion,
  estListe,
  estObjet,
  estTexte,
  estTiragePasse,
  GROUPE_VIDE,
  sansDoublon,
  type Groupe,
} from './groupe'

const FORMAT = 'secret-santa/groupe'
const VERSION = 1

/** Ce que contient le fichier « pour l'an prochain » : jamais les liens ni les paires en clair. */
interface Fichier {
  format: typeof FORMAT
  version: typeof VERSION
  cree: string
  evenement: Evenement
  participants: string[]
  exclusions: Exclusion[]
  passes: TiragePasse[]
}

export async function creerFichier(groupe: Groupe, maintenant: Date): Promise<string> {
  const date = maintenant.toISOString().slice(0, 10)
  const passes = [...groupe.passes]
  if (groupe.tirage) {
    const sel = nouveauSel()
    passes.push({ date, sel, empreintes: await empreintesDesPaires(groupe.tirage.paires, sel) })
  }
  const fichier: Fichier = {
    format: FORMAT,
    version: VERSION,
    cree: date,
    evenement: groupe.evenement,
    participants: groupe.participants,
    exclusions: groupe.exclusions,
    passes,
  }
  return JSON.stringify(fichier, null, 2)
}

export type Lecture =
  { ok: true; groupe: Groupe } | { ok: false; raison: 'illisible' | 'format' | 'version' }

/** Le groupe d'un fichier, prêt pour un nouveau tirage (nouvelle date à choisir). */
export function lireFichier(texte: string): Lecture {
  let valeur: unknown
  try {
    valeur = JSON.parse(texte)
  } catch {
    return { ok: false, raison: 'illisible' }
  }
  if (!estObjet(valeur) || valeur.format !== FORMAT) return { ok: false, raison: 'format' }
  if (valeur.version !== VERSION) return { ok: false, raison: 'version' }
  const { evenement, participants, exclusions, passes } = valeur
  if (
    !estEvenement(evenement) ||
    !estListe(participants, estTexte) ||
    !sansDoublon(participants) ||
    !estListe(exclusions, estExclusion) ||
    !estListe(passes, estTiragePasse)
  ) {
    return { ok: false, raison: 'illisible' }
  }
  return {
    ok: true,
    groupe: {
      ...GROUPE_VIDE,
      evenement: { ...evenement, date: '' },
      participants,
      exclusions,
      passes,
      eviterPasses: passes.length > 0,
    },
  }
}
