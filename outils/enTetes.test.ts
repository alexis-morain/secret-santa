// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { enTetesDe, lireEnTetes } from './enTetes'

describe('en-têtes de sécurité', () => {
  const regles = lireEnTetes()

  it('donnent une CSP sans aucune source tierce ni script en ligne', () => {
    const csp = enTetesDe(regles, '/secretsanta/')['Content-Security-Policy'] ?? ''
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|https?:|\*/)
  })

  it('n’autorisent les requêtes réseau que vers le site lui-même (API du mode groupe)', () => {
    const csp = enTetesDe(regles, '/secretsanta/')['Content-Security-Policy'] ?? ''
    expect(csp).toMatch(/(^|; )connect-src 'self'(;|$)/)
  })

  it('valent pour toutes les adresses de l’appli, pas pour le reste du site', () => {
    expect(enTetesDe(regles, '/secretsanta/en/')['Referrer-Policy']).toBe('no-referrer')
    expect(enTetesDe(regles, '/secretsanta/assets/x.js')['X-Content-Type-Options']).toBe('nosniff')
    expect(enTetesDe(regles, '/blog/')).toEqual({})
  })
})
