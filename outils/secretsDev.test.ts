// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Les secrets du Worker (`TURNSTILE_SECRET`, `SEL_ADRESSES`) ne vivent que chez Cloudflare
 * (`wrangler secret put`). Ce garde-fou échoue si l'un d'eux entre dans la configuration de
 * déploiement ou la CI, ou si une clé de test de Cloudflare y arrive (elle accepterait tout le monde).
 */
const RACINE = fileURLToPath(new URL('..', import.meta.url))
const lire = (f: string) => readFileSync(`${RACINE}${f}`, 'utf8')

const fichiers = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
  cwd: RACINE,
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f && !/\.(png|webp|jpe?g|woff2?|ico)$/.test(f))

describe('garde-fou des secrets du Worker', () => {
  it('wrangler.jsonc ne porte ni secret Turnstile, ni sel, ni clé de test (seule la clé publique)', () => {
    const config = lire('wrangler.jsonc').replace(/\/\/.*$/gm, '')
    expect(config).not.toMatch(/"(TURNSTILE_SECRET|SEL_ADRESSES|RESEND_API_KEY)"/)
    expect(config).not.toMatch(/\b[123]x0{20,}/)
    expect(config).toContain('"TURNSTILE_SITEKEY": "0x4AAAAAAGvkF-IiIu-LCe0Z"')
  })

  it('les clés de test de Cloudflare ne figurent que dans les tests et la config des e2e', () => {
    const autorises = [
      'playwright.config.ts',
      'outils/parcoursLocal.test.ts',
      'outils/secretsDev.test.ts',
      'vitest.worker.config.ts',
      'src/features/commun/turnstile.test.ts',
      'worker/turnstile.test.ts',
      'docs/protocole.md',
      'README.md',
    ]
    const intrus = fichiers.filter(
      (f) => !autorises.includes(f) && /\b[123]x0{20,}[A-Z]{2}\b/.test(lire(f)),
    )
    expect(intrus, `clé de test Turnstile dans : ${intrus.join(', ')}`).toEqual([])
  })

  it('la CI de production ne pose aucune clé de test', () => {
    for (const f of fichiers.filter((x) => x.startsWith('.github/'))) {
      expect(lire(f), f).not.toMatch(/\b[123]x0{20,}/)
    }
  })

  it('les clés de test ne sont posées que par `--var` (wrangler dev), jamais par un déploiement', () => {
    const e2e = lire('playwright.config.ts')
    expect(e2e).toContain('wrangler dev')
    expect(e2e).not.toMatch(/wrangler (deploy|versions)/)
  })
})
