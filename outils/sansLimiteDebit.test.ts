// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * SANS_LIMITE_DEBIT coupe la limitation de débit de l'API : réservé aux e2e locaux
 * (`wrangler dev --var`). Ce garde-fou échoue si la variable apparaît ailleurs que là
 * où elle doit, ou si elle est posée à autre chose que « 0 » dans la config de déploiement.
 */
const RACINE = fileURLToPath(new URL('..', import.meta.url))
const NOM = 'SANS_LIMITE_DEBIT'

/** Où le nom peut figurer : le code qui la lit, sa déclaration, la config des e2e, la doc, ce test. */
const AUTORISES = [
  'worker/index.ts',
  'wrangler.jsonc',
  'playwright.config.ts',
  'outils/sansLimiteDebit.test.ts',
  'docs/protocole.md',
  'README.md',
]

const fichiers = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
  cwd: RACINE,
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f && !/\.(png|webp|jpe?g|woff2?|ico)$/.test(f))

describe('garde-fou SANS_LIMITE_DEBIT', () => {
  it('ne figure que dans les fichiers prévus', () => {
    const trouves = fichiers.filter((f) => readFileSync(`${RACINE}${f}`, 'utf8').includes(NOM))
    const intrus = trouves.filter((f) => !AUTORISES.includes(f))
    expect(intrus, `« ${NOM} » ne doit pas apparaître dans : ${intrus.join(', ')}`).toEqual([])
  })

  it('n’est jamais dans le déploiement ni la CI de production', () => {
    for (const f of fichiers.filter((x) => x.startsWith('.github/'))) {
      expect(readFileSync(`${RACINE}${f}`, 'utf8'), f).not.toContain(NOM)
    }
  })

  it('vaut « 0 » dans wrangler.jsonc, la seule valeur déployée', () => {
    const config = readFileSync(`${RACINE}wrangler.jsonc`, 'utf8')
    const valeurs = [...config.matchAll(new RegExp(`"${NOM}"\\s*:\\s*"([^"]*)"`, 'g'))].map(
      (m) => m[1],
    )
    expect(valeurs).toEqual(['0'])
  })

  it('n’est posée à 1 que par la commande des e2e locaux (playwright.config.ts)', () => {
    const e2e = readFileSync(`${RACINE}playwright.config.ts`, 'utf8')
    expect(e2e).toContain(`--var ${NOM}:1`)
    expect(e2e).toContain('wrangler dev')
    // `wrangler dev` seulement : jamais un déploiement avec cette variable.
    expect(e2e).not.toMatch(new RegExp(`wrangler (deploy|versions)[^']*${NOM}`))
  })
})
