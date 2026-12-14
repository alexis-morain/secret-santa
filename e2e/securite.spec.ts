import { expect, test } from '@playwright/test'
import { ACCUEIL, liens, tirer } from './outils'

test('aucune violation de la politique de sécurité sur tout le parcours', async ({
  page,
  context,
}) => {
  // Chaque page note les violations de CSP qu'elle subit.
  await context.addInitScript(() => {
    const w = window as unknown as { violations: string[] }
    w.violations = []
    document.addEventListener('securitypolicyviolation', (e) => {
      w.violations.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  const reponse = await page.goto(ACCUEIL)
  expect(reponse?.headers()['content-security-policy']).toContain("default-src 'none'")
  expect(reponse?.headers()['referrer-policy']).toBe('no-referrer')

  await tirer(page, { noms: ['Alice', 'Bob', 'Chloé'], lieu: 'Chez Zoé' })
  const url = (await liens(page, ['Alice'])).get('Alice') ?? ''
  await page.getByRole('button', { name: 'Mode soirée' }).click()
  await page.getByRole('button', { name: 'Bob', exact: true }).click()
  await page.getByRole('button', { name: 'Oui, c’est moi' }).click()

  const onglet = await context.newPage()
  await onglet.goto(url)
  await onglet.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
  await expect(onglet.locator('.nom-cible')).not.toBeEmpty()

  for (const p of [page, onglet]) {
    expect(
      await p.evaluate(() => (window as unknown as { violations: string[] }).violations),
    ).toEqual([])
  }
})
