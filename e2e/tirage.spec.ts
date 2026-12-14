import { expect, test } from '@playwright/test'
import { ACCUEIL, liens, sansDebordement, tirer, sauterEnLigne } from './outils'

const NOMS = ['Alice', 'Bastien', 'Chloé', 'David', 'Émilie', 'Farid']
const COUPLES: [string, string][] = [
  ['Alice', 'Bastien'],
  ['Chloé', 'David'],
]
const conjoint = (nom: string) =>
  COUPLES.flatMap(([a, b]) => (a === nom ? [b] : b === nom ? [a] : []))[0]

test('6 personnes, 2 couples : chaque lien montre une cible valide, et un rechargement garde tout', async ({
  page,
  context,
}) => {
  sauterEnLigne(test)
  await tirer(page, { noms: NOMS, couples: COUPLES, lieu: 'Chez Zoé', budget: '20 €' })
  await sansDebordement(page)
  const parNom = await liens(page, NOMS)

  const cibles: string[] = []
  for (const [nom, url] of parNom) {
    expect(url.startsWith(`${ACCUEIL}#2.`)).toBe(true)
    for (const autre of NOMS) expect(url).not.toContain(autre)

    const onglet = await context.newPage()
    // Le bouton cadeau tremble sans fin : Playwright attend un élément immobile.
    await onglet.emulateMedia({ reducedMotion: 'reduce' })
    await onglet.goto(url)
    await expect(onglet.getByText(`Ce lien est pour ${nom}.`)).toBeVisible()
    await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
    await expect(onglet.locator('.nom-cible')).not.toBeEmpty()
    const cible = (await onglet.locator('.nom-cible').innerText()).trim()
    await expect(onglet.getByText('Chez Zoé')).toBeVisible()
    await sansDebordement(onglet)
    await onglet.close()

    expect(NOMS).toContain(cible)
    expect(cible).not.toBe(nom)
    expect(cible).not.toBe(conjoint(nom))
    cibles.push(cible)
  }
  expect(new Set(cibles).size).toBe(NOMS.length)

  await page.reload()
  // Turnstile se charge d'abord (réseau) : jusqu'à 8 s avant le repli sur les liens longs.
  await expect(page.getByRole('heading', { name: /Tirage prêt/ })).toBeVisible({ timeout: 20_000 })
  expect(await liens(page, NOMS)).toEqual(parNom)
})

test('mode soirée : chacun voit sa cible à son tour sur le même téléphone', async ({ page }) => {
  await tirer(page, { noms: NOMS, couples: COUPLES, lieu: 'Chez Zoé' })
  await page.getByRole('button', { name: /Mode soirée/ }).click()
  await sansDebordement(page)

  const cibles: string[] = []
  for (const nom of NOMS) {
    await page.getByRole('button', { name: nom, exact: true }).click()
    await expect(page.getByRole('heading', { name: `Tu es bien ${nom}\u00a0?` })).toBeVisible()
    await page.getByRole('button', { name: 'Oui, c’est moi' }).click()
    await expect(page.getByTestId('cible')).not.toBeEmpty()
    const cible = (await page.getByTestId('cible').innerText()).trim()
    await sansDebordement(page)
    await page.getByRole('button', { name: 'J’ai vu, je cache' }).click()
    await expect(page.getByTestId('cible')).toHaveCount(0)
    expect(cible).not.toBe(nom)
    expect(cible).not.toBe(conjoint(nom))
    cibles.push(cible)
  }
  expect(new Set(cibles).size).toBe(NOMS.length)
  await expect(page.getByText('Tout le monde a vu sa cible. Bonne soirée !')).toBeVisible()

  // Rechargement en pleine soirée : on revient à la liste, pas aux liens.
  await page.reload()
  await expect(page.getByText('6 sur 6 ont vu leur cible')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Tirage prêt/ })).toHaveCount(0)
})

test('les exclusions impossibles sont signalées avant le tirage', async ({ page }) => {
  await page.goto(ACCUEIL)
  const champ = page.getByLabel('Nom du participant')
  for (const nom of ['Alice', 'Bob']) {
    await champ.fill(nom)
    await champ.press('Enter')
  }
  await page.getByLabel('Qui', { exact: true }).selectOption('Alice')
  await page.getByLabel('Personne à ne pas tirer').selectOption('Bob')
  await page.getByRole('button', { name: 'Ajouter l’exclusion' }).click()
  await expect(page.getByRole('alert')).toContainText('ne peut offrir à personne')
  await expect(page.getByRole('button', { name: /Lancer le tirage/ })).toBeDisabled()
})

test('un ancien lien Base64 de 2025 s’ouvre encore', async ({ page }) => {
  const mission = { pour: 'Zoé', date: '2025-12-24', budget: '20€', lieu: 'Chez Maman', notes: '' }
  const code = Buffer.from(JSON.stringify(mission), 'utf8').toString('base64')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${ACCUEIL}?data=${code}`)
  await page.getByRole('button', { name: /Déplier le papier/ }).click()
  await expect(page.locator('.nom-cible')).toHaveText('Zoé')
  await expect(page.getByText('Le 24 décembre 2025')).toBeVisible()
})
