import { expect, test, type APIRequestContext } from '@playwright/test'

/**
 * Le MCP public contre wrangler dev : initialize, tools/list, create_draw, puis le lien rendu
 * s'ouvre dans le site (même CSP) et montre bien la cible. Seul le début de l'adresse change :
 * le Worker local écrit l'adresse publique du site, le test la remplace par le serveur local.
 */

const NOMS = ['Alice', 'Bastien', 'Chloé', 'David']

async function rpc(request: APIRequestContext, methode: string, params: unknown, id = 1) {
  const r = await request.post('/secretsanta/mcp', {
    headers: { Accept: 'application/json, text/event-stream' },
    data: { jsonrpc: '2.0', id, method: methode, params },
  })
  expect(r.status()).toBe(200)
  const texte = await r.text()
  const ligne = texte.startsWith('{')
    ? texte
    : (texte
        .split('\n')
        .find((l) => l.startsWith('data: '))
        ?.slice(6) ?? 'null')
  return JSON.parse(ligne) as { result: any } // eslint-disable-line @typescript-eslint/no-explicit-any
}

test("un assistant tire par MCP : le lien s'ouvre et révèle la cible", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== 'ordinateur', 'protocole identique sur tous les appareils')

  const init = await rpc(request, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'e2e', version: '1' },
  })
  expect(init.result.serverInfo.name).toBe('secret-santa')

  const liste = await rpc(request, 'tools/list', {}, 2)
  expect(liste.result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
    'add_to_draw',
    'check_draw',
    'create_draw',
    'create_group',
    'delete_draw',
  ])

  const tirage = await rpc(
    request,
    'tools/call',
    {
      name: 'create_draw',
      arguments: {
        participants: NOMS,
        couples: [{ a: 'Alice', b: 'Bastien' }],
        lieu: 'Chez Chloé',
      },
    },
    3,
  )
  const { liens, id, jetonSuppression } = tirage.result.structuredContent as {
    liens: { participant: string; lien: string }[]
    id: string
    jetonSuppression: string
  }
  expect(liens.map((l) => l.participant)).toEqual(NOMS)

  const cibles: string[] = []
  for (const { participant, lien } of liens) {
    const local = new URL(lien)
    // Un lien ne se relit qu'au chargement : on repart d'une page vide.
    await page.goto('about:blank')
    await page.goto(`/secretsanta/${local.hash}`)
    await expect(page.getByText(`Ce lien est pour ${participant}.`)).toBeVisible()
    await page.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
    const cible = (await page.locator('.nom-cible').innerText()).trim()
    await expect(page.getByText('Chez Chloé')).toBeVisible()
    expect(cible).not.toBe(participant)
    cibles.push(cible)
  }
  expect([...cibles].sort()).toEqual([...NOMS].sort())

  // Élise arrive après le tirage : Alice lui cède sa cible, son lien garde la même adresse.
  const ajout = await rpc(
    request,
    'tools/call',
    {
      name: 'add_to_draw',
      arguments: {
        id,
        jeton: jetonSuppression,
        liens: liens.map((l) => l.lien),
        nouveau: 'Élise',
        donneur: 'Alice',
      },
    },
    5,
  )
  expect(ajout.result.isError).toBeUndefined()
  const lienElise = new URL(ajout.result.structuredContent.lien as string)
  await page.goto('about:blank')
  await page.goto(`/secretsanta/${lienElise.hash}`)
  await expect(page.getByText('Ce lien est pour Élise.')).toBeVisible()
  await page.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
  await expect(page.locator('.nom-cible')).toHaveText(cibles[0] ?? '')
  await page.goto('about:blank')
  await page.goto(`/secretsanta/${new URL(liens[0]?.lien ?? '').hash}`)
  await page.getByRole('button', { name: 'Déplier le papier' }).click({ force: true })
  await expect(page.locator('.nom-cible')).toHaveText('Élise')

  const efface = await rpc(
    request,
    'tools/call',
    { name: 'delete_draw', arguments: { id, jeton: jetonSuppression } },
    4,
  )
  expect(efface.result.isError).toBeUndefined()
  await page.goto('about:blank')
  await page.goto(`/secretsanta/${new URL(liens[0]?.lien ?? '').hash}`)
  await expect(
    page.getByRole('heading', { name: 'Ce lien a expiré ou a été effacé' }),
  ).toBeVisible()
})

test("le site et l'API répondent toujours à côté du MCP", async ({ request }) => {
  expect((await request.get('/secretsanta/')).status()).toBe(200)
  expect((await request.get('/secretsanta/api/tirages/AAAAAAAA/0')).status()).toBe(404)
  const get = await request.get('/secretsanta/mcp', { headers: { Accept: 'text/event-stream' } })
  expect(get.status()).toBe(405)
})
