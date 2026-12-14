/**
 * Turnstile (Cloudflare), côté navigateur : le script n'est chargé qu'au moment où une action
 * qui peut servir à abuser l'exige (créer un groupe, s'inscrire, ajouter une adresse mail,
 * publier un tirage), jamais sur l'accueil ni à l'ouverture d'un lien. La clé publique du widget
 * vient du Worker (`GET /api/config`) : elle change en dev sans reconstruire le site.
 */

const URL_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export interface ApiTurnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string
  remove(id: string): void
  reset(id: string): void
}

declare global {
  interface Window {
    turnstile?: ApiTurnstile
  }
}

export interface RappelsWidget {
  jeton(valeur: string): void
  /** Le jeton a expiré (5 minutes) : il faut un nouveau widget. */
  expire(): void
  /** Le script, la clé ou le widget n'ont pas marché. */
  echec(): void
}

export interface Verificateur {
  /** Rend le widget dans l'élément ; renvoie la fonction qui le retire. */
  monter(el: HTMLElement, rappels: RappelsWidget): () => void
  /**
   * Un jeton obtenu sans formulaire (publication d'un tirage) : un conteneur apparaît le temps
   * de la vérification, puis part. null si ça ne marche pas : l'appelant se replie sans attendre.
   */
  jetonDiscret(): Promise<string | null>
}

let chargement: Promise<ApiTurnstile> | null = null

/** Charge le script une seule fois ; un échec n'est pas gardé (on peut réessayer). */
export function chargerScript(delai = 10_000): Promise<ApiTurnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (chargement) return chargement
  chargement = new Promise<ApiTurnstile>((resoudre, rejeter) => {
    const echouer = (s?: HTMLScriptElement) => {
      s?.remove()
      chargement = null
      rejeter(new Error('turnstile-indisponible'))
    }
    const script = document.createElement('script')
    const minuteur = setTimeout(() => echouer(script), delai)
    script.src = URL_SCRIPT
    script.async = true
    script.onload = () => {
      clearTimeout(minuteur)
      if (window.turnstile) resoudre(window.turnstile)
      else echouer(script)
    }
    script.onerror = () => {
      clearTimeout(minuteur)
      echouer(script)
    }
    document.head.append(script)
  })
  return chargement
}

let cleEnMemoire: string | null = null

/** La clé publique du widget, donnée par le Worker. */
export async function lireCle(base = `${import.meta.env.BASE_URL}api`): Promise<string> {
  if (cleEnMemoire) return cleEnMemoire
  const r = await fetch(`${base}/config`)
  const json = (await r.json()) as { turnstile?: unknown }
  if (!r.ok || typeof json.turnstile !== 'string' || json.turnstile === '') {
    throw new Error('cle-turnstile-absente')
  }
  cleEnMemoire = json.turnstile
  return cleEnMemoire
}

export function creerVerificateur({
  charger = chargerScript,
  cle = lireCle,
  delaiDiscret = 8000,
}: {
  charger?: () => Promise<ApiTurnstile>
  cle?: () => Promise<string>
  delaiDiscret?: number
} = {}): Verificateur {
  const monter = (el: HTMLElement, rappels: RappelsWidget): (() => void) => {
    let actif = true
    let api: ApiTurnstile | null = null
    let id: string | null = null
    // La clé d'abord : sans elle (pas d'API, site servi seul), le script Cloudflare ne sert à rien.
    void cle()
      .then(async (sitekey) => [await charger(), sitekey] as const)
      .then(
        ([a, sitekey]) => {
          if (!actif) return
          api = a
          id = a.render(el, {
            sitekey,
            callback: (t: string) => actif && rappels.jeton(t),
            'expired-callback': () => actif && rappels.expire(),
            'error-callback': () => actif && rappels.echec(),
            'timeout-callback': () => actif && rappels.expire(),
          })
        },
        () => {
          if (actif) rappels.echec()
        },
      )
    return () => {
      actif = false
      if (api && id !== null) api.remove(id)
    }
  }

  const jetonDiscret = (): Promise<string | null> =>
    new Promise((resoudre) => {
      const conteneur = document.createElement('div')
      conteneur.className = 'verification-flottante'
      document.body.append(conteneur)
      let fini = false
      let nettoyer: () => void = () => {}
      const finir = (valeur: string | null) => {
        if (fini) return
        fini = true
        clearTimeout(minuteur)
        nettoyer()
        conteneur.remove()
        resoudre(valeur)
      }
      const minuteur = setTimeout(() => finir(null), delaiDiscret)
      nettoyer = monter(conteneur, {
        jeton: (t) => finir(t),
        expire: () => finir(null),
        echec: () => finir(null),
      })
    })

  return { monter, jetonDiscret }
}

/** Le vrai : script Cloudflare et clé du Worker. */
export const verificateurTurnstile = creerVerificateur()
