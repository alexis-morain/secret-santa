/**
 * Les liens du mode inscription vivent dans le fragment (après #), que le
 * navigateur n'envoie jamais au serveur. Trois sortes, séparées par des points
 * (le base64url n'en contient pas) :
 *
 * - invitation `g.<groupe>.<Kg>` : à partager, ne donne que le droit de s'inscrire ;
 * - personnel `p.<groupe>.<participant>.<jeton>.<Kg>.<clé privée>` : à garder ;
 * - organisateur `o.<groupe>.<jeton>.<Kg>` : à garder.
 */

export interface Invitation {
  groupe: string
  kg: string
}
export interface IdentifiantsOrganisateur extends Invitation {
  jeton: string
}
export interface IdentifiantsParticipant extends Invitation {
  participant: string
  jeton: string
  /** Clé privée de messagerie (PKCS#8, base64url). */
  privee: string
}

export interface IdentifiantsRappel {
  groupe: string
  participant: string
  /** Le secret du mail de rappel : il ne sert qu'à se désinscrire. */
  jeton: string
}

export type LienGroupe =
  | ({ type: 'confirmation' } & IdentifiantsRappel)
  | ({ type: 'rappel' } & IdentifiantsRappel)
  | ({ type: 'invitation' } & Invitation)
  | ({ type: 'perso' } & IdentifiantsParticipant)
  | ({ type: 'organisateur' } & IdentifiantsOrganisateur)

const GROUPE = /^[A-Za-z0-9_-]{22}$/
const CLE = /^[A-Za-z0-9_-]{43}$/
const PARTICIPANT = /^[0-9a-f]{24}$/
const PRIVEE = /^[A-Za-z0-9_-]{150,250}$/

export const fragmentInvitation = ({ groupe, kg }: Invitation) => `g.${groupe}.${kg}`
export const fragmentPerso = (c: IdentifiantsParticipant) =>
  `p.${c.groupe}.${c.participant}.${c.jeton}.${c.kg}.${c.privee}`
export const fragmentRappel = (c: IdentifiantsRappel) => `r.${c.groupe}.${c.participant}.${c.jeton}`
export const fragmentConfirmation = (c: IdentifiantsRappel) =>
  `c.${c.groupe}.${c.participant}.${c.jeton}`
export const fragmentOrganisateur = (c: IdentifiantsOrganisateur) =>
  `o.${c.groupe}.${c.jeton}.${c.kg}`

/** null pour tout fragment qui n'est pas exactement l'un des trois liens. */
export function lireLienGroupe(hash: string): LienGroupe | null {
  const morceaux = hash.replace(/^#/, '').split('.')
  const [type, groupe] = morceaux
  if (groupe === undefined || !GROUPE.test(groupe)) return null
  if (type === 'g' && morceaux.length === 3) {
    const kg = morceaux[2] ?? ''
    return CLE.test(kg) ? { type: 'invitation', groupe, kg } : null
  }
  if (type === 'o' && morceaux.length === 4) {
    const [, , jeton = '', kg = ''] = morceaux
    return CLE.test(jeton) && CLE.test(kg) ? { type: 'organisateur', groupe, jeton, kg } : null
  }
  if ((type === 'r' || type === 'c') && morceaux.length === 4) {
    const [, , participant = '', jeton = ''] = morceaux
    return PARTICIPANT.test(participant) && CLE.test(jeton)
      ? { type: type === 'r' ? 'rappel' : 'confirmation', groupe, participant, jeton }
      : null
  }
  if (type === 'p' && morceaux.length === 6) {
    const [, , participant = '', jeton = '', kg = '', privee = ''] = morceaux
    return PARTICIPANT.test(participant) && CLE.test(jeton) && CLE.test(kg) && PRIVEE.test(privee)
      ? { type: 'perso', groupe, participant, jeton, kg, privee }
      : null
  }
  return null
}
