import { test } from '@playwright/test'
import { liens, tirer } from './outils'

// Captures pour relecture visuelle, lancées à la main : CAPTURES=1 npx playwright test captures
test.skip(!process.env.CAPTURES, 'captures à la demande')

test('captures', async ({ page, context }, info) => {
  const dossier = process.env.CAPTURES ?? '.'
  const nom = (n: string) => `${dossier}/${info.project.name}-${n}.png`
  const noms = [
    'Alice',
    'Bastien',
    'Chloé',
    'David',
    'Émilie',
    'Marie-Charlotte Delacroix-Beaumont',
  ]
  await page.goto('./')
  await page.screenshot({ path: nom('0-vide'), fullPage: true })
  await page.getByLabel('Nom du participant').fill('Alice')
  await page.getByLabel('Nom du participant').press('Enter')
  await page.getByLabel('Nom du participant').fill('alice')
  await page.getByLabel('Nom du participant').press('Enter')
  await page.screenshot({ path: nom('1-doublon'), fullPage: true })
  await tirer(page, {
    noms,
    couples: [['Alice', 'Bastien']],
    lieu: 'Chez Zoé',
    budget: '20 €',
  })
  await page.screenshot({ path: nom('2-resultats'), fullPage: true })
  const url = (await liens(page, noms)).get('Alice') ?? ''
  await page.getByRole('button', { name: /Mode soirée/ }).click()
  await page.screenshot({ path: nom('3-soiree'), fullPage: true })
  await page.getByRole('button', { name: 'Chloé', exact: true }).click()
  await page.getByRole('button', { name: 'Oui, c’est moi' }).click()
  await page.waitForTimeout(1200)
  await page.screenshot({ path: nom('4-soiree-cible'), fullPage: true })
  const onglet = await context.newPage()
  await onglet.emulateMedia({ reducedMotion: 'reduce' })
  await onglet.goto(url)
  await onglet.screenshot({ path: nom('5-lien-ferme'), fullPage: true })
  await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
  await onglet.waitForTimeout(700)
  await onglet.screenshot({ path: nom('6-lien-ouvert'), fullPage: true })
})
