// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { enTetesDe, lireEnTetes } from './enTetes'

describe('en-têtes de sécurité', () => {
  const regles = lireEnTetes()

  const csp = () => enTetesDe(regles, '/secretsanta/')['Content-Security-Policy'] ?? ''
  const directive = (nom: string) =>
    csp()
      .split('; ')
      .find((d) => d === nom || d.startsWith(`${nom} `))

  it('donnent une CSP sans script en ligne, ni unsafe-*, ni joker', () => {
    expect(csp()).toContain("default-src 'none'")
    expect(csp()).toContain("script-src 'self'")
    expect(csp()).toContain("frame-ancestors 'none'")
    expect(csp()).not.toMatch(/unsafe-inline|unsafe-eval|\*/)
  })

  it('n’ouvrent à un tiers que Turnstile : script, cadre et requêtes vers challenges.cloudflare.com', () => {
    const TURNSTILE = 'https://challenges.cloudflare.com'
    expect(directive('script-src')).toBe(`script-src 'self' ${TURNSTILE}`)
    expect(directive('frame-src')).toBe(`frame-src ${TURNSTILE}`)
    expect(directive('connect-src')).toBe(`connect-src 'self' ${TURNSTILE}`)
    // Aucune autre source externe, nulle part.
    const externes = [...csp().matchAll(/https?:\/\/[^\s;]+/g)].map((m) => m[0])
    expect(externes).toEqual([TURNSTILE, TURNSTILE, TURNSTILE])
    // Ni images, ni polices, ni styles venus d'ailleurs.
    for (const d of ['style-src', 'font-src', 'img-src', 'manifest-src']) {
      expect(directive(d), d).toBe(`${d} 'self'`)
    }
  })

  it('valent pour toutes les adresses de l’appli, pas pour le reste du site', () => {
    expect(enTetesDe(regles, '/secretsanta/en/')['Referrer-Policy']).toBe('no-referrer')
    expect(enTetesDe(regles, '/secretsanta/assets/x.js')['X-Content-Type-Options']).toBe('nosniff')
    expect(enTetesDe(regles, '/blog/')).toEqual({})
  })
})
