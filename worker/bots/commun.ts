import type { ResultatEnvoi } from './clients'
import { messagePrive, textesBot } from './textes'
import type { ActionBot, EnvoiPrive, EtatPartie, LangueBot, Plateforme } from './types'
import { MIN_INSCRITS } from './types'

/**
 * Ce que Telegram et Discord partagent : lire un bouton, juger qui a le droit de quoi, jouer
 * l'action sur la partie, écrire en privé. Chaque plateforme n'apporte que son transport.
 */

const ACTIONS = /^ss:([A-Za-z0-9_-]{8}):([jqtar])$/

/** Les données d'un bouton (`ss:<partie>:<action>`) ; null pour tout le reste. */
export function lireAction(data: unknown): { id: string; action: ActionBot } | null {
  const m = typeof data === 'string' ? ACTIONS.exec(data) : null
  return m ? { id: m[1] ?? '', action: (m[2] ?? '') as ActionBot } : null
}

export type Partie = ReturnType<Env['PARTIES']['getByName']>

export interface Acteur {
  id: string
  /** Ses formes de nom, par préférence : la première libre est prise. */
  noms: string[]
  langue: LangueBot
  /** Administrateur du salon (appel à la plateforme, ou permissions de l'interaction). */
  admin: () => Promise<boolean>
}

export interface Transport {
  plateforme: Plateforme
  envoyerPrive(id: string, texte: string): Promise<ResultatEnvoi>
  /** Telegram : avant de tirer, qui peut recevoir un message privé ? Absent : pas de pré-vérification. */
  verifier?(ids: string[]): Promise<Map<string, 'ok' | 'ferme' | 'limite'>>
  /** Neutralise un nom avant de l'écrire dans un message (Discord : markdown et mentions). */
  echapper?: (texte: string) => string
}

export type Issue =
  | { type: 'refus'; texte: string }
  | { type: 'ok'; toast?: string }
  /** Telegram : on ne tire pas encore. `manquants` doivent ouvrir le bot ; `attente` : réessayer. */
  | { type: 'avis'; manquants: string[]; attente: boolean }

export function messageRefus(
  code: string,
  etat: EtatPartie,
  langue: LangueBot,
  echapper: (t: string) => string = (t) => t,
): string {
  const t = textesBot(langue)
  switch (code) {
    case 'interdit':
      return t.seulOrganisateur(echapper(etat.organisateur.nom))
    case 'tiree':
      return t.dejaTiree
    case 'pas-tiree':
      return t.pasTiree
    case 'complet':
      return t.complet
    case 'trop-peu':
      return t.trop_peu
    default:
      return t.partieFinie
  }
}

/** Au plus `limite` travaux à la fois, résultats dans l'ordre. */
export async function enParallele<T, R>(
  elements: readonly T[],
  limite: number,
  travail: (e: T) => Promise<R>,
): Promise<R[]> {
  const sortie: R[] = new Array<R>(elements.length)
  let suivant = 0
  const ouvrier = async () => {
    while (suivant < elements.length) {
      const i = suivant++
      sortie[i] = await travail(elements[i] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, elements.length) }, ouvrier))
  return sortie
}

/**
 * Peut-on jouer cette action maintenant ? Sans rien changer. `refus` : le texte à montrer à celui
 * qui l'a demandée ; `admin` : s'il agit en administrateur (à donner au Durable Object).
 */
export async function valider(
  action: ActionBot,
  etat: EtatPartie,
  acteur: Acteur,
  echapper: (t: string) => string = (t) => t,
): Promise<{ refus: string | null; admin: boolean }> {
  const t = textesBot(acteur.langue)
  if (etat.etat === 'annulee') return { refus: t.partieFinie, admin: false }
  if (etat.etat === 'tiree' && action !== 'r') return { refus: t.dejaTiree, admin: false }
  let admin = false
  if (['t', 'a', 'r'].includes(action) && acteur.id !== etat.organisateur.id) {
    admin = await acteur.admin()
    if (!admin) {
      return { refus: t.seulOrganisateur(echapper(etat.organisateur.nom)), admin }
    }
  }
  if (action === 't' && etat.inscrits.length < MIN_INSCRITS) return { refus: t.trop_peu, admin }
  if (action === 'r' && etat.etat !== 'tiree') return { refus: t.pasTiree, admin }
  return { refus: null, admin }
}

/** Écrit en privé à chacun (5 à la fois) et retient qui l'a reçu, ou pourquoi pas. */
export async function envoyerPrives(
  env: Env,
  partie: Partie,
  etat: EtatPartie,
  envois: EnvoiPrive[],
  transport: Transport,
): Promise<void> {
  const echapper = transport.echapper ?? ((t: string) => t)
  await enParallele(envois, 5, async (e) => {
    const texte = messagePrive(
      e.langue,
      echapper(e.cible),
      etat.budget,
      etat.date,
      env.URL_PUBLIQUE,
    )
    const r = await transport.envoyerPrive(e.id, texte)
    if (r.ok) await partie.marquerEnvoye(e.id)
    else await partie.marquerEchec(e.id, r.raison)
  })
}

/** Joue une action déjà validée. */
export async function executer(
  env: Env,
  partie: Partie,
  etat: EtatPartie,
  action: ActionBot,
  acteur: Acteur,
  admin: boolean,
  transport: Transport,
): Promise<Issue> {
  const t = textesBot(acteur.langue)
  const echapper = transport.echapper ?? ((x: string) => x)
  const refus = (code: string): Issue => ({
    type: 'refus',
    texte: messageRefus(code, etat, acteur.langue, echapper),
  })
  const droit = { par: acteur.id, admin }
  switch (action) {
    case 'j': {
      const r = await partie.rejoindre({ id: acteur.id, noms: acteur.noms, langue: acteur.langue })
      return r.ok ? { type: 'ok', toast: t.inscritOk } : refus(r.code)
    }
    case 'q': {
      const r = await partie.quitter(acteur.id)
      return r.ok ? { type: 'ok', toast: t.retire } : refus(r.code)
    }
    case 'a': {
      const r = await partie.annuler(droit)
      return r.ok ? { type: 'ok' } : refus(r.code)
    }
    case 't': {
      if (transport.verifier) {
        const acces = await transport.verifier(etat.inscrits.map((i) => i.id))
        const manquants = etat.inscrits.filter((i) => acces.get(i.id) === 'ferme').map((i) => i.nom)
        if (manquants.length > 0) return { type: 'avis', manquants, attente: false }
        if (etat.inscrits.some((i) => acces.get(i.id) === 'limite')) {
          return { type: 'avis', manquants: [], attente: true }
        }
      }
      const r = await partie.tirer(droit)
      if (!r.ok) return refus(r.code)
      await envoyerPrives(env, partie, etat, r.envois, transport)
      return { type: 'ok' }
    }
    case 'r': {
      const r = await partie.aRenvoyer(droit)
      if (!r.ok) return refus(r.code)
      await envoyerPrives(env, partie, etat, r.envois, transport)
      return { type: 'ok' }
    }
  }
}
