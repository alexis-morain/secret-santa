import { expect, test, type Browser, type Page } from '@playwright/test'
import { liens, sauterEnLigne, tirer } from './outils'

/**
 * Quelqu'un arrive après le tirage, de bout en bout contre wrangler dev : le lien court de
 * celui qui cède ne change pas mais montre le nouveau, et le nouveau reçoit l'ancienne cible.
 */

const NOMS = ['Alice', 'Bastien', 'Chloé', 'David']

async function cibleDe(browser: Browser, url: string, nom: string) {
  const contexte = await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })
  const p: Page = await contexte.newPage()
  await p.goto(url)
  await expect(p.getByText(`Ce lien est pour ${nom}.`)).toBeVisible()
  await p.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
  const cible = (await p.locator('.nom-cible').innerText()).trim()
  const bandeau = await p.getByText(/Ta cible a changé/).count()
  await contexte.close()
  return { cible, bandeau }
}

test('ajout après le tirage : le lien de A reste, sa cible devient le nouveau', async ({
  browser,
  page,
}) => {
  sauterEnLigne(test)
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: NOMS, lieu: 'Chez Zoé' })
  const avant = await liens(page, NOMS)
  const urlAlice = avant.get('Alice') ?? ''
  const ancienne = await cibleDe(browser, urlAlice, 'Alice')
  expect(ancienne.bandeau).toBe(0)

  const bloc = page.getByRole('region', { name: /Quelqu’un arrive après le tirage/ })
  await bloc.getByLabel('Prénom de la personne qui arrive').fill('Zoé')
  await bloc.getByLabel(/Qui lui offre/).selectOption('Alice')
  await bloc.getByRole('button', { name: 'Ajouter au tirage' }).click()
  await expect(bloc.getByRole('status')).toContainText('Zoé est dans le tirage')
  await expect(
    page.getByRole('group', { name: 'Alice' }).getByText('Cible changée, à prévenir'),
  ).toBeVisible()

  const apres = await liens(page, [...NOMS, 'Zoé'])
  expect(apres.get('Alice')).toBe(urlAlice)
  const nouvelle = await cibleDe(browser, urlAlice, 'Alice')
  expect(nouvelle).toEqual({ cible: 'Zoé', bandeau: 1 })
  const zoe = await cibleDe(browser, apres.get('Zoé') ?? '', 'Zoé')
  expect(zoe).toEqual({ cible: ancienne.cible, bandeau: 0 })
  // Les autres liens ne bougent pas.
  for (const nom of NOMS.slice(1)) expect(apres.get(nom)).toBe(avant.get(nom))
})

test('ajout après le tirage : serveur en panne, rien ne change', async ({ page }) => {
  sauterEnLigne(test)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: NOMS })
  await page.route('**/secretsanta/api/tirages/*/ajout', (route) => route.abort())
  const bloc = page.getByRole('region', { name: /Quelqu’un arrive après le tirage/ })
  await bloc.getByLabel('Prénom de la personne qui arrive').fill('Zoé')
  await bloc.getByLabel(/Qui lui offre/).selectOption('Alice')
  await bloc.getByRole('button', { name: 'Ajouter au tirage' }).click()
  await expect(bloc.getByRole('alert')).toContainText('Rien n’a changé')
  await expect(page.getByRole('group', { name: 'Zoé' })).toHaveCount(0)
  await expect(page.getByText('Cible changée, à prévenir')).toHaveCount(0)
})
