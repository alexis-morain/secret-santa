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
/** Bornes d'un fichier venu d'ailleurs : au-delà, ce n'est pas un groupe d'amis. */
export const TAILLE_MAX = 200_000
const PARTICIPANTS_MAX = 100
const PASSES_MAX = 30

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
  const aujourdhui = maintenant.toISOString().slice(0, 10)
  // Le tirage en cours compte pour la date de l'événement ; il remplace un tirage
  // déjà gardé à la même date (fichier gardé deux fois, ou tirage refait).
  const date = groupe.evenement.date || aujourdhui
  const passes = groupe.passes.filter((p) => !groupe.tirage || p.date !== date)
  if (groupe.tirage) {
    const sel = nouveauSel()
    passes.push({ date, sel, empreintes: await empreintesDesPaires(groupe.tirage.paires, sel) })
  }
  const fichier: Fichier = {
    format: FORMAT,
    version: VERSION,
    cree: aujourdhui,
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
    participants.length > PARTICIPANTS_MAX ||
    !sansDoublon(participants) ||
    !estListe(exclusions, estExclusion) ||
    exclusions.length > PARTICIPANTS_MAX * PARTICIPANTS_MAX ||
    !estListe(passes, estTiragePasse) ||
    passes.length > PASSES_MAX ||
    passes.some((p) => p.empreintes.length > PARTICIPANTS_MAX)
  ) {
    return { ok: false, raison: 'illisible' }
  }
  return {
    ok: true,
    groupe: {
      ...GROUPE_VIDE,
      // Champs connus seulement : rien d'autre du fichier n'entre dans le navigateur.
      evenement: {
        date: '',
        lieu: evenement.lieu,
        budget: evenement.budget,
        notes: evenement.notes,
      },
      participants: participants.map((p) => p),
      exclusions: exclusions.map(({ de, pour }) => ({ de, pour })),
      passes: passes.map(({ date, sel, empreintes }) => ({ date, sel, empreintes })),
      eviterPasses: passes.length > 0,
    },
  }
}
