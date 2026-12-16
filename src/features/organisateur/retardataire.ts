import type { Mission } from '../../domain/evenement'
import { insererRetardataire } from '../../domain/ajoutTardif'
import { nettoyerEnvie } from '../../domain/envies'
import { cleNom } from '../../domain/noms'
import {
  chiffrerMission,
  chiffrerMissionCourte,
  rechiffrerMissionCourte,
} from '../../crypto/lienChiffre'
import type { Langue } from '../../i18n/langue'
import { adresseLien, lireLien } from '../commun/adresses'
import { fragmentCourt } from '../commun/liensCourts'
import { ErreurTirages, type ClientTirages } from '../commun/tirages'
import { avecEnvie, type Groupe, type PaireLien } from './groupe'

/**
 * Pourquoi l'ajout n'a pas eu lieu. Aucune raison ne cite la cible de celui qui cède :
 * l'organisateur ne la voit jamais.
 */
export type RaisonAjout = 'vide' | 'inconnu' | 'chiffrement' | 'injoignable' | 'refuse' | 'efface'

export type ResultatAjout =
  | { ok: true; groupe: Groupe }
  | { ok: false; raison: Exclude<RaisonAjout, never> }
  | { ok: false; raison: 'doublon'; existant: string }

interface Demande {
  groupe: Groupe
  nom: string
  /** Idée de cadeau pour le nouveau, facultative. */
  idee: string
  /** Le donneur qui cède sa cible au nouveau. */
  cede: string
  tirages: ClientTirages
  langue: Langue
}

/**
 * Quelqu'un arrive après le tirage. Tout est préparé avant d'appeler le serveur, et le groupe
 * rendu n'est qu'une copie : si le serveur échoue, l'appelant garde l'ancien, rien n'a changé.
 * Avec un serveur, le lien court de A reste le même (même clé, même rang, texte remplacé) :
 * il n'y a rien à lui renvoyer, il rouvre son lien. Sans serveur (liens longs), les deux
 * liens sont neufs.
 */
export async function ajouterRetardataire(d: Demande): Promise<ResultatAjout> {
  const { groupe, tirages, langue } = d
  const tirage = groupe.tirage
  if (!tirage) return { ok: false, raison: 'inconnu' }
  const ins = insererRetardataire(tirage.paires, d.nom, d.cede)
  if (!ins.ok) return ins

  const rangA = ins.paires.findIndex((p) => cleNom(p.de) === cleNom(d.cede))
  const paireA = tirage.paires[rangA] as PaireLien
  const nouvellePaire = ins.paires[ins.paires.length - 1] as PaireLien
  const idee = nettoyerEnvie(d.idee)
  // L'idée que A avait pour sa cible passe au nouveau, avec la cible.
  const ancienneEnvie = paireA.envie
  const { evenement } = groupe
  const missionA: Mission = {
    de: paireA.de,
    pour: ins.nom,
    ...evenement,
    ...(idee && { envie: idee }),
    changee: true,
  }
  const missionNouveau: Mission = {
    de: ins.nom,
    pour: nouvellePaire.pour,
    ...evenement,
    ...(ancienneEnvie && { envie: ancienneEnvie }),
  }

  let lienA = paireA.lien
  let lienNouveau: string
  try {
    if (tirage.serveur) {
      const lien = lireLien(new URL(paireA.lien))
      if (lien?.type !== 'court' || lien.id !== tirage.serveur.id) {
        return { ok: false, raison: 'chiffrement' }
      }
      const remplace = await rechiffrerMissionCourte(missionA, lien.cle)
      const neuf = await chiffrerMissionCourte(missionNouveau)
      const rang = await tirages.ajouter(
        tirage.serveur.id,
        tirage.serveur.jeton,
        lien.rang,
        remplace,
        neuf.donnees,
      )
      lienNouveau = adresseLien(fragmentCourt({ id: lien.id, rang, cle: neuf.cle }), langue)
    } else {
      lienA = adresseLien(await chiffrerMission(missionA), langue)
      lienNouveau = adresseLien(await chiffrerMission(missionNouveau), langue)
    }
  } catch (e) {
    if (e instanceof ErreurTirages) {
      return { ok: false, raison: e.code === 'introuvable' ? 'efface' : e.code }
    }
    return { ok: false, raison: 'chiffrement' }
  }

  const paires: PaireLien[] = ins.paires.map((p, i) => {
    if (i === rangA) {
      return { de: paireA.de, pour: ins.nom, lien: lienA, ...(idee && { envie: idee }) }
    }
    if (i === ins.paires.length - 1) {
      return { ...p, lien: lienNouveau, ...(ancienneEnvie && { envie: ancienneEnvie }) }
    }
    return tirage.paires[i] as PaireLien
  })
  const a = paireA.de
  return {
    ok: true,
    groupe: {
      ...groupe,
      participants: [...groupe.participants, ins.nom],
      envies: avecEnvie(groupe.envies, ins.nom, idee),
      tirage: {
        ...tirage,
        paires,
        envoyes: tirage.envoyes.filter((n) => n !== a),
        vus: tirage.vus.filter((n) => n !== a),
        changes: [...(tirage.changes ?? []).filter((n) => n !== a), a],
      },
    },
  }
}
