import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server'
import { creerServeurMcp } from './serveur'

/**
 * `/secretsanta/mcp` : MCP distant public (Streamable HTTP, sans état, sans compte). Hors de
 * l'API Hono : le protocole a ses propres réponses et ses propres erreurs. Chargé à la demande
 * (voir `worker/index.ts`) : le SDK et zod ne pèsent pas sur le démarrage du reste de l'API.
 * Pas de CORS : les clients navigateur ne sont pas visés (les assistants appellent depuis leurs serveurs).
 */

/** Un corps plus gros est refusé (413) par le transport. Le pire appel (100 prénoms de 80 caractères, 2450 exclusions) fait environ 500 Ko. */
const CORPS_MAX = 512 * 1024

/** Les deux limiteurs du Worker, par adresse : `appel` pour tout POST, `creation` pour create_draw et create_group. */
export interface Limiteurs {
  appel: (ip: string) => Promise<boolean>
  creation: (ip: string) => Promise<boolean>
}

const json = (statut: number, corps: unknown, entetes: Record<string, string> = {}) =>
  Response.json(corps, { status: statut, headers: { 'Cache-Control': 'no-store', ...entetes } })

/** Le site, l'adresse publique réglée (dev, préproduction) et le poste local : rien d'autre. */
function originePermise(origine: string, env: Env): boolean {
  try {
    const hote = new URL(origine).hostname
    return [
      'alexis.morain.fr',
      new URL(env.URL_PUBLIQUE).hostname,
      'localhost',
      '127.0.0.1',
    ].includes(hote)
  } catch {
    return false
  }
}

export async function repondreMcp(
  request: Request,
  env: Env,
  /** Les limiteurs du Worker (qui connaît aussi l'interrupteur des e2e locaux). */
  limiteurs: Limiteurs,
): Promise<Response> {
  // Un navigateur annonce d'où il vient : seul le site (ou le poste local) peut appeler d'une page web.
  // Les clients des assistants appellent depuis un serveur, sans en-tête Origin.
  const origine = request.headers.get('Origin')
  if (origine !== null && !originePermise(origine, env)) {
    return json(403, {
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Invalid Origin.' },
      id: null,
    })
  }
  // Sans état : pas de flux serveur ni de session à fermer, seul POST répond.
  if (request.method !== 'POST') {
    return json(
      405,
      { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null },
      { Allow: 'POST' },
    )
  }
  const ip = request.headers.get('CF-Connecting-IP') ?? 'inconnue'
  if (!(await limiteurs.appel(ip))) {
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
  // Sans état : un serveur et un transport neufs par requête, réponses en JSON (pas de flux).
  const serveur = creerServeurMcp(env, () => limiteurs.creation(ip))
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    maxRequestBodySize: CORPS_MAX,
  })
  // Aucun détail : une erreur peut porter des données (prénoms) que les journaux ne doivent pas garder.
  transport.onerror = () => console.error(JSON.stringify({ message: 'erreur-mcp' }))
  await serveur.connect(transport)
  const reponse = await transport.handleRequest(request)
  const entetes = new Headers(reponse.headers)
  entetes.set('Cache-Control', 'no-store')
  return new Response(reponse.body, { status: reponse.status, headers: entetes })
}
