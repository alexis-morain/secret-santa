/** Caractères invisibles qu'un copier-coller laisse parfois dans un prénom. */
const INVISIBLES = /[\u200B-\u200D\u2060\uFEFF]/g

/** Forme propre d'un prénom : Unicode composé, sans invisibles, espaces simples. */
export function nettoyerNom(nom: string): string {
  return nom.normalize('NFC').replace(INVISIBLES, '').replace(/\s+/g, ' ').trim()
}

/** Clé de comparaison : « Zoé », « zoé », « Zoé » (décomposé) ou « Zo\u200Bé » sont la même personne. */
export function cleNom(nom: string): string {
  return nettoyerNom(nom).toLocaleLowerCase('fr')
}

export type Ajout =
  | { ok: true; participants: string[] }
  | { ok: false; raison: 'vide' }
  | { ok: false; raison: 'doublon'; existant: string }

/** Ajoute un nom tapé : espaces nettoyés, doublon refusé quelle que soit la casse. */
export function ajouterParticipant(participants: readonly string[], saisie: string): Ajout {
  const nom = nettoyerNom(saisie)
  if (nom === '') return { ok: false, raison: 'vide' }
  const existant = participants.find((p) => cleNom(p) === cleNom(nom))
  if (existant !== undefined) return { ok: false, raison: 'doublon', existant }
  return { ok: true, participants: [...participants, nom] }
}
