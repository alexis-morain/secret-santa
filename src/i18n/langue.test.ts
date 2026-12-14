import { beforeEach, describe, expect, it } from 'vitest'
import { cheminLangue, choisirLangue, langueDeLUrl, retenirLangue } from './langue'

describe('langue', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('lit la langue dans l’adresse', () => {
    expect(langueDeLUrl('/secretsanta/')).toBe('fr')
    expect(langueDeLUrl('/secretsanta/en/')).toBe('en')
    expect(langueDeLUrl('/secretsanta/en')).toBe('en')
    expect(langueDeLUrl('/secretsanta/entree/')).toBe('fr')
  })

  it('donne le chemin de chaque langue sous la base', () => {
    expect(cheminLangue('fr')).toBe('/secretsanta/')
    expect(cheminLangue('en')).toBe('/secretsanta/en/')
  })

  it('suit l’adresse, sinon le choix retenu, sinon le navigateur (une seule fois)', () => {
    expect(choisirLangue('/secretsanta/en/', ['fr-FR'])).toBe('en')
    expect(choisirLangue('/secretsanta/', ['en-GB', 'fr'])).toBe('en')
    expect(choisirLangue('/secretsanta/', ['de-DE'])).toBe('fr')
    retenirLangue('fr')
    expect(choisirLangue('/secretsanta/', ['en-US'])).toBe('fr')
    retenirLangue('en')
    expect(choisirLangue('/secretsanta/', ['fr-FR'])).toBe('en')
  })
})
