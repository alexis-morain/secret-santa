import { expect, test } from '@playwright/test'
import { ACCUEIL, liens, sauterEnLigne } from './outils'

test.describe('navigateur en anglais', () => {
  test.use({ locale: 'en-GB' })

  test('arrive sur /en/, tire au sort, et le lien s’ouvre en anglais', async ({
    page,
    context,
  }) => {
    sauterEnLigne(test)
    await page.goto(ACCUEIL)
    await expect(page).toHaveURL(/\/secretsanta\/en\/$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up the draw')

    const champ = page.getByLabel('Participant name')
    for (const nom of ['Alice', 'Bob', 'Chloé']) {
      await champ.fill(nom)
      await champ.press('Enter')
    }
    await page.getByRole('button', { name: 'Draw names' }).click()
    await expect(page.getByRole('heading', { name: 'Names drawn' })).toBeVisible()

    const url = (await liens(page, ['Alice'])).get('Alice') ?? ''
    expect(url).toContain('/secretsanta/en/#2.')

    const onglet = await context.newPage()
    await onglet.emulateMedia({ reducedMotion: 'reduce' })
    await onglet.goto(url)
    await expect(onglet.getByText('This link is for Alice.', { exact: false })).toBeVisible()
    await onglet.getByRole('button', { name: 'Unfold the note' }).click()
    await expect(onglet.getByRole('heading', { name: 'You’re buying a present for' })).toBeVisible()
    // Changer de langue sur sa page de révélation garde le papier.
    await onglet.getByRole('link', { name: 'Français' }).click()
    await expect(onglet.getByText('Ce lien est pour Alice.', { exact: false })).toBeVisible()
  })

  test('le choix du français est retenu', async ({ page }) => {
    await page.goto(ACCUEIL)
    await page.getByRole('link', { name: 'Français' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prépare le tirage')
    await page.goto(ACCUEIL)
    await expect(page).toHaveURL(/\/secretsanta\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prépare le tirage')
  })
})

test('la page /en/ est servie telle quelle, en anglais dès le HTML', async ({ request }) => {
  const reponse = await request.get(`${ACCUEIL}en/`)
  expect(reponse.status()).toBe(200)
  const html = await reponse.text()
  expect(html).toContain('<html lang="en">')
  expect(html).toContain('Draw names for your Secret Santa online')
})
