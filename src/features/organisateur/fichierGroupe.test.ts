import { describe, expect, it } from 'vitest'
import { creerFichier, lireFichier } from './fichierGroupe'
import type { Groupe } from './groupe'

const groupe: Groupe = {
  evenement: { date: '2026-12-21', lieu: 'Chez Zoé', budget: '20 €', notes: 'Pas de chocolat' },
  participants: ['Alice', 'Bob', 'Chloé'],
  exclusions: [{ de: 'Alice', pour: 'Bob' }],
  tirage: {
    paires: [
      { de: 'Alice', pour: 'Chloé', lien: 'https://x/#1.a.b' },
      { de: 'Bob', pour: 'Alice', lien: 'https://x/#1.c.d' },
      { de: 'Chloé', pour: 'Bob', lien: 'https://x/#1.e.f' },
    ],
    envoyes: [],
    vus: [],
    soiree: false,
  },
  passes: [],
  eviterPasses: false,
}

describe('fichier du groupe (tirages récurrents)', () => {
  it('garde participants, exclusions et événement, et les paires en empreintes seulement', async () => {
    const texte = await creerFichier(groupe, new Date('2026-12-21T20:00:00Z'))
    expect(texte).not.toContain('#1.')
    expect(texte).not.toMatch(/"pour"\s*:\s*"Chloé"/)
    const relu = lireFichier(texte)
    if (!relu.ok) throw new Error(relu.raison)
    expect(relu.groupe.participants).toEqual(groupe.participants)
    expect(relu.groupe.exclusions).toEqual(groupe.exclusions)
    expect(relu.groupe.evenement).toEqual({ ...groupe.evenement, date: '' })
    expect(relu.groupe.tirage).toBeNull()
    expect(relu.groupe.passes).toHaveLength(1)
    expect(relu.groupe.passes[0]?.empreintes).toHaveLength(3)
    expect(relu.groupe.eviterPasses).toBe(true)
  })

  it('cumule les années : les tirages passés du fichier restent avec le nouveau', async () => {
    const an1 = lireFichier(await creerFichier(groupe, new Date('2025-12-21')))
    if (!an1.ok) throw new Error(an1.raison)
    const an2 = { ...an1.groupe, tirage: groupe.tirage }
    const relu = lireFichier(await creerFichier(an2, new Date('2026-12-21')))
    if (!relu.ok) throw new Error(relu.raison)
    expect(relu.groupe.passes).toHaveLength(2)
  })

  it('refuse un fichier qui n’est pas un groupe Secret Santa, en disant pourquoi', () => {
    expect(lireFichier('pas du json')).toEqual({ ok: false, raison: 'illisible' })
    expect(lireFichier('{"format":"autre"}')).toEqual({ ok: false, raison: 'format' })
    expect(lireFichier(JSON.stringify({ format: 'secret-santa/groupe', version: 99 }))).toEqual({
      ok: false,
      raison: 'version',
    })
    expect(
      lireFichier(JSON.stringify({ format: 'secret-santa/groupe', version: 1, participants: 3 })),
    ).toEqual({ ok: false, raison: 'illisible' })
  })
})
