/** Client de l'API du mode inscription (voir docs/protocole.md). Tout ce qu'il envoie est déjà chiffré. */

export class ErreurApi extends Error {
  constructor(
    readonly statut: number,
    readonly code: string,
    readonly raison?: string,
  ) {
    super(code)
  }
}

export interface Reglages {
  messagerie: boolean
  maxParticipants: number
}

export interface Derniers {
  donne: number
  recu: number
}

export interface EtatBrut {
  evenement: string
  dateEvenement: string | null
  reglages: Reglages
  tire: boolean
  inscrits: number
  /** Une place est ouverte après le tirage (jamais qui cède sa cible). */
  placeTardive: boolean
  participants: { id: string; prenom: string; idee: string | null; clePublique: string }[]
  moi: {
    id: string | null
    organisateur: boolean
    derniers: Derniers | null
    rappel: boolean
    rappelEnAttente: boolean
    /** Ma cible a changé parce que quelqu'un a pris une place après le tirage. */
    changee: boolean
  }
}

export interface MessageBrut {
  n: number
  sens: 'santa' | 'cible'
  contenu: string
  creeLe: number
}

export type Fil = 'donne' | 'recu'
export type Exclusions = { de: string; pour: string }[]

type Appel = (url: string, init: RequestInit) => Promise<Response>

export function creerClient(
  appel: Appel = (u, i) => fetch(u, i),
  base = `${import.meta.env.BASE_URL}api`,
) {
  async function requete<T>(
    methode: string,
    chemin: string,
    { jeton, corps, turnstile }: { jeton?: string; corps?: unknown; turnstile?: string } = {},
  ): Promise<T> {
    const entetes = new Headers()
    if (jeton) entetes.set('Authorization', `Bearer ${jeton}`)
    if (turnstile) entetes.set('X-Turnstile', turnstile)
    if (corps !== undefined) entetes.set('Content-Type', 'application/json')
    let reponse: Response
    try {
      reponse = await appel(`${base}${chemin}`, {
        method: methode,
        headers: entetes,
        ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      })
    } catch {
      throw new ErreurApi(0, 'reseau')
    }
    if (reponse.status === 204) return null as T
    let json: unknown
    try {
      json = await reponse.json()
    } catch {
      throw new ErreurApi(reponse.status, 'interne')
    }
    if (!reponse.ok) {
      const e = (json ?? {}) as { erreur?: unknown; raison?: unknown }
      throw new ErreurApi(
        reponse.status,
        typeof e.erreur === 'string' ? e.erreur : 'interne',
        typeof e.raison === 'string' ? e.raison : undefined,
      )
    }
    return json as T
  }

  const g = (groupe: string) => `/groupes/${groupe}`
  return {
    /** `turnstile` : le jeton de vérification anti-robot (voir features/commun/turnstile.ts). */
    creer: (
      corps: { evenement: string; dateEvenement?: string; reglages: Reglages },
      turnstile: string,
    ) =>
      requete<{ id: string; jetonOrganisateur: string }>('POST', '/groupes', { corps, turnstile }),
    /** L'organisateur change les infos de l'événement (chiffrées) et sa date (en clair) : les rappels suivent. */
    modifierEvenement: (
      groupe: string,
      jeton: string,
      corps: { evenement: string; dateEvenement?: string },
    ) => requete<{ ok: true }>('PUT', `${g(groupe)}/evenement`, { jeton, corps }),
    rejoindre: (
      groupe: string,
      corps: {
        prenom: string
        idee?: string
        clePublique: string
        mail?: string
        langue?: 'fr' | 'en'
        /** Le prénom en clair, pour le seul mail de confirmation : le serveur ne le garde pas. */
        prenomMail?: string
      },
      turnstile: string,
    ) =>
      requete<{ participant: string; jeton: string }>('POST', `${g(groupe)}/participants`, {
        corps,
        turnstile,
      }),
    /** Adresse des rappels (facultative) : ajoutée ou remplacée, gardée en clair pour l'envoi. */
    modifierMail: (
      groupe: string,
      jeton: string,
      corps: { mail: string; langue: 'fr' | 'en'; prenomMail?: string },
      turnstile: string,
    ) => requete<{ ok: true }>('PUT', `${g(groupe)}/moi/mail`, { jeton, corps, turnstile }),
    retirerMail: (groupe: string, jeton: string) =>
      requete<null>('DELETE', `${g(groupe)}/moi/mail`, { jeton }),
    /** Depuis le mail : le seul secret du mail suffit. */
    desabonnerRappel: (groupe: string, participant: string, secret: string) =>
      requete<null>('POST', `${g(groupe)}/rappels/${participant}/${secret}`),
    /** Depuis le mail de confirmation : le seul secret du mail suffit. */
    confirmerRappel: (groupe: string, participant: string, secret: string) =>
      requete<null>('POST', `${g(groupe)}/confirmations/${participant}/${secret}`),
    /** Sans jeton : le groupe accepte-t-il encore des inscrits ? */
    ouverture: (groupe: string) =>
      requete<{
        tire: boolean
        complet: boolean
        dateEvenement: string | null
        placeTardive: boolean
      }>('GET', `${g(groupe)}/ouverture`),
    etat: (groupe: string, jeton: string) => requete<EtatBrut>('GET', g(groupe), { jeton }),
    modifierIdee: (groupe: string, jeton: string, idee: string | null) =>
      requete<{ ok: true }>('PUT', `${g(groupe)}/moi/idee`, { jeton, corps: { idee } }),
    lireExclusions: (groupe: string, jeton: string) =>
      requete<{ exclusions: Exclusions }>('GET', `${g(groupe)}/exclusions`, { jeton }),
    definirExclusions: (groupe: string, jeton: string, exclusions: Exclusions) =>
      requete<{ ok: true }>('POST', `${g(groupe)}/exclusions`, { jeton, corps: { exclusions } }),
    tirer: (groupe: string, jeton: string) =>
      requete<{ tire: true }>('POST', `${g(groupe)}/tirage`, { jeton }),
    /**
     * Après le tirage : ouvre une place ou la referme (`null`). « moi » : l'organisateur cède sa
     * propre cible et le prouve avec le jeton de son participant ; « hasard » : le serveur tire.
     */
    placeTardive: (
      groupe: string,
      jeton: string,
      cede: 'moi' | 'hasard' | null,
      jetonParticipant?: string,
    ) =>
      requete<{ ok: true }>('POST', `${g(groupe)}/place-tardive`, {
        jeton,
        corps: cede === 'moi' ? { cede, jetonParticipant } : { cede },
      }),
    maCible: (groupe: string, jeton: string) =>
      requete<{ cible: string }>('GET', `${g(groupe)}/moi/cible`, { jeton }),
    retirer: (groupe: string, jeton: string, participant: string) =>
      requete<null>('DELETE', `${g(groupe)}/participants/${participant}`, { jeton }),
    seDesinscrire: (groupe: string, jeton: string) =>
      requete<null>('DELETE', `${g(groupe)}/moi`, { jeton }),
    effacer: (groupe: string, jeton: string) => requete<null>('DELETE', g(groupe), { jeton }),
    ecrire: (
      groupe: string,
      jeton: string,
      corps: { fil: Fil; contenu: string; cleSanta?: string },
    ) => requete<{ n: number }>('POST', `${g(groupe)}/messages`, { jeton, corps }),
    lireMessages: (groupe: string, jeton: string, fil: Fil, apres = 0) =>
      requete<{ cleSanta: string | null; messages: MessageBrut[] }>(
        'GET',
        `${g(groupe)}/messages?fil=${fil}&apres=${apres}`,
        { jeton },
      ),
  }
}

export type Client = ReturnType<typeof creerClient>
