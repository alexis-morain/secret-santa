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
  envies: [],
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

  it('garde l’historique des années, le tirage daté du jour de l’événement', async () => {
    const an1 = lireFichier(await creerFichier(groupe, new Date('2026-12-28')))
    if (!an1.ok) throw new Error(an1.raison)
    expect(an1.groupe.passes.map((p) => p.date)).toEqual(['2026-12-21'])
    const an2 = {
      ...an1.groupe,
      evenement: { ...an1.groupe.evenement, date: '2027-12-20' },
      tirage: groupe.tirage,
    }
    const relu = lireFichier(await creerFichier(an2, new Date('2027-12-20')))
    if (!relu.ok) throw new Error(relu.raison)
    expect(relu.groupe.passes.map((p) => p.date)).toEqual(['2026-12-21', '2027-12-20'])
  })

  it('ne compte pas deux fois un tirage gardé deux fois ou refait le même jour', async () => {
    const premier = lireFichier(await creerFichier(groupe, new Date('2026-12-21')))
    if (!premier.ok) throw new Error(premier.raison)
    const encore = { ...groupe, passes: premier.groupe.passes }
    const relu = lireFichier(await creerFichier(encore, new Date('2026-12-21')))
    if (!relu.ok) throw new Error(relu.raison)
    expect(relu.groupe.passes).toHaveLength(1)
  })

  it('refuse un fichier hors bornes et ne garde que les champs connus', async () => {
    const trop = JSON.stringify({
      format: 'secret-santa/groupe',
      version: 1,
      evenement: { date: '', lieu: '', budget: '', notes: '' },
      participants: Array.from({ length: 101 }, (_, i) => `P${i}`),
      exclusions: [],
      passes: [],
    })
    expect(lireFichier(trop)).toEqual({ ok: false, raison: 'illisible' })
    const fichier = JSON.parse(await creerFichier(groupe, new Date('2026-12-21'))) as Record<
      string,
      unknown
    >
    const lu = lireFichier(
      JSON.stringify({ ...fichier, evenement: { ...groupe.evenement, intrus: 'x' }, autre: 1 }),
    )
    if (!lu.ok) throw new Error(lu.raison)
    expect(Object.keys(lu.groupe.evenement).sort()).toEqual(['budget', 'date', 'lieu', 'notes'])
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
