import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { ACCUEIL, sansDebordement } from './outils'

/** La page de soutien : trouvée depuis le pied de page, sous la vraie CSP, sans requête tierce. */
test('depuis le pied de page : quatre liens, aucune requête tierce, accessible', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const tierces: string[] = []
  const origine = new URL(ACCUEIL).origin
  page.on('request', (r) => {
    if (!r.url().startsWith(origine) && !r.url().startsWith('data:')) tierces.push(r.url())
  })
  await page.goto(ACCUEIL)
  await page
    .getByRole('navigation', { name: 'Soutenir le projet' })
    .getByRole('link', { name: 'Soutenir' })
    .click()
  const titre = page.getByRole('heading', { level: 1, name: 'Soutenir Secret Santa' })
  await expect(titre).toBeVisible()
  await expect(page).toHaveTitle('Soutenir Secret Santa · Secret Santa')
  for (const nom of ['GitHub Sponsors', 'Ko-fi', 'Buy Me a Coffee', 'PayPal'])
    await expect(page.getByRole('link', { name: nom })).toBeVisible()
  await sansDebordement(page)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])
  // Seul Cloudflare Turnstile peut être appelé par l'appli ailleurs : jamais ici.
  expect(tierces).toEqual([])
})
