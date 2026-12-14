import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { ACCUEIL, liens, sansDebordement, tirer, sauterEnLigne } from './outils'

/**
 * Liens courts du mode « J'écris les prénoms », de bout en bout contre wrangler dev :
 * le serveur garde des textes chiffrés, les clés restent dans les liens. Sous la vraie CSP.
 */

const NOMS = ['Alice', 'Bastien', 'Chloé', 'David', 'Émilie', 'Florent']

async function auditer(page: Page, ecran: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const resume = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} : ${n.target.join(' ')} : ${n.any[0]?.message ?? v.help}`),
  )
  expect(resume, `écran ${ecran}`).toEqual([])
}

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

/** Un navigateur neuf (autre stockage), en mouvement réduit, qui note ses requêtes vers l'API. */
async function nouveauContexte(browser: Browser, modele: Page, requetes: string[]) {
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
  contexte.on('request', (r) => {
    if (r.url().includes('/secretsanta/api/')) {
      requetes.push(`${r.method()} ${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`)
    }
  })
  return contexte
}

test('tirage de 6 : liens courts, chacun ouvre sa cible, rien de secret ne part au serveur', async ({
  browser,
  page,
  context,
}) => {
  sauterEnLigne(test)
  test.setTimeout(120_000)
  const requetes: string[] = []
  await noterViolations(context)
  page.on('request', (r) => {
    if (r.url().includes('/secretsanta/api/')) {
      requetes.push(`${r.method()} ${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`)
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: NOMS, lieu: 'Chez Zoé', budget: '20 €' })
  await expect(page.getByText(/liens courts n’ont pas pu être créés/)).toHaveCount(0)
  await auditer(page, 'résultats, liens courts')
  const urls = await liens(page, NOMS)

  const cibles = new Map<string, string>()
  const cles: string[] = []
  for (const [nom, url] of urls) {
    // Court : au plus 80 caractères, sous le domaine de production (le test tourne en local, plus court).
    const production = `https://alexis.morain.fr${new URL(url).pathname}${new URL(url).hash}`
    expect(production.length, nom).toBeLessThanOrEqual(80)
    expect(url).toMatch(/#2\.[\w-]{8}[0-9a-z]{1,2}\.[\w-]{22}$/)
    cles.push(url.split('.').at(-1) ?? '')

    const ctx = await nouveauContexte(browser, page, requetes)
    const p = await ctx.newPage()
    await p.goto(url)
    await expect(p.getByText(`Ce lien est pour ${nom}.`)).toBeVisible()
    if (nom === NOMS[0]) {
      await toutEstVisible(p)
      await auditer(p, 'lien court fermé')
    }
    await p.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
    const cible = (await p.locator('.nom-cible').innerText()).trim()
    cibles.set(nom, cible)
    if (nom === NOMS[0]) {
      await toutEstVisible(p)
      await auditer(p, 'lien court ouvert')
      await sansDebordement(p)
    }
    await expect(p.getByText('Chez Zoé')).toBeVisible()
    expect(await violations(p)).toEqual([])
    await ctx.close()
  }
  for (const [nom, cible] of cibles) {
    expect(cible).not.toBe(nom)
    expect(NOMS).toContain(cible)
  }
  expect(new Set(cibles.values()).size).toBe(NOMS.length)

  // Ce qui est parti au serveur : ni clé, ni prénom, ni lieu, ni budget.
  const envoye = requetes.join('\n')
  expect(requetes.some((r) => r.startsWith('POST') && r.includes('/tirages'))).toBe(true)
  for (const secret of [...cles, ...NOMS, 'Chez Zoé', '20 €']) {
    expect(envoye, `« ${secret} » ne doit jamais partir au serveur`).not.toContain(secret)
  }
  expect(await violations(page)).toEqual([])
})

test('serveur en panne : liens longs « #1. » sans perte, et un message court', async ({
  browser,
  page,
}) => {
  await page.route('**/secretsanta/api/tirages', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"erreur":"interne"}' }),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: NOMS.slice(0, 3) })
  await expect(page.getByText(/liens courts n’ont pas pu être créés/)).toBeVisible()
  await auditer(page, 'résultats, repli')
  const urls = await liens(page, NOMS.slice(0, 3))
  const ctx = await nouveauContexte(browser, page, [])
  const p = await ctx.newPage()
  await p.goto(urls.get('Alice') ?? '')
  expect(urls.get('Alice')).toContain('#1.')
  await p.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
  await expect(p.locator('.nom-cible')).not.toBeEmpty()
})

test('lien court : serveur injoignable, puis réessayer ; lien effacé ou inconnu', async ({
  browser,
  page,
}) => {
  sauterEnLigne(test)
  const requetes: string[] = []
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: NOMS.slice(0, 3) })
  const url = (await liens(page, NOMS.slice(0, 3))).get('Alice') ?? ''

  const ctx = await nouveauContexte(browser, page, requetes)
  const p = await ctx.newPage()
  await p.route('**/secretsanta/api/tirages/**', (route) => route.abort())
  await p.goto(url)
  await expect(p.getByRole('heading', { name: 'Le serveur ne répond pas' })).toBeVisible()
  await auditer(p, 'lien court, serveur injoignable')
  await p.unroute('**/secretsanta/api/tirages/**')
  await p.getByRole('button', { name: 'Réessayer' }).click()
  await expect(p.getByRole('button', { name: 'Déplier le papier' })).toBeVisible()

  // Un lien dont le tirage n'existe pas (effacé) : message d'expiration, pas de « Réessayer ».
  const inconnu = url.replace(/#2\.[\w-]{8}/, '#2.AAAAAAAA')
  await p.goto(inconnu)
  await p.reload()
  await expect(p.getByRole('heading', { name: 'Ce lien a expiré ou a été effacé' })).toBeVisible()
  await expect(p.getByRole('button', { name: 'Réessayer' })).toHaveCount(0)
  await auditer(p, 'lien court expiré')

  // « Refaire le tirage » efface l'ancien tirage du serveur : l'ancien lien expire.
  page.on('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Refaire le tirage' }).click()
  const apres = await nouveauContexte(browser, page, [])
  const q = await apres.newPage()
  await q.goto(url)
  await expect(q.getByRole('heading', { name: 'Ce lien a expiré ou a été effacé' })).toBeVisible()
  await page.goto(ACCUEIL)
})

test('serveur qui refuse le tirage (4xx) : liens longs et message exact', async ({ page }) => {
  sauterEnLigne(test)
  await page.route('**/secretsanta/api/tirages', (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: '{"erreur":"requete-invalide"}',
    }),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tirer(page, { noms: NOMS.slice(0, 3) })
  await expect(
    page.getByText(/Le serveur a refusé ce tirage : des liens plus longs ont été utilisés/),
  ).toBeVisible()
  await expect(page.getByText(/injoignable ou occupé/)).toHaveCount(0)
  expect((await liens(page, NOMS.slice(0, 3))).get('Alice')).toContain('#1.')
})

test('un texte chiffré publié a la même taille pour des prénoms de longueurs différentes', async ({
  page,
}) => {
  sauterEnLigne(test)
  const tailles: number[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/secretsanta/api/tirages')) {
      const { missions } = JSON.parse(r.postData() ?? '{}') as { missions: string[] }
      tailles.push(...missions.map((m) => m.length))
    }
  })
  await tirer(page, { noms: ['Al', 'Bo', 'Marie-Charlotte Delacroix-Beaumont'] })
  expect(tailles).toHaveLength(3)
  expect(new Set(tailles).size).toBe(1)
  // 256 octets de clair + vecteur 12 + étiquette 16 = 284 octets, soit 379 caractères en base64url.
  expect(tailles[0]).toBe(379)
})
