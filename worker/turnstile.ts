import { ErreurHttp } from './validation'

/**
 * Vérification Turnstile (Cloudflare) des actions qui peuvent servir à abuser : création de groupe,
 * inscription, ajout d'une adresse mail, publication d'un tirage. Le navigateur envoie le jeton
 * dans l'en-tête `X-Turnstile` ; le Worker le fait valider par siteverify avec le secret et
 * l'adresse IP du visiteur. Sans secret, c'est une erreur interne (jamais un passage libre).
 */

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
/** Un jeton Turnstile fait au plus 2048 caractères. */
const LONGUEUR_MAX = 2048

type Appel = (url: string, init: RequestInit) => Promise<Response>
let appelInjecte: Appel | null = null

/** Pour les tests : impose l'appel à siteverify (un faux), ou `null` pour le vrai. */
export function definirAppelTurnstile(appel: Appel | null): void {
  appelInjecte = appel
}

export async function verifierTurnstile(
  env: Env,
  jeton: string | null,
  ip: string,
  appel: Appel = appelInjecte ?? ((u, i) => fetch(u, i)),
): Promise<void> {
  const secret = env.TURNSTILE_SECRET
  if (!secret) throw new Error('turnstile-non-configure')
  if (jeton === null || jeton === '' || jeton.length > LONGUEUR_MAX) {
    throw new ErreurHttp(403, 'verification-echouee')
  }
  let succes: boolean
  try {
    const reponse = await appel(SITEVERIFY, {
      method: 'POST',
      body: new URLSearchParams({ secret, response: jeton, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    })
    if (!reponse.ok) throw new Error('siteverify-erreur')
    succes = ((await reponse.json()) as { success?: unknown }).success === true
  } catch {
    throw new ErreurHttp(503, 'verification-indisponible')
  }
  if (!succes) throw new ErreurHttp(403, 'verification-echouee')
}
