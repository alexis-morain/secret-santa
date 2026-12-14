import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ACCUEIL, liens, tirer } from './outils'

const NOMS = ['Alice', 'Bastien', 'Chloé']

async function auditer(page: Page, ecran: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const resume = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} : ${n.target.join(' ')} : ${n.any[0]?.message ?? v.help}`),
  )
  expect(resume, `écran ${ecran}`).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('écran organisateur, avant tirage', async ({ page }) => {
  await page.goto(ACCUEIL)
  const champ = page.getByLabel('Nom du participant')
  for (const nom of NOMS) {
    await champ.fill(nom)
    await champ.press('Enter')
  }
  await auditer(page, 'organisateur')
})

test('résultats, mode soirée et lien ouvert', async ({ page, context }) => {
  await tirer(page, { noms: NOMS, lieu: 'Chez Zoé' })
  await auditer(page, 'résultats')
  const url = (await liens(page, NOMS)).get('Alice') ?? ''

  await page.getByRole('button', { name: /Mode soirée/ }).click()
  await auditer(page, 'soirée, liste')
  await page.getByRole('button', { name: 'Bastien', exact: true }).click()
  await auditer(page, 'soirée, confirmation')
  await page.getByRole('button', { name: 'Oui, c’est moi' }).click()
  await auditer(page, 'soirée, cible')

  const onglet = await context.newPage()
  await onglet.emulateMedia({ reducedMotion: 'reduce' })
  await onglet.goto(url)
  // En ligne, le lien court se charge depuis le serveur : on audite l'écran une fois prêt.
  await onglet.getByRole('button', { name: /Déplier le papier/ }).waitFor()
  await auditer(onglet, 'lien fermé')
  await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
  await auditer(onglet, 'lien ouvert')
})

test('tout le parcours se fait au clavier', async ({ page, browserName, isMobile }) => {
  test.skip(isMobile || browserName !== 'chromium', 'clavier physique : ordinateur')
  await page.goto(ACCUEIL)
  await page.getByLabel('Nom du participant').focus()
  for (const nom of NOMS) {
    await page.keyboard.type(nom)
    await page.keyboard.press('Enter')
  }
  // Tab jusqu'au bouton de tirage, sans souris.
  const lancer = page.getByRole('button', { name: /Lancer le tirage/ })
  for (let i = 0; i < 30 && !(await lancer.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(lancer).toBeFocused()
  await page.keyboard.press('Enter')
  // Turnstile se charge d'abord (réseau) : jusqu'à 8 s avant le repli sur les liens longs.
  await expect(page.getByRole('heading', { name: /Tirage prêt/ })).toBeVisible({ timeout: 20_000 })
})
