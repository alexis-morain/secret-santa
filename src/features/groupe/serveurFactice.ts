import { genererJeton } from '../../crypto/groupe'
import {
  ErreurApi,
  type Client,
  type EtatBrut,
  type Exclusions,
  type Fil,
  type MessageBrut,
  type Reglages,
} from './api'

/**
 * Un serveur en mémoire pour les tests de composants : mêmes formes de réponses
 * que le vrai (worker/), sans réseau. Il garde un journal de tout ce qui lui est envoyé,
 * pour vérifier qu'aucun clair n'a quitté le navigateur. Les vraies règles du serveur
 * sont testées dans worker/ ; les parcours complets, par Playwright contre wrangler dev.
 */
export function creerServeurFactice() {
  const journal: string[] = []
  const g = {
    id: 'G'.repeat(22),
    evenement: '',
    dateEvenement: null as string | null,
    reglages: { messagerie: true, maxParticipants: 20 } as Reglages,
    tire: false,
    /** « hasard », ou l'id de l'organisateur inscrit qui cède sa cible, tant que la place est ouverte. */
    placeTardive: null as string | null,
    organisateur: genererJeton(),
    participants: [] as {
      id: string
      jeton: string
      prenom: string
      idee: string | null
      clePublique: string
      cible: string | null
      changee?: boolean
      mail: string | null
      confirme: boolean
    }[],
    exclusions: [] as Exclusions,
    fils: new Map<string, { cleSanta: string; messages: MessageBrut[] }>(),
  }
  let compteur = 0
  const note = (...args: unknown[]) => journal.push(JSON.stringify(args))
  const participant = (jeton: string) => g.participants.find((p) => p.jeton === jeton)
  const exigerMembre = (jeton: string) => {
    if (jeton !== g.organisateur && !participant(jeton)) throw new ErreurApi(401, 'jeton')
  }
  const exigerOrga = (jeton: string) => {
    if (jeton !== g.organisateur) throw new ErreurApi(401, 'jeton')
  }
  const dernier = (cible: string | null) =>
    cible ? (g.fils.get(cible)?.messages.at(-1)?.n ?? 0) : 0

  const client: Client = {
    creer: async (corps, turnstile) => {
      note('creer', corps)
      note('turnstile', turnstile)
      g.evenement = corps.evenement
      g.dateEvenement = corps.dateEvenement ?? null
      g.reglages = corps.reglages
      return { id: g.id, jetonOrganisateur: g.organisateur }
    },
    modifierEvenement: async (_groupe, jeton, corps) => {
      exigerOrga(jeton)
      note('evenement', corps)
      g.evenement = corps.evenement
      g.dateEvenement = corps.dateEvenement ?? null
      return { ok: true }
    },
    rejoindre: async (_groupe, corps, turnstile) => {
      note('rejoindre', corps)
      note('turnstile', turnstile)
      if (g.tire && g.placeTardive === null) throw new ErreurApi(409, 'deja-tire')
      if (g.participants.length >= g.reglages.maxParticipants) throw new ErreurApi(409, 'complet')
      compteur += 1
      const p: (typeof g.participants)[number] = {
        id: compteur.toString(16).padStart(24, '0'),
        jeton: genererJeton(),
        prenom: corps.prenom,
        idee: corps.idee ?? null,
        clePublique: corps.clePublique,
        mail: corps.mail ?? null,
        confirme: false,
        cible: null,
      }
      if (g.tire) {
        // Le vrai serveur tire au hasard ; ici le premier inscrit, sans hasard.
        const a =
          g.placeTardive === 'hasard'
            ? g.participants[0]
            : g.participants.find((x) => x.id === g.placeTardive)
        if (!a) throw new ErreurApi(409, 'deja-tire')
        p.cible = a.cible
        a.cible = p.id
        a.changee = true
        g.placeTardive = null
      }
      g.participants.push(p)
      return { participant: p.id, jeton: p.jeton }
    },
    ouverture: async () => ({
      tire: g.tire,
      complet: g.participants.length >= g.reglages.maxParticipants,
      dateEvenement: g.dateEvenement,
      placeTardive: g.placeTardive !== null,
    }),
    etat: async (_groupe, jeton) => {
      exigerMembre(jeton)
      const moi = participant(jeton)
      const etat: EtatBrut = {
        evenement: g.evenement,
        dateEvenement: g.dateEvenement,
        reglages: g.reglages,
        tire: g.tire,
        inscrits: g.participants.length,
        placeTardive: g.placeTardive !== null,
        participants: g.participants.map(({ id, prenom, idee, clePublique }) => ({
          id,
          prenom,
          idee,
          clePublique,
        })),
        moi: {
          id: moi?.id ?? null,
          organisateur: jeton === g.organisateur,
          derniers: moi ? { donne: dernier(moi.cible), recu: dernier(moi.id) } : null,
          rappel: moi?.mail != null && moi.confirme,
          rappelEnAttente: moi?.mail != null && !moi.confirme,
          changee: moi?.changee === true,
        },
      }
      return etat
    },
    modifierMail: async (_groupe, jeton, { mail, langue }, turnstile) => {
      note('mail', { mail, langue })
      note('turnstile', turnstile)
      const p = participant(jeton)
      if (!p) throw new ErreurApi(401, 'jeton')
      p.mail = mail
      p.confirme = false
      return { ok: true }
    },
    retirerMail: async (_groupe, jeton) => {
      const p = participant(jeton)
      if (!p) throw new ErreurApi(401, 'jeton')
      p.mail = null
      return null
    },
    confirmerRappel: async (_groupe, id, secret) => {
      note('confirmer', { id, secret })
      const p = g.participants.find((x) => x.id === id)
      if (!p || !p.mail) throw new ErreurApi(401, 'jeton')
      p.confirme = true
      return null
    },
    desabonnerRappel: async (_groupe, id, secret) => {
      note('desabonner', { id, secret })
      const p = g.participants.find((x) => x.id === id)
      if (p) p.mail = null
      return null
    },
    modifierIdee: async (_groupe, jeton, idee) => {
      note('idee', idee)
      const p = participant(jeton)
      if (!p) throw new ErreurApi(401, 'jeton')
      p.idee = idee
      return { ok: true }
    },
    lireExclusions: async (_groupe, jeton) => {
      exigerOrga(jeton)
      return { exclusions: g.exclusions }
    },
    definirExclusions: async (_groupe, jeton, exclusions) => {
      exigerOrga(jeton)
      g.exclusions = exclusions
      return { ok: true }
    },
    tirer: async (_groupe, jeton) => {
      exigerOrga(jeton)
      if (g.tire) throw new ErreurApi(409, 'deja-tire')
      if (g.participants.length < 2) throw new ErreurApi(422, 'tirage-impossible', 'trop-peu')
      // Décalage d'un cran : une permutation valide, sans hasard (le vrai tirage est testé dans worker/).
      g.participants.forEach(
        (p, i) => (p.cible = g.participants[(i + 1) % g.participants.length]?.id ?? null),
      )
      g.tire = true
      return { tire: true }
    },
    placeTardive: async (_groupe, jeton, cede, jetonParticipant) => {
      exigerOrga(jeton)
      note('place-tardive', cede)
      if (!g.tire) throw new ErreurApi(409, 'pas-tire')
      if (cede === 'moi') {
        const moi = g.participants.find((p) => p.jeton === jetonParticipant)
        if (!moi) throw new ErreurApi(401, 'jeton')
        g.placeTardive = moi.id
      } else {
        g.placeTardive = cede
      }
      return { ok: true }
    },
    maCible: async (_groupe, jeton) => {
      const p = participant(jeton)
      if (!p) throw new ErreurApi(401, 'jeton')
      if (!p.cible) throw new ErreurApi(409, 'pas-tire')
      return { cible: p.cible }
    },
    retirer: async (_groupe, jeton, id) => {
      exigerOrga(jeton)
      if (g.tire) throw new ErreurApi(409, 'deja-tire')
      g.participants = g.participants.filter((p) => p.id !== id)
      g.exclusions = g.exclusions.filter((e) => e.de !== id && e.pour !== id)
      return null
    },
    seDesinscrire: async (_groupe, jeton) => {
      const p = participant(jeton)
      if (!p) throw new ErreurApi(401, 'jeton')
      g.participants = g.participants.filter((x) => x !== p)
      return null
    },
    effacer: async (_groupe, jeton) => {
      exigerOrga(jeton)
      g.participants = []
      return null
    },
    ecrire: async (_groupe, jeton, corps) => {
      note('ecrire', corps)
      const p = participant(jeton)
      if (!p?.cible) throw new ErreurApi(409, 'pas-tire')
      const cible = (corps.fil as Fil) === 'donne' ? p.cible : p.id
      let fil = g.fils.get(cible)
      if (!fil) {
        if (corps.fil === 'recu' || !corps.cleSanta) throw new ErreurApi(409, 'fil-vide')
        fil = { cleSanta: corps.cleSanta, messages: [] }
        g.fils.set(cible, fil)
      }
      const n = (fil.messages.at(-1)?.n ?? 0) + 1
      fil.messages.push({
        n,
        sens: corps.fil === 'donne' ? 'santa' : 'cible',
        contenu: corps.contenu,
        creeLe: 0,
      })
      return { n }
    },
    lireMessages: async (_groupe, jeton, fil, apres = 0) => {
      const p = participant(jeton)
      if (!p?.cible) throw new ErreurApi(409, 'pas-tire')
      const fils = g.fils.get(fil === 'donne' ? p.cible : p.id)
      return {
        cleSanta: fils?.cleSanta ?? null,
        messages: (fils?.messages ?? []).filter((m) => m.n > apres),
      }
    },
  }
  return { client, groupe: g, journal }
}

export type ServeurFactice = ReturnType<typeof creerServeurFactice>
