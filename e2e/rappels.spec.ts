import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ACCUEIL, sansDebordement, sauterEnLigne } from './outils'

/**
 * Rappels par mail, de bout en bout contre wrangler dev. Aucun envoi réel : sans clé Resend, le
 * Worker n'envoie rien (le client sans envoi). On vérifie ce que le navigateur envoie et ce
 * qu'il montre.
 */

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

/** Une adresse neuve à chaque essai : le plafond global (3 confirmations par 24 h) survit aux relances. */
const unique = `${Date.now()}${Math.floor(Math.random() * 1e6)}`
const adresseZoe = `zoe.${unique}@exemple.test`
const adresseZoe2 = `zoe2.${unique}@exemple.test`

const dans = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10)

test('adresse mail à l’inscription, rappels activés puis arrêtés, désinscription par le mail', async ({
  browser,
  page,
  context,
}) => {
  sauterEnLigne(test)
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const requetes: string[] = []
  context.on('request', (r) => {
    if (r.url().includes('/secretsanta/api/'))
      requetes.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`)
  })

  // Un groupe avec une date, créé comme l'organisateur le fait.
  await page.goto(ACCUEIL)
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  await expect(page.getByRole('heading', { name: 'Crée ton groupe' })).toBeVisible()
  await page.getByLabel('Date', { exact: true }).fill(dans(20))
  await page.getByRole('button', { name: 'Créer le groupe' }).click()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible()
  const href = await page
    .getByRole('region', { name: 'Lien d’invitation' })
    .getByRole('link', { name: 'WhatsApp' })
    .getAttribute('href')
  const invitation =
    /https?:\/\/\S+/.exec(decodeURIComponent((href ?? '').split('text=')[1] ?? ''))?.[0] ?? ''
  expect(invitation).toContain('#g.')

  // Une invitée laisse son adresse en s'inscrivant.
  const taille = page.viewportSize()
  const contexteInvitee = await browser.newContext({
    locale: 'fr-FR',
    reducedMotion: 'reduce',
    ...(taille && { viewport: taille }),
  })
  const invitee = await contexteInvitee.newPage()
  invitee.on('request', (r) => {
    if (r.url().includes('/secretsanta/api/'))
      requetes.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`)
  })
  await invitee.goto(invitation)
  await invitee.getByLabel('Ton prénom').fill('Zoé')
  const champ = invitee.getByLabel(/Ton adresse mail/)
  await expect(champ).toHaveAccessibleDescription(
    /confirmer ton adresse.*9 h.*en clair.*effacée après le rappel de la veille/,
  )
  await champ.fill(adresseZoe)
  await auditer(invitee, 'invitation avec le champ mail')
  await sansDebordement(invitee)
  await capturer(invitee, 'rappels-1-invitation')
  await invitee.getByRole('button', { name: 'Je m’inscris' }).click()
  await expect(invitee.getByRole('heading', { name: 'Ton Secret Santa' })).toBeVisible()

  // Le prénom est parti chiffré, l'adresse en clair : c'est dit, et c'est ce qui se passe.
  const inscription =
    requetes.find((r) => r.startsWith('POST') && r.includes('/participants')) ?? ''
  expect(inscription).toContain(adresseZoe)
  // Le prénom stocké part chiffré ; le clair ne sert qu'au mail de confirmation, le serveur ne le garde pas.
  expect(inscription).not.toContain('"prenom":"Zoé"')
  expect(inscription).toContain('"prenomMail":"Zoé"')

  // L'adresse attend sa confirmation : aucun rappel tant que le lien du mail n'est pas cliqué.
  const bloc = invitee.getByRole('region', { name: 'Rappels par mail' })
  await expect(bloc.getByText(/mail de confirmation/)).toBeVisible()
  await expect(bloc.getByText(/Rappels activés/)).toHaveCount(0)
  await expect(invitee.getByText(adresseZoe)).toHaveCount(0)
  await auditer(invitee, 'page personnelle avec rappels')
  await capturer(invitee, 'rappels-2-perso')

  await bloc.getByRole('button', { name: 'Ne plus recevoir de rappels' }).click()
  await expect(bloc.getByRole('button', { name: 'Activer les rappels' })).toBeVisible()
  await bloc.getByLabel(/Ton adresse mail/).fill(adresseZoe2)
  await bloc.getByRole('button', { name: 'Activer les rappels' }).click()
  await expect(bloc.getByText(/mail de confirmation/)).toBeVisible()
  await contexteInvitee.close()
})

test('page de désinscription du mail : rien à l’ouverture, un clic, lien périmé expliqué', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const requetes: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/secretsanta/api/')) requetes.push(r.method())
  })
  await page.goto(`${ACCUEIL}#r.${'A'.repeat(22)}.${'0'.repeat(24)}.${'B'.repeat(43)}`)
  await expect(page.getByRole('heading', { name: 'Rappels par mail' })).toBeVisible()
  // Un aperçu de lien ne désinscrit personne : aucune requête à l'ouverture.
  expect(requetes).toEqual([])
  await auditer(page, 'désinscription')
  await sansDebordement(page)
  await capturer(page, 'rappels-3-desinscription')
  await page.getByRole('button', { name: 'Ne plus recevoir de rappels' }).click()
  await expect(page.getByRole('alert')).toContainText(/n’est plus valable/)
  expect(requetes).toEqual(['POST'])
})

test('page de confirmation du mail : rien à l’ouverture, un clic, lien périmé expliqué', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const requetes: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/secretsanta/api/')) requetes.push(r.method())
  })
  await page.goto(`${ACCUEIL}#c.${'A'.repeat(22)}.${'0'.repeat(24)}.${'B'.repeat(43)}`)
  await expect(page.getByRole('heading', { name: 'Confirmer les rappels' })).toBeVisible()
  // Un aperçu de lien ne confirme rien : aucune requête à l'ouverture.
  expect(requetes).toEqual([])
  await auditer(page, 'confirmation')
  await sansDebordement(page)
  await capturer(page, 'rappels-4-confirmation')
  // (Le site en ligne peut encore avoir l'ancien texte de cette page : on accepte les deux.)
  await page.getByRole('button', { name: 'Oui, je confirme' }).click()
  await expect(page.getByRole('alert')).toContainText(/a déjà servi ou a expiré|n’est plus valable/)
  expect(requetes).toEqual(['POST'])
})

test('sans date d’événement, le champ mail n’est pas offert et le dit', async ({
  browser,
  page,
}) => {
  sauterEnLigne(test)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(ACCUEIL)
  await page.getByRole('link', { name: 'Chacun s’inscrit lui-même' }).click()
  // Le widget anti-robot démarre à la première interaction : comme une vraie personne, on touche le formulaire.
  await page.getByLabel('Lieu').click()
  await page.getByRole('button', { name: 'Créer le groupe' }).click()
  await expect(page.getByRole('heading', { name: 'Ton groupe' })).toBeVisible()
  const href = await page
    .getByRole('region', { name: 'Lien d’invitation' })
    .getByRole('link', { name: 'WhatsApp' })
    .getAttribute('href')
  const invitation =
    /https?:\/\/\S+/.exec(decodeURIComponent((href ?? '').split('text=')[1] ?? ''))?.[0] ?? ''
  const contexte = await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })
  const invitee = await contexte.newPage()
  await invitee.goto(invitation)
  await expect(invitee.getByLabel('Ton prénom')).toBeVisible()
  await expect(invitee.getByText(/Pas de date pour cet événement/)).toBeVisible()
  await expect(invitee.getByLabel(/Ton adresse mail/)).toHaveCount(0)
  await contexte.close()
})
