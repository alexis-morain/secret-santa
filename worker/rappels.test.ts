import { describe, expect, it } from 'vitest'
import { composerConfirmation, composerRappel, prochaineAlarme } from './rappels'

const JOUR = 86_400_000
const t = (iso: string) => Date.parse(iso)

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

  it('tient compte des autres échéances (confirmations en attente) : la plus proche gagne', () => {
    const attente = [{ type: 'j7' as const, echeance: t('2026-12-17T08:00:00Z') }]
    expect(prochaineAlarme(attente, efface, [t('2026-12-10T00:00:00Z')])).toBe(
      t('2026-12-10T00:00:00Z'),
    )
    expect(prochaineAlarme(attente, efface, [t('2026-12-20T00:00:00Z')])).toBe(
      t('2026-12-17T08:00:00Z'),
    )
  })
})

describe('texte du rappel', () => {
  const lien = 'https://alexis.morain.fr/secretsanta/#r.G.P.J'
  const base = { dateEvenement: '2026-12-24', lienDesinscription: lien, tire: true }

  it('dit la date et l’échéance, renvoie vers le lien personnel déjà gardé, sans aucun lien secret', () => {
    const m = composerRappel({ ...base, type: 'j7', langue: 'fr' })
    expect(m.sujet).toBe('Ton Secret Santa a lieu dans 7 jours')
    expect(m.texte).toContain('24 décembre 2026')
    expect(m.texte).toContain('lien personnel')
    expect(m.texte).toContain(lien)
    expect([...m.texte.matchAll(/https?:\/\/\S+/g)].map((x) => x[0])).toEqual([lien])
    expect(m.texte).not.toMatch(/#(p|g|o|1|2)\./)
    expect(m.texte).toMatch(/ni ta cible ni ton lien/)
  })

  it('J-1 : « demain »', () => {
    const m = composerRappel({ ...base, type: 'j1', langue: 'fr' })
    expect(m.sujet).toBe('Ton Secret Santa a lieu demain')
    expect(m.texte).toContain('demain')
  })

  it('tirage pas encore fait : le dit, au lieu d’envoyer vers une cible qui n’existe pas', () => {
    const m = composerRappel({ ...base, type: 'j7', langue: 'fr', tire: false })
    expect(m.texte).toContain('le tirage n’est pas encore fait')
    expect(m.texte).toContain('ton organisateur va le lancer')
    expect(m.texte).not.toMatch(/^Ouvre ton lien/m)
    const j1 = composerRappel({ ...base, type: 'j1', langue: 'en', tire: false })
    expect(j1.texte).toContain('the draw hasn’t been done yet')
  })

  it('en anglais', () => {
    const m = composerRappel({ ...base, type: 'j7', langue: 'en' })
    expect(m.sujet).toBe('Your Secret Santa is in 7 days')
    expect(m.texte).toContain('24 December 2026')
    expect(m.texte).toContain('personal link')
  })

  it('dit de ne pas répondre (aucune adresse de réponse)', () => {
    expect(composerRappel({ ...base, type: 'j7', langue: 'fr' }).texte).toContain(
      'Ne réponds pas à ce mail.',
    )
    expect(composerRappel({ ...base, type: 'j7', langue: 'en' }).texte).toContain(
      'Please don’t reply to this email.',
    )
  })
})

describe('texte de la confirmation', () => {
  const lien = 'https://alexis.morain.fr/secretsanta/#c.G.P.J'

  it('demande de confirmer pour le Secret Santa de l’inscrit, avec ce seul lien', () => {
    const m = composerConfirmation({ langue: 'fr', prenom: 'Zoé', lienConfirmation: lien })
    expect(m.sujet).toBe('Confirme tes rappels Secret Santa')
    expect(m.texte).toContain('rappels du Secret Santa de Zoé')
    expect(m.texte).toContain('Veux-tu recevoir les rappels du Secret Santa de Zoé ?')
    expect(m.texte).not.toContain('Confirmes-tu')
    expect([...m.texte.matchAll(/https?:\/\/\S+/g)].map((x) => x[0])).toEqual([lien])
    expect(m.texte).toContain('Ne réponds pas à ce mail.')
    expect(m.texte).toMatch(/effacée sous 48 h/)
  })

  it('ne contient ni cible, ni lien personnel, ni lien de groupe', () => {
    const m = composerConfirmation({ langue: 'fr', prenom: 'Zoé', lienConfirmation: lien })
    expect(m.texte).not.toMatch(/cible|#(p|g|o|1|2|r)\./i)
  })

  it('sans prénom : texte générique', () => {
    const m = composerConfirmation({ langue: 'fr', lienConfirmation: lien })
    expect(m.texte).toContain('rappels d’un Secret Santa')
    expect(m.texte).not.toContain('undefined')
  })

  it('nettoie le prénom : jamais de saut de ligne, de lien ni plus de 40 caractères dans le corps', () => {
    const m = composerConfirmation({
      langue: 'fr',
      prenom: 'Zoé\r\nBcc: x@y.fr https://piege.test ' + 'x'.repeat(80),
      lienConfirmation: lien,
    })
    expect(m.texte).not.toContain('\r')
    expect(m.texte).not.toContain('piege.test')
    expect(
      m.texte
        .split('\n')
        .filter((l) => l.includes('rappels du Secret Santa de'))
        .join(''),
    ).toMatch(/de .{1,45} \?/)
    expect([...m.texte.matchAll(/https?:\/\/\S+/g)].map((x) => x[0])).toEqual([lien])
  })

  it('en anglais', () => {
    const m = composerConfirmation({ langue: 'en', prenom: 'Zoe', lienConfirmation: lien })
    expect(m.sujet).toBe('Confirm your Secret Santa reminders')
    expect(m.texte).toContain('reminders for Zoe’s Secret Santa')
    expect(m.texte).toContain('Would you like to get the reminders for Zoe’s Secret Santa?')
    expect(m.texte).toContain('Please don’t reply to this email.')
  })
})
