import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { ACCUEIL, sansDebordement, sauterEnLigne } from './outils'

/**
 * La page « Avec un assistant IA » : trouvée depuis le pied de page de l'accueil, chargée à la
 * demande, sous la vraie CSP ; l'adresse du MCP se copie entière.
 */

const DOSSIER_CAPTURES = process.env.CAPTURES

test('depuis le pied de page : adresse du MCP copiée, étapes, compromis dit, accessible', async ({
  page,
  context,
  browserName,
}) => {
  sauterEnLigne(test, 'pas encore déployé en ligne : vérifié en local et en CI')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const charges: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('.js')) charges.push(r.url())
  })
  await page.goto(ACCUEIL)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // L'accueil n'emporte pas la page.
  expect(charges.some((u) => /\/AssistantIA-/.test(u))).toBe(false)

  await page
    .getByRole('navigation', { name: 'Autres façons de tirer' })
    .getByRole('link', { name: 'Avec un assistant IA' })
    .click()
  const titre = page.getByRole('heading', { level: 1, name: 'Avec un assistant IA' })
  await expect(titre).toBeVisible()
  await expect(titre).toBeFocused()
  await expect(page).toHaveTitle('Avec un assistant IA · Secret Santa')

  const adresse = new URL('/secretsanta/mcp', page.url()).href
  const bloc = page.getByRole('region', { name: 'L’adresse du serveur' })
  await expect(bloc.getByText(adresse, { exact: true })).toBeVisible()
  // Le presse-papiers ne se lit que dans Chromium (permission) : ailleurs, on clique sans relire.
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
  await bloc.getByRole('button', { name: 'Copier l’adresse' }).click()
  if (browserName === 'chromium') {
    await expect(bloc.getByRole('status')).toHaveText('Adresse copiée.')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(adresse)
  }
  await expect(
    page.getByText(`claude mcp add --transport http secret-santa ${adresse}`, { exact: true }),
  ).toBeVisible()
  await expect(page.getByText(/le temps de l’appel/)).toBeVisible()

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id} : ${n.target.join(' ')}`))).toEqual(
    [],
  )
  await sansDebordement(page)
  if (DOSSIER_CAPTURES) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: `${DOSSIER_CAPTURES}/390-assistant-ia.png`, fullPage: true })
  }
})

test('en anglais aussi, et le retour mène à l’accueil', async ({ page }) => {
  sauterEnLigne(test, 'pas encore déployé en ligne : vérifié en local et en CI')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${ACCUEIL}en/#assistant-ia`)
  await expect(page.getByRole('heading', { level: 1, name: 'With an AI assistant' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy the address' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'With an AI assistant' })).toBeHidden()
})
