import { expect, test, type Browser, type Page } from '@playwright/test'
import { ACCUEIL, sauterEnLigne } from './outils'

/**
 * Mode « chacun s'inscrit » : une personne arrive après le tirage. L'organisateur ouvre une place
 * et choisit qui cède sa cible ; la première inscrite la prend, la suivante est refusée.
 */

async function nouveauNavigateur(browser: Browser, modele: Page): Promise<Page> {
  const taille = modele.viewportSize()
  const info = test.info().project.use
  const contexte = await browser.newContext({
    locale: 'fr-FR',
    reducedMotion: 'reduce',
    ...(taille && { viewport: taille }),
    ...(info.userAgent && { userAgent: info.userAgent }),
    ...(info.isMobile !== undefined && { isMobile: info.isMobile }),
    ...(info.hasTouch !== undefined && { hasTouch: info.hasTouch }),
  })
  return contexte.newPage()
}

async function lienDInvitation(page: Page, nomDeLaRegion: RegExp | string): Promise<string> {
  const lien = page
    .getByRole('region', { name: nomDeLaRegion })
    .getByRole('link', { name: 'WhatsApp' })
  await expect(lien).toBeVisible({ timeout: 20_000 })
  const href = await lien.getAttribute('href')
  const url = /https?:\/\/\S+/.exec(decodeURIComponent((href ?? '').split('text=')[1] ?? ''))?.[0]
  if (!url) throw new Error('Pas de lien d’invitation')
  return url
}

function de(inscrits: Map<string, Page>, nom: string): Page {
  const p = inscrits.get(nom)
  if (!p) throw new Error(`Pas de navigateur pour ${nom}`)
  return p
}

async function cibleDe(page: Page): Promise<string> {
  await page.reload()
  await page.getByRole('button', { name: 'Déplier le papier' }).click()
  return (await page.locator('.nom-cible').innerText()).trim()
}

test('une place ouverte après le tirage : le nouveau reçoit la cible de celle qui la cède', async ({
  browser,
  page,
}) => {
  sauterEnLigne(test)
  test.setTimeout(180_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })

  await page.goto(ACCUEIL)
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  await page.getByLabel('Lieu', { exact: true }).fill('Chez Maman')
  // La vérification anti-robot se charge quand son cadre entre à l'écran.
  await page.getByRole('button', { name: 'Créer le groupe' }).scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Créer le groupe' }).click()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible({ timeout: 20_000 })
  const invitation = await lienDInvitation(page, 'Lien d’invitation')

  // L'organisateur participe aussi : c'est lui qui pourra céder sa propre cible.
  const form = page.getByRole('form', { name: 'Je participe aussi' })
  await form.getByLabel('Ton prénom').fill('Olivier')
  await form.getByRole('button', { name: 'Je m’inscris' }).click()
  await expect(page.getByText('Tu participes sous le prénom Olivier.')).toBeVisible({
    timeout: 20_000,
  })

  const inscrits = new Map<string, Page>()
  for (const nom of ['Alice', 'Bastien', 'Chloé']) {
    const p = await nouveauNavigateur(browser, page)
    await p.goto(invitation)
    await p.getByLabel('Ton prénom').fill(nom)
    await p.getByRole('button', { name: 'Je m’inscris' }).click()
    await expect(p.getByRole('heading', { name: 'Ton Secret Santa' })).toBeVisible({
      timeout: 20_000,
    })
    inscrits.set(nom, p)
  }
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Inscrits (4 sur 20)' })).toBeVisible()
  await page.getByRole('button', { name: 'Lancer le tirage' }).click()
  await expect(page.getByRole('heading', { name: 'Tirage fait' })).toBeVisible()

  // La page personnelle d'Olivier, ouverte dans son propre navigateur.
  const lienOlivier = await page.getByRole('link', { name: 'Ouvrir ma page' }).getAttribute('href')
  const olivier = await nouveauNavigateur(browser, page)
  await olivier.goto(new URL(lienOlivier ?? '', page.url()).toString())
  inscrits.set('Olivier', olivier)

  const avant = new Map<string, string>()
  for (const [nom, p] of inscrits) avant.set(nom, await cibleDe(p))

  // Après le tirage, l'invitation reste fermée.
  const ferme = await nouveauNavigateur(browser, page)
  await ferme.goto(invitation)
  await expect(ferme.getByText(/Le tirage est déjà fait, on ne peut plus s’inscrire/)).toBeVisible()

  // L'organisateur ouvre une place : il ne peut céder que sa propre cible, ou laisser le hasard.
  const bloc = page.getByRole('region', { name: /Quelqu’un arrive après le tirage/ })
  const choix = bloc.getByLabel(/Qui lui cède sa cible/)
  await expect(choix.locator('option')).toHaveText([
    'Choisis',
    'Moi (je lui cède ma cible)',
    'Au hasard (personne ne saura qui)',
  ])
  await choix.selectOption({ label: 'Moi (je lui cède ma cible)' })
  await bloc.getByRole('button', { name: 'Ouvrir une place' }).click()
  await expect(bloc.getByText(/Une place est ouverte/)).toBeVisible()
  const lienPlace = await lienDInvitation(page, /Quelqu’un arrive après le tirage/)
  expect(lienPlace).toBe(invitation)

  const eva = await nouveauNavigateur(browser, page)
  await eva.goto(invitation)
  await expect(eva.getByText(/l’organisateur t’a gardé une place/)).toBeVisible()
  await eva.getByLabel('Ton prénom').fill('Eva')
  await eva.getByRole('button', { name: 'Je m’inscris' }).click()
  await expect(eva.getByRole('button', { name: 'Déplier le papier' })).toBeVisible({
    timeout: 20_000,
  })

  // La place est prise : le lien se referme pour la suivante.
  const retard = await nouveauNavigateur(browser, page)
  await retard.goto(invitation)
  await expect(
    retard.getByText(/Le tirage est déjà fait, on ne peut plus s’inscrire/),
  ).toBeVisible()

  // Olivier offre à Eva, Eva offre à l'ancienne cible d'Olivier, les autres ne changent pas.
  expect(await cibleDe(olivier)).toBe('Eva')
  await expect(olivier.getByText(/Ta cible a changé/)).toBeVisible()
  expect(await cibleDe(eva)).toBe(avant.get('Olivier'))
  await expect(eva.getByText(/Ta cible a changé/)).toHaveCount(0)
  for (const nom of ['Alice', 'Bastien', 'Chloé']) {
    const p = de(inscrits, nom)
    expect(await cibleDe(p)).toBe(avant.get(nom))
    await expect(p.getByText(/Ta cible a changé/)).toHaveCount(0)
  }

  // L'organisateur n'a plus de place ouverte et ne voit toujours aucune paire.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Inscrits (5 sur 20)' })).toBeVisible()
  await expect(page.getByText(/Une place est ouverte/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ouvrir une place' })).toBeVisible()
})
