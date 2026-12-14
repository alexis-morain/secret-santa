import { expect, test } from '@playwright/test'
import { ACCUEIL, tirer } from './outils'

test('garder le groupe pour l’an prochain, le reprendre dans un autre navigateur', async ({
  page,
  browser,
}, info) => {
  await tirer(page, { noms: ['Alice', 'Bob', 'Chloé', 'David'], couples: [['Alice', 'Bob']] })
  const attente = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Garder ce groupe pour l’an prochain' }).click()
  const telechargement = await attente
  expect(telechargement.suggestedFilename()).toMatch(/^secret-santa-\d{4}\.json$/)
  const chemin = info.outputPath('groupe.json')
  await telechargement.saveAs(chemin)

  // Un autre navigateur, vide : l'organisateur l'an prochain.
  const autre = await browser.newContext({ locale: 'fr-FR' })
  const page2 = await autre.newPage()
  await page2.goto(ACCUEIL)
  await page2.getByLabel('Reprendre un groupe d’une année passée').setInputFiles(chemin)
  await expect(page2.getByText('Participants (4)')).toBeVisible()
  await expect(page2.getByText('Alice et Bob ne se tirent pas')).toBeVisible()
  await expect(page2.getByLabel('Pas la même personne que les années passées')).toBeChecked()
  await expect(page2.getByText(/4 paires déjà tirées/)).toBeVisible()
  await autre.close()
})
