/** Clé de comparaison d'un prénom : « Zoé », « zoé » et « Zoé » (décomposé) sont la même personne. */
export function cleNom(nom: string): string {
  return nom.trim().normalize('NFC').toLocaleLowerCase('fr')
}

export type Ajout =
  | { ok: true; participants: string[] }
  | { ok: false; raison: 'vide' }
  | { ok: false; raison: 'doublon'; existant: string }

/** Ajoute un nom tapé : espaces nettoyés, doublon refusé quelle que soit la casse. */
export function ajouterParticipant(participants: readonly string[], saisie: string): Ajout {
  const nom = saisie.normalize('NFC').trim().replace(/\s+/g, ' ')
  if (nom === '') return { ok: false, raison: 'vide' }
  const existant = participants.find((p) => cleNom(p) === cleNom(nom))
  if (existant !== undefined) return { ok: false, raison: 'doublon', existant }
  return { ok: true, participants: [...participants, nom] }
}
