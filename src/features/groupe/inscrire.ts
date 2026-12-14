import { chiffrerChamp, genererPaireMessagerie, importerCleGroupe } from '../../crypto/groupe'
import { nettoyerEnvie } from '../../domain/envies'
import type { Client } from './api'
import { lireSauvegarde, memoriser } from './stockage'

/**
 * Inscrit quelqu'un au groupe : prénom et idée chiffrés avec Kg, nouvelle paire de
 * messagerie, et ce navigateur retient le tout. Commun à l'invitation et à
 * « je participe aussi » de l'organisateur. Lève ErreurApi ou Error en cas d'échec.
 */
export async function inscrireParticipant(
  api: Client,
  groupe: string,
  kgTexte: string,
  {
    prenom,
    idee,
    mail,
    langue,
    turnstile,
  }: { prenom: string; idee: string; mail?: string; langue?: 'fr' | 'en'; turnstile: string },
): Promise<{ participant: string; jeton: string; privee: string }> {
  const kg = await importerCleGroupe(kgTexte)
  if (!kg) throw new Error('clé de groupe illisible')
  const paire = await genererPaireMessagerie()
  const envie = nettoyerEnvie(idee)
  const r = await api.rejoindre(
    groupe,
    {
      prenom: await chiffrerChamp(kg, 'prenom', prenom),
      ...(envie && { idee: await chiffrerChamp(kg, 'idee', envie) }),
      clePublique: paire.publique,
      ...(mail && { mail, langue: langue ?? 'fr', prenomMail: prenom }),
    },
    turnstile,
  )
  memoriser(localStorage, groupe, {
    ...lireSauvegarde(localStorage)[groupe],
    kg: kgTexte,
    moi: { id: r.participant, jeton: r.jeton, privee: paire.privee },
  })
  return { participant: r.participant, jeton: r.jeton, privee: paire.privee }
}
