import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ACCUEIL, sansDebordement, sauterEnLigne } from './outils'

/**
 * « Modifier les infos » de la page organisateur, de bout en bout contre wrangler dev : replié
 * par défaut, chiffré à l'envoi (seule la date part en clair), les rappels suivent la date.
 */

const DOSSIER_CAPTURES = process.env.CAPTURES
const dans = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10)

async function auditer(page: Page, ecran: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const resume = violations.flatMap((v) => v.nodes.map((n) => `${v.id} : ${n.target.join(' ')}`))
  expect(resume, `écran ${ecran}`).toEqual([])
}

test('l’organisateur modifie date, lieu, budget et notes, chiffrés, puis le retrouve après rechargement', async ({
  page,
}) => {
  sauterEnLigne(test)
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const envois: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'PUT' && r.url().endsWith('/evenement')) envois.push(r.postData() ?? '')
  })
  await page.goto(ACCUEIL)
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  await page.getByLabel('Date', { exact: true }).fill(dans(20))
  await page.getByLabel('Lieu', { exact: true }).fill('Chez Maman')
  await page.getByRole('button', { name: 'Créer le groupe' }).click()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible()

  // Replié par défaut.
  const resume = page.getByText('Modifier les infos')
  await expect(page.getByRole('form', { name: 'Modifier les infos' })).toBeHidden()
  await resume.click()
  const form = page.getByRole('form', { name: 'Modifier les infos' })
  await expect(form.getByLabel('Lieu')).toHaveValue('Chez Maman')
  await expect(form.getByText(/Les rappels par mail suivent la nouvelle date/)).toBeVisible()
  await auditer(page, 'organisateur, Modifier les infos')
  await sansDebordement(page)

  await form.getByLabel('Lieu').fill('Au bureau')
  await form.getByLabel('Budget').fill('25 €')
  await form.getByLabel('Date').fill(dans(30))
  await form.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(form.getByText('Infos enregistrées.')).toBeVisible()
  if (DOSSIER_CAPTURES) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: `${DOSSIER_CAPTURES}/390-infos-1-modifier.png`, fullPage: true })
  }

  // Chiffré : ni lieu ni budget en clair, la date seule en clair.
  expect(envois).toHaveLength(1)
  expect(envois[0]).not.toContain('Au bureau')
  expect(envois[0]).not.toContain('25')
  expect(envois[0]).toContain(`"dateEvenement":"${dans(30)}"`)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible()
  await expect(page.getByText('Au bureau').first()).toBeVisible()
})
