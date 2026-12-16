import { createMcpHandler } from 'agents/mcp/server'
import { creerServeurMcp } from './serveur'

/**
 * `/secretsanta/mcp` : MCP distant public (Streamable HTTP, sans état, sans compte). Hors de
 * l'API Hono : le protocole a ses propres réponses, ses propres erreurs et son CORS.
 */

export const CHEMIN_MCP = '/secretsanta/mcp'

/** Un appel d'outil porte au plus 100 prénoms et 2450 exclusions : bien en dessous. */
const CORPS_MAX = 256 * 1024

const json = (statut: number, corps: unknown, entetes: Record<string, string> = {}) =>
  Response.json(corps, { status: statut, headers: { 'Cache-Control': 'no-store', ...entetes } })

export async function repondreMcp(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  /** Le limiteur par adresse (celui du Worker, qui connaît aussi l'interrupteur des e2e locaux). */
  autoriser: (ip: string) => Promise<boolean>,
): Promise<Response> {
  let suite = request
  if (request.method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'inconnue'
    if (!(await autoriser(ip))) {
      return json(
        429,
        {
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Too many requests, retry in a minute.' },
          id: null,
        },
        { 'Retry-After': '60' },
      )
    }
    // Le corps est lu ici, borné, puis rendu au protocole : un corps trop gros ne le traverse pas.
    const annonce = Number(request.headers.get('Content-Length') ?? 0)
    const corps = annonce > CORPS_MAX ? null : await request.text()
    if (corps === null || corps.length > CORPS_MAX) {
      return json(413, {
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Request too large.' },
        id: null,
      })
    }
    suite = new Request(request, { body: corps })
  }
  const traiter = createMcpHandler(() => creerServeurMcp(env), {
    route: CHEMIN_MCP,
    // Le site (la route du Worker), l'adresse publique réglée (dev, préproduction) et le poste local.
    allowedHostnames: [
      'alexis.morain.fr',
      new URL(env.URL_PUBLIQUE).hostname,
      'localhost',
      '127.0.0.1',
    ],
    // Aucun détail : une erreur peut porter des données (prénoms) que les journaux ne doivent pas garder.
    onerror: () => console.error(JSON.stringify({ message: 'erreur-mcp' })),
  })
  const reponse = await traiter(suite, env, ctx)
  const entetes = new Headers(reponse.headers)
  entetes.set('Cache-Control', 'no-store')
  return new Response(reponse.body, { status: reponse.status, headers: entetes })
}
