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
/** Clés de test publiques de Cloudflare (toujours valide, toujours refusée…) : jamais en production. */
const CLE_DE_TEST = /^[123]x0{31}AA$/
/** Les clés de test répondent pour cet hôte fictif : seul le développement l'attend. */
const HOTE_DE_TEST = 'example.com'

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
  const hote = env.TURNSTILE_HOTE
  if (!secret || !hote) throw new Error('turnstile-non-configure')
  // Une clé de test posée en production par erreur désactiverait Turnstile sans bruit.
  if (CLE_DE_TEST.test(secret) && hote !== HOTE_DE_TEST) throw new Error('turnstile-cle-de-test')
  if (jeton === null || jeton === '' || jeton.length > LONGUEUR_MAX) {
    throw new ErreurHttp(403, 'verification-echouee')
  }
  let resultat: { success?: unknown; hostname?: unknown }
  try {
    const reponse = await appel(SITEVERIFY, {
      method: 'POST',
      body: new URLSearchParams({ secret, response: jeton, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    })
    if (!reponse.ok) throw new Error('siteverify-erreur')
    resultat = (await reponse.json()) as typeof resultat
  } catch {
    throw new ErreurHttp(503, 'verification-indisponible')
  }
  // Un jeton valide obtenu sur un autre site n'ouvre rien ici.
  if (resultat.success !== true || resultat.hostname !== hote) {
    throw new ErreurHttp(403, 'verification-echouee')
  }
}
