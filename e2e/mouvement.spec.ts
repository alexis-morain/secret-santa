import { expect, test, type Page } from '@playwright/test'
import { ACCUEIL, liens, tirer } from './outils'

/** Tout ce qui peut entrer en mouvement est entièrement visible et à sa place. */
async function toutEstVisible(page: Page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight)
  // Parcourt la page : un contenu qui ne se révèle qu'au défilement serait resté caché.
  for (let y = 0; y < h; y += 400) await page.evaluate((v) => window.scrollTo(0, v), y)
  const cachés = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.revele, .entree, .attente, .nom-cible, .papier')]
      .filter((e) => {
        const s = getComputedStyle(e)
        return Number(s.opacity) < 1 || (s.transform !== 'none' && e.classList.contains('attente'))
      })
      .map((e) => e.className),
  )
  expect(cachés).toEqual([])
}

test('mouvement réduit : aucun contenu caché sur l’accueil', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(ACCUEIL)
  await expect(page.getByRole('heading', { name: 'Comment ça marche' })).toBeVisible()
  await toutEstVisible(page)
})

test('mouvement réduit : aucun contenu caché sur la page d’un lien', async ({ page, context }) => {
  const noms = ['Alice', 'Bastien', 'Chloé']
  await tirer(page, { noms })
  const url = (await liens(page, noms)).get('Alice') ?? ''
  const onglet = await context.newPage()
  await onglet.emulateMedia({ reducedMotion: 'reduce' })
  await onglet.goto(url)
  await expect(onglet.getByRole('button', { name: /Déplier le papier/ })).toBeVisible()
  await toutEstVisible(onglet)
  await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
  await expect(onglet.locator('.nom-cible')).toBeVisible()
  await toutEstVisible(onglet)
})

test('le papier déplié finit net : nom visible, sans rotation ni transparence', async ({
  page,
  context,
}) => {
  const noms = ['Alice', 'Bastien', 'Chloé']
  await tirer(page, { noms })
  const url = (await liens(page, noms)).get('Alice') ?? ''
  const onglet = await context.newPage()
  await onglet.goto(url)
  await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
  const nom = onglet.locator('.nom-cible')
  await expect(nom).toBeVisible()
  await onglet.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  )
  const etat = await onglet.evaluate(() => {
    const lire = (sel: string) => {
      const e = document.querySelector<HTMLElement>(sel)
      const s = e ? getComputedStyle(e) : null
      return {
        opacite: s?.opacity,
        transform: s?.transform,
        largeur: e?.getBoundingClientRect().width,
      }
    }
    return { papier: lire('.papier-revele'), nom: lire('.nom-cible') }
  })
  for (const e of [etat.papier, etat.nom]) {
    expect(e.opacite).toBe('1')
    // Pas de translation ni de rotation restante : « none » ou la matrice identité.
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(e.transform)
    expect(e.largeur ?? 0).toBeGreaterThan(100)
  }
  // Le pli se lit sur les bords du papier sans jamais barrer le nom :
  // deux encoches de 2 px de haut, chacune bien plus courte que le papier.
  const pli = await onglet.evaluate(() => {
    const papier = document.querySelector('.papier-revele') as Element
    const largeur = papier.getBoundingClientRect().width
    const encoche = (cote: '::before' | '::after') => {
      const s = getComputedStyle(papier, cote)
      return { hauteur: s.height, part: parseFloat(s.width) / largeur }
    }
    return [encoche('::before'), encoche('::after')]
  })
  for (const encoche of pli) {
    expect(encoche.hauteur).toBe('2px')
    expect(encoche.part).toBeLessThan(0.08)
  }
})

test('écrans de travail : pas de grande photo en pied, focus visible sur fond nuit', async ({
  page,
}) => {
  const noms = ['Alice', 'Bastien', 'Chloé']
  await page.goto(ACCUEIL)
  await expect(page.locator('.pied-photo')).toHaveCount(1)
  await page.getByLabel('Nom du participant').fill('Alice')
  await page.keyboard.press('Tab')
  const bouton = page.getByRole('button', { name: 'Ajouter', exact: true })
  await expect(bouton).toBeFocused()
  const contour = await bouton.evaluate((e) => {
    const s = getComputedStyle(e)
    return { largeur: s.outlineWidth, style: s.outlineStyle }
  })
  expect(contour).toEqual({ largeur: '3px', style: 'solid' })

  await tirer(page, { noms })
  await expect(page.locator('.pied-photo')).toHaveCount(0)
  await page.getByRole('button', { name: /Mode soirée/ }).click()
  await expect(page.locator('.pied-photo')).toHaveCount(0)
})

test('le dépliage fait jaillir des confettis, sans déborder de l’écran, puis ils s’effacent', async ({
  page,
  context,
}) => {
  const noms = ['Alice', 'Bastien', 'Chloé']
  await tirer(page, { noms })
  const url = (await liens(page, noms)).get('Alice') ?? ''
  const onglet = await context.newPage()
  await onglet.goto(url)
  await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
  const confettis = onglet.locator('.confettis')
  await expect(confettis).toHaveAttribute('aria-hidden', 'true')
  expect(await confettis.locator('span').count()).toBeGreaterThanOrEqual(20)
  // En plein éclat, mesuré sans dépendre de la vitesse de la machine : on fige
  // chaque confetti au sommet de sa trajectoire (45 % de l'animation).
  const enVol = await onglet.evaluate(() => {
    const eclats = document
      .getAnimations()
      .filter((a) => (a as CSSAnimation).animationName === 'eclat')
    for (const a of eclats) {
      const t = a.effect?.getComputedTiming()
      a.pause()
      a.currentTime = Number(t?.delay ?? 0) + Number(t?.duration ?? 0) * 0.45
    }
    const mesure = {
      eclats: eclats.length,
      visibles: [...document.querySelectorAll('.confettis span')].filter(
        (e) => Number(getComputedStyle(e).opacity) > 0.2,
      ).length,
      deborde: document.documentElement.scrollWidth > window.innerWidth,
    }
    for (const a of eclats) a.finish()
    return mesure
  })
  expect(enVol.eclats).toBeGreaterThanOrEqual(20)
  expect(enVol.visibles).toBeGreaterThan(10)
  expect(enVol.deborde).toBe(false)
  // Une seule fois : à la fin, plus rien ne bouge et tout est retombé.
  await onglet.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  )
  const restants = await onglet.evaluate(
    () =>
      [...document.querySelectorAll('.confettis span')].filter(
        (e) => Number(getComputedStyle(e).opacity) > 0,
      ).length,
  )
  expect(restants).toBe(0)
})

test('mouvement réduit : pas de confettis, le nom est là d’emblée', async ({ page, context }) => {
  const noms = ['Alice', 'Bastien', 'Chloé']
  await tirer(page, { noms })
  const url = (await liens(page, noms)).get('Alice') ?? ''
  const onglet = await context.newPage()
  await onglet.emulateMedia({ reducedMotion: 'reduce' })
  await onglet.goto(url)
  await onglet.getByRole('button', { name: /Déplier le papier/ }).click()
  await expect(onglet.locator('.nom-cible')).toBeVisible()
  await expect(onglet.locator('.confettis')).toBeHidden()
})

test('mode soirée : la cible aussi arrive avec ses confettis', async ({ page }) => {
  const noms = ['Alice', 'Bastien', 'Chloé']
  await tirer(page, { noms })
  await page.getByRole('button', { name: /Mode soirée/ }).click()
  await page.getByRole('button', { name: 'Bastien', exact: true }).click()
  await page.getByRole('button', { name: /Oui, c’est moi/ }).click()
  await expect(page.getByTestId('cible')).toBeVisible()
  expect(await page.locator('.confettis span').count()).toBeGreaterThanOrEqual(20)
  // Le papier bascule en 3D et l'éclat part : rien ne dépasse sur le côté.
  const deborde = await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      const t = a.effect?.getComputedTiming()
      a.pause()
      a.currentTime = Number(t?.delay ?? 0) + Number(t?.duration ?? 0) * 0.4
    }
    return document.documentElement.scrollWidth > window.innerWidth
  })
  expect(deborde).toBe(false)
})
