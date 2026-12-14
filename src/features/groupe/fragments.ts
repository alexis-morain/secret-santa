import type {
  IdentifiantsOrganisateur,
  IdentifiantsParticipant,
  IdentifiantsRappel,
  Invitation,
} from './liens'

/** Écrire un lien du mode inscription (lire : `liens.ts`). Séparé pour rester hors du paquet principal. */
export const fragmentInvitation = ({ groupe, kg }: Invitation) => `g.${groupe}.${kg}`
export const fragmentPerso = (c: IdentifiantsParticipant) =>
  `p.${c.groupe}.${c.participant}.${c.jeton}.${c.kg}.${c.privee}`
export const fragmentRappel = (c: IdentifiantsRappel) => `r.${c.groupe}.${c.participant}.${c.jeton}`
export const fragmentConfirmation = (c: IdentifiantsRappel) =>
  `c.${c.groupe}.${c.participant}.${c.jeton}`
export const fragmentOrganisateur = (c: IdentifiantsOrganisateur) =>
  `o.${c.groupe}.${c.jeton}.${c.kg}`
