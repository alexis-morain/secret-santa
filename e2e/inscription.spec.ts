import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { ACCUEIL, sansDebordement, sauterEnLigne } from './outils'

/**
 * Le mode « chacun s'inscrit lui-même », de bout en bout contre wrangler dev :
 * un organisateur et quatre inscrits, chacun dans son propre contexte de navigateur
 * (ni stockage ni cookies en commun), sous la vraie CSP et en mouvement réduit.
 */

const INVITES = ['Alice', 'Bastien', 'Chloé', 'David']
const TOUS = [...INVITES, 'Olivier']
const DOSSIER_CAPTURES = process.env.CAPTURES

async function auditer(page: Page, ecran: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const resume = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} : ${n.target.join(' ')} : ${n.any[0]?.message ?? v.help}`),
  )
  expect(resume, `écran ${ecran}`).toEqual([])
}

/** Toute violation de CSP subie par la page est notée. */
async function noterViolations(context: BrowserContext) {
  await context.addInitScript(() => {
    const w = window as unknown as { violations: string[] }
    w.violations = []
    document.addEventListener('securitypolicyviolation', (e) => {
      w.violations.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
}
const violations = (p: Page) =>
  p.evaluate(() => (window as unknown as { violations: string[] }).violations)

/** Mouvement réduit : rien de ce qui peut entrer en mouvement ne reste caché. */
async function toutEstVisible(page: Page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < h; y += 400) await page.evaluate((v) => window.scrollTo(0, v), y)
  const caches = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.revele, .entree, .attente, .nom-cible, .papier')]
      .filter((e) => Number(getComputedStyle(e).opacity) < 1)
      .map((e) => e.className),
  )
  expect(caches).toEqual([])
}

async function capturer(page: Page, nom: string) {
  if (!DOSSIER_CAPTURES) return
  const origine = page.viewportSize()
  for (const [largeur, hauteur] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width: largeur, height: hauteur })
    await page.waitForTimeout(150)
    await page.screenshot({ path: `${DOSSIER_CAPTURES}/${largeur}-${nom}.png`, fullPage: true })
  }
  if (origine) await page.setViewportSize(origine)
}

/** Un navigateur neuf (autre stockage) qui ressemble à celui du projet en cours. */
async function nouveauContexte(browser: Browser, modele: Page): Promise<BrowserContext> {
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
  await noterViolations(contexte)
  return contexte
}

/** L'invitation en entier, lue dans le bouton WhatsApp (l'affichage est tronqué). */
async function invitationDe(page: Page): Promise<string> {
  const href = await page
    .getByRole('region', { name: 'Lien d’invitation' })
    .getByRole('link', { name: 'WhatsApp' })
    .getAttribute('href')
  const message = decodeURIComponent((href ?? '').split('text=')[1] ?? '')
  const url = /https?:\/\/\S+/.exec(message)?.[0]
  if (!url) throw new Error('Pas de lien d’invitation')
  return url
}

interface Inscrit {
  nom: string
  page: Page
  lien: string
}

test('un organisateur et quatre inscrits : tirage, chacun sa cible, messages anonymes', async ({
  browser,
  page,
  context,
}) => {
  sauterEnLigne(test)
  test.setTimeout(120_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await noterViolations(context)
  const reponsesOrganisateur: string[] = []
  page.on('response', (r) => {
    if (r.url().includes('/secretsanta/api/')) {
      void r
        .text()
        .then((t) => reponsesOrganisateur.push(`${r.url()} ${t}`))
        .catch(() => undefined)
    }
  })

  // --- Organisateur : choix du mode, création ---
  await page.goto(ACCUEIL)
  await capturer(page, '1-accueil')
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  await expect(page.getByRole('heading', { name: 'Crée ton groupe' })).toBeVisible()
  await expect(
    page.getByText(/ne garde que des données qu’il ne peut pas lire/).first(),
  ).toBeVisible()
  await page.getByLabel('Lieu', { exact: true }).fill('Chez Maman')
  await page.getByLabel('Budget', { exact: true }).fill('20 €')
  await toutEstVisible(page)
  await auditer(page, 'création du groupe')
  await sansDebordement(page)
  await capturer(page, '2-creation')
  await page.getByRole('button', { name: 'Créer le groupe' }).click()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible()
  const invitation = await invitationDe(page)
  // Les liens secrets ne s'affichent pas sur sept lignes : début et fin, « Copier » donne le reste.
  for (const code of await page.locator('.lien-invitation code').allInnerTexts()) {
    expect(code.length).toBeLessThan(80)
  }
  expect(invitation).toMatch(/#g\.[\w-]{22}\.[\w-]{43}$/)

  // « Je participe aussi » : un second jeton, un lien personnel pour l'organisateur.
  const form = page.getByRole('form', { name: 'Je participe aussi' })
  await form.getByLabel('Ton prénom').fill('Olivier')
  await form.getByRole('button', { name: 'Je m’inscris' }).click()
  await expect(page.getByText('Tu participes sous le prénom Olivier.')).toBeVisible()

  // --- Quatre inscrits, chacun dans son navigateur ---
  const inscrits: Inscrit[] = []
  for (const nom of INVITES) {
    const ctx = await nouveauContexte(browser, page)
    const p = await ctx.newPage()
    await p.goto(invitation)
    await expect(p.getByRole('heading', { name: 'On t’invite à un Secret Santa' })).toBeVisible()
    if (nom === 'Alice') {
      await toutEstVisible(p)
      await auditer(p, 'invitation')
      await sansDebordement(p)
      await capturer(p, '3-invitation')
    }
    await p.getByLabel('Ton prénom').fill(nom)
    await p.getByLabel(/Ton idée de cadeau/).fill(`Idée de ${nom}`)
    await p.getByRole('button', { name: 'Je m’inscris' }).click()
    await expect(p.getByRole('heading', { name: 'Ton Secret Santa' })).toBeVisible()
    // Le lien personnel est l'adresse de la page elle-même.
    const lien = p.url()
    expect(lien).toMatch(/#p\./)
    expect(await p.locator('.lien-invitation code').innerText()).toContain('…')
    if (nom === 'Alice') {
      await toutEstVisible(p)
      await auditer(p, 'page personnelle, avant tirage')
      await capturer(p, '5-perso-attente')
    }
    inscrits.push({ nom, page: p, lien })
  }

  // --- Organisateur : inscrits, une exclusion, tirage ---
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Inscrits (5 sur 20)' })).toBeVisible()
  for (const nom of TOUS)
    await expect(page.locator('.chapeau .prenom', { hasText: nom })).toBeVisible()
  await page.getByLabel('Qui', { exact: true }).selectOption('Alice')
  await page.getByLabel('Personne à ne pas tirer').selectOption('Bastien')
  await page.getByRole('button', { name: 'Ajouter l’exclusion' }).click()
  await expect(page.getByText('Alice et Bastien ne se tirent pas')).toBeVisible()
  await toutEstVisible(page)
  await auditer(page, 'tableau de bord, avant tirage')
  await sansDebordement(page)
  await capturer(page, '4-organisateur')
  await page.getByRole('button', { name: 'Lancer le tirage' }).click()
  await expect(page.getByRole('heading', { name: 'Tirage fait' })).toBeVisible()
  await auditer(page, 'tableau de bord, après tirage')
  await capturer(page, '6-organisateur-tire')

  // L'organisateur n'a vu passer aucune paire : ni cible, ni message, ni jeton des autres.
  const tout = reponsesOrganisateur.join('\n')
  expect(tout).not.toContain('/cible')
  expect(tout).not.toContain('"cible"')
  for (const { page: p } of inscrits) {
    const jeton = await p.evaluate(() => localStorage.getItem('secret-santa:inscription:v1'))
    for (const part of (jeton ?? '').match(/"jeton":"([\w-]{43})"/g) ?? []) {
      expect(tout).not.toContain(part.slice(10, -1))
    }
  }

  // --- Chacun lit sa cible, et seulement la sienne ---
  const cibles = new Map<string, string>()
  for (const { nom, page: p } of inscrits) {
    await p.reload()
    await p.getByRole('button', { name: 'Déplier le papier' }).click()
    const cible = (await p.locator('.nom-cible').innerText()).trim()
    cibles.set(nom, cible)
    const texte = await p.locator('main').innerText()
    for (const autre of TOUS) {
      if (autre !== cible)
        expect(texte, `${nom} ne doit voir que ${cible}`).not.toMatch(new RegExp(`\\b${autre}\\b`))
    }
    // Olivier, l'organisateur, n'a pas donné d'idée : seuls les inscrits en ont une.
    if (cible !== 'Olivier') expect(texte).toContain(`Idée de ${cible}`)
  }
  // L'organisateur lit sa propre cible depuis son lien personnel.
  await page.getByRole('link', { name: 'Ouvrir ma page' }).click()
  await page.getByRole('button', { name: 'Déplier le papier' }).click()
  cibles.set('Olivier', (await page.locator('.nom-cible').innerText()).trim())

  for (const [nom, cible] of cibles) {
    expect(cible).not.toBe(nom)
    expect(TOUS).toContain(cible)
  }
  expect(new Set(cibles.values()).size).toBe(5)
  expect(cibles.get('Alice')).not.toBe('Bastien')
  expect(cibles.get('Bastien')).not.toBe('Alice')

  const alice = inscrits[0]?.page
  if (alice) {
    await toutEstVisible(alice)
    await auditer(alice, 'page personnelle, cible dépliée')
    await capturer(alice, '7-perso-cible')
  }

  // --- Messages anonymes : un Santa qui n'est pas l'organisateur, et sa cible ---
  const santa = inscrits.find((i) => {
    const c = cibles.get(i.nom)
    return c !== undefined && c !== 'Olivier'
  })
  expect(santa).toBeDefined()
  const cible = inscrits.find((i) => i.nom === cibles.get(santa?.nom ?? ''))
  expect(cible).toBeDefined()
  if (!santa || !cible) return

  await santa.page.getByRole('button', { name: /À ma cible/ }).click()
  await santa.page.getByLabel('Ton message').fill('Quelle taille de gants ?')
  await santa.page.getByRole('button', { name: 'Envoyer' }).click()
  await expect(santa.page.getByText('Quelle taille de gants ?')).toBeVisible()
  await expect(santa.page.getByText('Moi', { exact: true })).toBeVisible()

  await cible.page.reload()
  await cible.page.getByRole('button', { name: 'Déplier le papier' }).click()
  // Le fil qui a du nouveau est ouvert d'office, et le dit.
  await expect(cible.page.getByText('1 nouveau message', { exact: true })).toBeVisible()
  await capturer(cible.page, '8-messagerie-non-lu')
  await expect(cible.page.getByText('Quelle taille de gants ?')).toBeVisible()
  await expect(cible.page.getByText('Ton Santa', { exact: true })).toBeVisible()
  // Rien dans la messagerie ne dit qui est le Santa (il peut être la cible de sa cible : le reste de la page peut le nommer).
  await expect(cible.page.locator('.messagerie').getByText(santa.nom)).toHaveCount(0)
  await auditer(cible.page, 'messagerie')
  await sansDebordement(cible.page)
  await cible.page.getByLabel('Ton message').fill('Du M, merci !')
  await cible.page.getByRole('button', { name: 'Envoyer' }).click()
  await expect(cible.page.getByText('Du M, merci !')).toBeVisible()
  await capturer(cible.page, '9-messagerie')

  await santa.page.reload()
  await santa.page.getByRole('button', { name: 'Déplier le papier' }).click()
  await expect(santa.page.getByText('1 nouveau message', { exact: true })).toBeVisible()
  await expect(santa.page.getByText('Du M, merci !')).toBeVisible()
  await expect(santa.page.getByText('Quelle taille de gants ?')).toBeVisible()

  // Un retardataire ouvre l'invitation après le tirage : un message clair, pas de formulaire.
  const retard = await nouveauContexte(browser, page)
  const pRetard = await retard.newPage()
  await pRetard.goto(invitation)
  await expect(
    pRetard.getByText(/Le tirage est déjà fait, on ne peut plus s’inscrire/),
  ).toBeVisible()
  await expect(pRetard.getByLabel('Ton prénom')).toHaveCount(0)
  await toutEstVisible(pRetard)
  await auditer(pRetard, 'invitation après le tirage')
  await sansDebordement(pRetard)
  await capturer(pRetard, 'invitation-deja-tiree')

  // L'accueil en anglais, et l'en-tête « sans compte ».
  const accueilEn = await nouveauContexte(browser, page)
  const pEn = await accueilEn.newPage()
  await pEn.goto(`${ACCUEIL}en/`)
  await expect(pEn.locator('.marque-sous-titre')).toHaveText('Draw names with friends, no account')
  await expect(pEn.getByRole('link', { name: 'Everyone signs up themselves' })).toBeVisible()
  await capturer(pEn, 'accueil-en')
  await pEn.goto(ACCUEIL)
  await expect(pEn.locator('.marque-sous-titre')).toHaveText(
    'Tirage au sort entre amis, sans compte',
  )

  // Aucune violation de CSP nulle part, y compris sur les appels à l'API (connect-src 'self').
  for (const [i, p] of [page, ...inscrits.map((i) => i.page)].entries()) {
    expect(await violations(p), `page ${i} ${p.url().slice(0, 60)}`).toEqual([])
  }
})

test('un lien d’invitation coupé ou un groupe inconnu est expliqué, pas une page blanche', async ({
  page,
}) => {
  await page.goto(`${ACCUEIL}#g.${'A'.repeat(22)}.${'B'.repeat(43)}`)
  // L'invitation vérifie le groupe dès l'ouverture : pas de formulaire pour un groupe qui n'existe pas.
  await expect(page.getByLabel('Ton prénom')).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText(/n’existe plus|incomplet/)
  await page.goto(`${ACCUEIL}#g.coupé`)
  await expect(page.getByLabel('Nom du participant')).toBeVisible()
})
