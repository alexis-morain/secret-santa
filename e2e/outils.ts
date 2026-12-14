import { expect, type Page } from '@playwright/test'

export const ACCUEIL =
  process.env.E2E_URL ?? `http://localhost:${process.env.E2E_PORT ?? '4173'}/secretsanta/`

export interface Groupe {
  noms: string[]
  couples?: [string, string][]
  lieu?: string
  budget?: string
}

/** Saisit le groupe et lance le tirage. */
export async function tirer(page: Page, { noms, couples = [], lieu, budget }: Groupe) {
  await page.goto(ACCUEIL)
  if (lieu) await page.getByLabel('Lieu', { exact: true }).fill(lieu)
  if (budget) await page.getByLabel('Budget', { exact: true }).fill(budget)
  const champ = page.getByLabel('Nom du participant')
  for (const nom of noms) {
    await champ.fill(nom)
    await champ.press('Enter')
  }
  for (const [a, b] of couples) {
    await page.getByLabel('Qui', { exact: true }).selectOption(a)
    await page.getByLabel('Personne à ne pas tirer').selectOption(b)
    await expect(page.getByLabel('Dans les deux sens (couple)')).toBeChecked()
    await page.getByRole('button', { name: 'Ajouter l’exclusion' }).click()
  }
  await page.getByRole('button', { name: /Lancer le tirage/ }).click()
  // Turnstile se charge d'abord (réseau) : jusqu'à 8 s avant le repli sur les liens longs.
  await expect(page.getByRole('heading', { name: /Tirage prêt/ })).toBeVisible({ timeout: 20_000 })
}

/** Le lien de chacun, lu dans son bouton WhatsApp (marche sur tous les navigateurs). */
export async function liens(page: Page, noms: string[]): Promise<Map<string, string>> {
  const resultat = new Map<string, string>()
  for (const nom of noms) {
    const href = await page
      .getByRole('group', { name: nom, exact: true })
      .getByRole('link', { name: 'WhatsApp' })
      .getAttribute('href')
    const message = decodeURIComponent((href ?? '').split('text=')[1] ?? '')
    const url = /https?:\/\/\S+/.exec(message)?.[0]
    if (!url) throw new Error(`Pas de lien pour ${nom}`)
    resultat.set(nom, url)
  }
  return resultat
}

/** Aucun contenu ne dépasse en largeur (défilement horizontal sur mobile). */
export async function sansDebordement(page: Page) {
  const { large, ecran } = await page.evaluate(() => ({
    large: document.documentElement.scrollWidth,
    ecran: window.innerWidth,
  }))
  expect(large).toBeLessThanOrEqual(ecran)
}

/** Sur le site en ligne (E2E_URL), le vrai Turnstile bloque les navigateurs automatisés. */
export const EN_LIGNE = Boolean(process.env.E2E_URL)

/**
 * Saute le test sur le site en ligne : il crée un groupe, inscrit, ajoute une adresse ou publie
 * un tirage, des écritures que Turnstile réel refuse à un navigateur piloté. Le parcours complet
 * est vérifié en local (clés de test) et la CI ; en ligne, c'est le repli sur liens longs qui l'est.
 */
export function sauterEnLigne(
  test: { skip: (condition: boolean, description: string) => void },
  raison = 'Turnstile réel : écriture refusée aux navigateurs automatisés',
) {
  test.skip(EN_LIGNE, raison)
}
