import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ACCUEIL, EN_LIGNE, liens, sansDebordement, sauterEnLigne, tirer } from './outils'

/**
 * Turnstile, de bout en bout contre wrangler dev (clés de TEST de Cloudflare : le widget valide
 * toujours). On vérifie qu'il n'est chargé que sur les actions qui le demandent, que la vraie CSP
 * le laisse faire, et que la publication d'un tirage ne dépend jamais de lui.
 */

const DOSSIER_CAPTURES = process.env.CAPTURES
const CLOUDFLARE = /^https:\/\/challenges\.cloudflare\.com\//

async function observer(page: Page) {
  const tiers: string[] = []
  page.on('request', (r) => {
    if (CLOUDFLARE.test(r.url())) tiers.push(r.url())
  })
  await page.addInitScript(() => {
    const w = window as unknown as { violations: string[] }
    w.violations = []
    document.addEventListener('securitypolicyviolation', (e) => {
      w.violations.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  return tiers
}
const violations = (p: Page) =>
  p.evaluate(() => (window as unknown as { violations: string[] }).violations)

async function auditer(page: Page, ecran: string) {
  const { violations: v } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const resume = v.flatMap((x) => x.nodes.map((n) => `${x.id} : ${n.target.join(' ')}`))
  expect(resume, `écran ${ecran}`).toEqual([])
}

async function capturer(page: Page, nom: string) {
  if (!DOSSIER_CAPTURES) return
  const origine = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${DOSSIER_CAPTURES}/390-${nom}.png`, fullPage: true })
  if (origine) await page.setViewportSize(origine)
}

test('rien de Cloudflare sur l’accueil ni sur un lien ouvert (le script n’est chargé qu’à la demande)', async ({
  page,
}) => {
  const tiers = await observer(page)
  await page.goto(ACCUEIL)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(tiers).toEqual([])
  expect(await page.evaluate(() => 'turnstile' in window)).toBe(false)
})

test('création de groupe : le widget se charge sous la CSP, le bouton attend le jeton, puis le groupe est créé', async ({
  page,
}) => {
  sauterEnLigne(test)
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const tiers = await observer(page)
  await page.goto(ACCUEIL)
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  await expect(page.getByRole('heading', { name: 'Crée ton groupe' })).toBeVisible()
  // Rien ne part avant la première interaction : le premier affichage reste léger.
  await page.waitForTimeout(500)
  // (Sur mobile, le toucher qui a ouvert le formulaire peut encore le suivre : on ne vérifie qu'au bureau.)
  if (test.info().project.name === 'ordinateur') expect(tiers).toEqual([])
  await page.getByLabel('Lieu').click()
  // Le script n'arrive qu'avec ce formulaire.
  await expect.poll(() => tiers.some((u) => u.endsWith('/api.js?render=explicit'))).toBe(true)
  // Le widget (un cadre de challenges.cloudflare.com) est monté dans le formulaire.
  await expect(page.locator('.verification > div > *').first()).toBeAttached({ timeout: 30_000 })
  const creer = page.getByRole('button', { name: 'Créer le groupe' })
  await expect(creer).toBeEnabled({ timeout: 30_000 })
  await expect(page.getByText('Vérification anti-robot en cours…')).toHaveCount(0)
  await auditer(page, 'création avec Turnstile')
  await sansDebordement(page)
  await capturer(page, 'turnstile-1-creation')
  await creer.click()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible()
  expect(await violations(page)).toEqual([])
})

test('si Cloudflare est injoignable : message clair sur la création, et le tirage reste possible', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(CLOUDFLARE, (r) => r.abort())
  await page.goto(ACCUEIL)
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  await page.getByLabel('Lieu').click()
  await expect(page.getByRole('alert')).toContainText(
    /vérification anti-robot n’a pas pu se charger/,
  )
  await expect(page.getByRole('button', { name: 'Créer le groupe' })).toBeDisabled()
  await auditer(page, 'création sans Turnstile')
  await capturer(page, 'turnstile-2-indisponible')

  // Un tirage sans inscription ne dépend jamais de Turnstile : liens longs, comme avant.
  await tirer(page, { noms: ['Alice', 'Bastien', 'Chloé'] })
  await expect(page.getByText(/liens courts n’ont pas pu être créés/)).toBeVisible()
})

test('publication d’un tirage : le jeton Turnstile part avec la requête et les liens sont courts', async ({
  page,
}) => {
  sauterEnLigne(test)
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const publications: (string | undefined)[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/secretsanta/api/tirages')) {
      publications.push(r.headers()['x-turnstile'])
    }
  })
  await tirer(page, { noms: ['Alice', 'Bastien', 'Chloé'] })
  await expect(page.getByText(/liens courts n’ont pas pu être créés/)).toHaveCount(0)
  expect(publications).toHaveLength(1)
  expect(publications[0]).toBeTruthy()
  await capturer(page, 'turnstile-3-tirage')
})

test('site en ligne : Turnstile réel refuse le navigateur piloté, les liens longs de repli marchent', async ({
  page,
  context,
}) => {
  test.skip(!EN_LIGNE, 'vérifié en local par le test « Cloudflare injoignable » (clés de test)')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: ['Alice', 'Bastien', 'Chloé'] })
  // Le tirage n'est jamais bloqué : à défaut de liens courts, des liens longs, dits comme tels.
  await expect(page.getByText(/liens courts n’ont pas pu être créés/)).toBeVisible()
  const urls = await liens(page, ['Alice', 'Bastien', 'Chloé'])
  for (const [nom, url] of urls) {
    expect(url).toContain('#1.')
    const onglet = await context.newPage()
    await onglet.emulateMedia({ reducedMotion: 'reduce' })
    await onglet.goto(url)
    await expect(onglet.getByText(`Ce lien est pour ${nom}.`)).toBeVisible()
    await onglet.getByRole('button', { name: /Déplier le papier/ }).click({ force: true })
    await expect(onglet.locator('.nom-cible')).not.toBeEmpty()
    await onglet.close()
  }
})
