import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ACCUEIL, liens, sansDebordement, tirer } from './outils'

async function sansDefaut(page: Page, ecran: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const resume = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} : ${n.target.join(' ')} : ${n.any[0]?.message ?? v.help}`),
  )
  expect(resume, `écran ${ecran}`).toEqual([])
}

const PAGES = [
  { lien: 'Mentions légales', titre: 'Mentions légales', fragment: '#mentions-legales' },
  { lien: 'Confidentialité', titre: 'Confidentialité', fragment: '#confidentialite' },
]

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

for (const { lien, titre, fragment } of PAGES) {
  test(`« ${lien} » : du pied de l’accueil, sans défaut, et retour à l’accueil`, async ({
    page,
  }) => {
    await page.goto(ACCUEIL)
    await page.getByRole('contentinfo').getByRole('link', { name: lien }).click()
    await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible()
    expect(page.url()).toContain(fragment)
    await expect(page.getByLabel('Nom du participant')).toHaveCount(0)
    await sansDebordement(page)
    await sansDefaut(page, titre)

    await page.getByRole('link', { name: /Retour à l’accueil/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Prépare le tirage' })).toBeVisible()
  })

  test(`« ${lien} » : depuis un lien ouvert`, async ({ page, context }) => {
    await tirer(page, { noms: ['Alice', 'Bastien', 'Chloé'] })
    const url = (await liens(page, ['Alice'])).get('Alice') ?? ''
    const onglet = await context.newPage()
    await onglet.emulateMedia({ reducedMotion: 'reduce' })
    await onglet.goto(url)
    await onglet.getByRole('button', { name: /Déplier le papier/ }).waitFor()
    await onglet.getByRole('contentinfo').getByRole('link', { name: lien }).click()
    await expect(onglet.getByRole('heading', { level: 1, name: titre })).toBeVisible()
    await expect(onglet.getByRole('button', { name: /Déplier le papier/ })).toHaveCount(0)
    await sansDefaut(onglet, `${titre}, depuis un lien`)
    // Le bouton « précédent » rend le lien ouvert.
    await onglet.goBack()
    await expect(onglet.getByRole('button', { name: /Déplier le papier/ })).toBeVisible()
  })
}

test('un lien ouvert n’est jamais pris pour une page légale', async ({ page, context }) => {
  await tirer(page, { noms: ['Alice', 'Bastien', 'Chloé'] })
  const url = (await liens(page, ['Alice'])).get('Alice') ?? ''
  const onglet = await context.newPage()
  await onglet.goto(url)
  await expect(onglet.getByRole('button', { name: /Déplier le papier/ })).toBeVisible()
  await expect(onglet.getByRole('article')).toHaveCount(0)
})

test.describe('en anglais', () => {
  test.use({ locale: 'en-GB' })

  for (const { lien, titre, fragment } of [
    { lien: 'Legal notice', titre: 'Legal notice', fragment: '#mentions-legales' },
    { lien: 'Privacy', titre: 'Privacy', fragment: '#confidentialite' },
  ]) {
    test(`« ${lien} » : du pied, sans défaut, retour à l’accueil anglais`, async ({ page }) => {
      await page.goto(ACCUEIL)
      await expect(page).toHaveURL(/\/en\/$/)
      await page.getByRole('contentinfo').getByRole('link', { name: lien }).click()
      await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible()
      expect(page.url()).toContain(`/en/${fragment}`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await sansDebordement(page)
      await sansDefaut(page, `${titre} (en)`)

      await page.getByRole('link', { name: /Back to the home page/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Set up the draw' })).toBeVisible()
    })
  }
})

// Captures pour relecture visuelle : CAPTURES_LEGAL=<dossier> npx playwright test legal
test('captures', async ({ page }, info) => {
  const dossier = process.env.CAPTURES_LEGAL
  test.skip(!dossier, 'captures à la demande')
  if (info.project.name === 'ordinateur') await page.setViewportSize({ width: 1440, height: 900 })
  for (const { fragment } of PAGES) {
    await page.goto(`${ACCUEIL}${fragment}`)
    await page.getByRole('heading', { level: 1 }).waitFor()
    await page.screenshot({
      path: `${dossier}/${info.project.name}-${fragment.slice(1)}.png`,
      fullPage: true,
    })
  }
})
