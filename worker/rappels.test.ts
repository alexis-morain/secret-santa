import { describe, expect, it } from 'vitest'
import { composerRappel, echeancesRappels, prochaineAlarme } from './rappels'

const JOUR = 86_400_000
const t = (iso: string) => Date.parse(iso)

describe('échéances des rappels', () => {
  it('J-7 et J-1, à 8 h UTC (9 h ou 10 h à Paris)', () => {
    const e = echeancesRappels('2026-12-24', t('2026-12-01T00:00:00Z'))
    expect(e).toEqual([
      { type: 'j7', echeance: t('2026-12-17T08:00:00Z') },
      { type: 'j1', echeance: t('2026-12-23T08:00:00Z') },
    ])
  })

  it('ne garde que les rappels encore à venir', () => {
    expect(echeancesRappels('2026-12-24', t('2026-12-18T00:00:00Z')).map((x) => x.type)).toEqual([
      'j1',
    ])
    expect(echeancesRappels('2026-12-24', t('2026-12-23T09:00:00Z'))).toEqual([])
  })

  it('aucun rappel sans date d’événement', () => {
    expect(echeancesRappels(null, 0)).toEqual([])
  })
})

describe('prochaine alarme', () => {
  const efface = t('2027-01-24T00:00:00Z')

  it('le premier rappel à envoyer, avant l’effacement', () => {
    const attente = [
      { type: 'j7' as const, echeance: t('2026-12-17T08:00:00Z') },
      { type: 'j1' as const, echeance: t('2026-12-23T08:00:00Z') },
    ]
    expect(prochaineAlarme(attente, efface)).toBe(t('2026-12-17T08:00:00Z'))
  })

  it('l’effacement quand il ne reste aucun rappel', () => {
    expect(prochaineAlarme([], efface)).toBe(efface)
  })

  it('jamais après l’effacement', () => {
    expect(prochaineAlarme([{ type: 'j1', echeance: efface + JOUR }], efface)).toBe(efface)
  })
})

describe('texte du rappel', () => {
  const lien = 'https://alexis.morain.fr/secretsanta/#r.G.P.J'

  it('dit la date et l’échéance, renvoie vers le lien personnel déjà gardé, sans aucun lien secret', () => {
    const m = composerRappel({
      type: 'j7',
      langue: 'fr',
      dateEvenement: '2026-12-24',
      lienDesinscription: lien,
    })
    expect(m.sujet).toBe('Ton Secret Santa a lieu dans 7 jours')
    expect(m.texte).toContain('24 décembre 2026')
    expect(m.texte).toContain('lien personnel')
    expect(m.texte).toContain(lien)
    // Aucun lien d'ouverture ni de groupe : seule la désinscription porte une adresse.
    expect([...m.texte.matchAll(/https?:\/\/\S+/g)].map((x) => x[0])).toEqual([lien])
    expect(m.texte).not.toMatch(/#(p|g|o|1|2)\./)
  })

  it('J-1 : « demain »', () => {
    const m = composerRappel({
      type: 'j1',
      langue: 'fr',
      dateEvenement: '2026-12-24',
      lienDesinscription: lien,
    })
    expect(m.sujet).toBe('Ton Secret Santa a lieu demain')
    expect(m.texte).toContain('demain')
  })

  it('en anglais', () => {
    const m = composerRappel({
      type: 'j7',
      langue: 'en',
      dateEvenement: '2026-12-24',
      lienDesinscription: lien,
    })
    expect(m.sujet).toBe('Your Secret Santa is in 7 days')
    expect(m.texte).toContain('24 December 2026')
    expect(m.texte).toContain('personal link')
  })

  it('ne mentionne ni prénom ni cible', () => {
    const m = composerRappel({
      type: 'j7',
      langue: 'fr',
      dateEvenement: '2026-12-24',
      lienDesinscription: lien,
    })
    expect(m.texte).not.toMatch(/cible\s*:/i)
    expect(m.texte).toMatch(/ni ta cible ni ton lien/)
  })
})
