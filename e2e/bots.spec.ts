import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { ACCUEIL, EN_LIGNE, sansDebordement, sauterEnLigne } from './outils'

/**
 * La page « Avec Telegram ou Discord », contre wrangler dev (les e2e posent un nom de bot Telegram
 * et un identifiant d'application Discord de test : les liens d'ajout s'affichent).
 */

const DOSSIER_CAPTURES = process.env.CAPTURES

test('la page des bots se charge à la demande, dit ce que le bot voit, donne les liens', async ({
  page,
}) => {
  sauterEnLigne(test, 'pas encore déployé en ligne : vérifié en local et en CI')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const charges: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('.js')) charges.push(r.url())
  })
  await page.goto(ACCUEIL)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Ni l'accueil ni son script n'emportent la page des bots.
  expect(charges.some((u) => /\/Bots-/.test(u))).toBe(false)

  await page.goto(`${ACCUEIL}#bots`)
  await expect(page.getByRole('heading', { name: 'Avec Telegram ou Discord' })).toBeVisible()
  await expect(page.getByText(/lit les prénoms et garde les paires en clair/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ajouter sur Telegram' })).toHaveAttribute(
    'href',
    'https://t.me/SantaE2EBot',
  )
  await expect(page.getByRole('link', { name: 'Ajouter sur Discord' })).toHaveAttribute(
    'href',
    /client_id=1234567890/,
  )
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id} : ${n.target.join(' ')}`))).toEqual(
    [],
  )
  await sansDebordement(page)
  if (DOSSIER_CAPTURES) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: `${DOSSIER_CAPTURES}/390-bots-1-page.png`, fullPage: true })
  }
})

test('« Comment ça marche » du mode inscription renvoie vers la page des bots', async ({
  page,
}) => {
  sauterEnLigne(test, 'pas encore déployé en ligne : vérifié en local et en CI')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${ACCUEIL}#inscription`)
  await page.getByRole('link', { name: /Tu préfères Telegram ou Discord/ }).click()
  await expect(page.getByRole('heading', { name: 'Avec Telegram ou Discord' })).toBeVisible()
})

test('routes des bots : 503 sans secret, 401 sans signature, jamais une page ni une erreur obscure', async ({
  request,
}) => {
  test.skip(EN_LIGNE, 'vérifié sur le serveur de test, dont on connaît les variables')
  // Telegram : pas de secret de webhook sur le serveur de test, le bot est « non configuré ».
  const telegram = await request.post(`${ACCUEIL}api/telegram`, { data: { update_id: 1 } })
  expect(telegram.status()).toBe(503)
  expect(await telegram.json()).toEqual({ erreur: 'bot-non-configure' })
  // Discord : clé publique et (faux) jeton posés, une requête non signée est refusée.
  const discord = await request.post(`${ACCUEIL}api/discord`, { data: { type: 1 } })
  expect(discord.status()).toBe(401)
  expect(discord.headers()['content-type']).toContain('application/json')
})
