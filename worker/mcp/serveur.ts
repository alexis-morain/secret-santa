import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { IDENTIFIANT_TIRAGE, BORNES } from '../validation'
import {
  ajouterAuTirage,
  creerGroupe,
  creerTirage,
  ErreurOutil,
  supprimerTirage,
  verifierTirage,
} from './outils'
import { textesDe } from './textes'

/**
 * Le serveur MCP : les outils, leurs schémas et leurs descriptions (en anglais, les LLM les
 * choisissent mieux). Un serveur neuf par requête (sans état) ; la logique est dans `outils.ts`.
 */

const langue = z
  .enum(['fr', 'en'])
  .optional()
  .describe('Language of the messages and of the links (default: fr).')

const prenom = z.string().min(1).max(80)

const participants = z
  .array(prenom)
  .min(2)
  .max(BORNES.missionsMax)
  .describe('First names of everyone taking part (2 to 100, no duplicates).')

const exclusions = z
  .array(z.object({ de: prenom, pour: prenom }))
  .max(BORNES.exclusionsMax)
  .optional()
  .describe('One-way rules: "de" must not draw "pour". Names must be in participants.')

/**
 * Un couple : `{ a, b }`. L'ancienne forme `[a, b]` reste acceptée, mais en tableau de deux
 * prénoms et non en tuple : un tuple zod devient `prefixItems` (JSON Schema 2020-12), que
 * certains clients (OpenAI notamment) lisent mal.
 */
const couple = z.union([z.object({ a: prenom, b: prenom }), z.array(prenom).length(2)])

const couples = z
  .array(couple)
  .max(BORNES.missionsMax / 2)
  .optional()
  .describe(
    'Pairs of people who must not draw each other (excluded in both directions), each as {"a": name, "b": name}. Names must be in participants.',
  )

const details = {
  date: z.string().max(10).optional().describe('Event date, YYYY-MM-DD.'),
  lieu: z.string().max(80).optional().describe('Place of the exchange.'),
  budget: z.string().max(40).optional().describe('Budget, free text (e.g. "20 €").'),
  notes: z.string().max(600).optional().describe('Anything else the participants should know.'),
}

const texte = (contenu: string, structure: Record<string, unknown>, erreur = false) => ({
  content: [{ type: 'text' as const, text: contenu }],
  structuredContent: structure,
  ...(erreur && { isError: true }),
})

/**
 * Une réponse en deux blocs : ce que l'organisateur peut lire tel quel, puis une consigne courte
 * réservée au modèle (`audience: assistant`). La consigne complète est dans la description de l'outil.
 */
const pourOrganisateur = (
  contenu: string,
  consigne: string,
  structure: Record<string, unknown>,
) => ({
  content: [
    { type: 'text' as const, text: contenu },
    { type: 'text' as const, text: consigne, annotations: { audience: ['assistant' as const] } },
  ],
  structuredContent: structure,
})

/** Quand le serveur efface un tirage (même calcul que le site : `echeanceServeur`). */
const DELAI_EFFACEMENT =
  '30 days after the end of the event day (90 days after creation if there is no date)'

/** Une erreur de l'appelant se dit telle quelle ; une panne ne dit rien (une erreur peut porter un prénom). */
function enReponse(e: unknown) {
  if (e instanceof ErreurOutil) return texte(e.message, { erreur: e.message }, true)
  return texte(textesDe('fr').interne + ' / ' + textesDe('en').interne, { erreur: 'interne' }, true)
}

/**
 * `creationAutorisee` : le limiteur des créations (10 par minute et par adresse), appelé avant
 * `create_draw` et `create_group` : ils écrivent, les autres outils non.
 */
export function creerServeurMcp(env: Env, creationAutorisee: () => Promise<boolean>): McpServer {
  const limiterCreation = async (langue: 'fr' | 'en') => {
    if (!(await creationAutorisee())) throw new ErreurOutil(textesDe(langue).tropDeCreations)
  }
  const serveur = new McpServer(
    { name: 'secret-santa', version: '1.0.0' },
    {
      instructions:
        'Secret Santa draws. Each participant gets a private link that reveals only the person they give a gift to: send each link to its owner only, and do not open them. First names are processed during the call and never stored; only encrypted texts are kept by the server. Someone joining after the draw: add_to_draw, no need to redo the draw.',
    },
  )

  serveur.registerTool(
    'check_draw',
    {
      title: 'Check that a draw is possible',
      description:
        'Check whether a Secret Santa draw is possible with these participants and exclusions (couples, flatmates). Nothing is drawn or stored. Use it before create_draw when the rules are tight; if impossible, the reason names who blocks.',
      inputSchema: z.object({ participants, exclusions, couples, langue }),
      annotations: {
        title: 'Check that a draw is possible',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (entrees) => {
      try {
        const lg = entrees.langue ?? 'fr'
        const r = verifierTirage(entrees, lg)
        return r.possible
          ? texte(textesDe(lg).possible, { possible: true })
          : texte(r.raison, { possible: false, raison: r.raison })
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  serveur.registerTool(
    'create_draw',
    {
      title: 'Draw Secret Santa and get the links',
      description:
        'Run a Secret Santa draw and return one private link per participant. Each link shows its owner whom they give a gift to. Never open the links, never reveal or announce who gives to whom, and do not comment on the links. Hand the links to the organizer, who sends each person only their own link; if the user takes part themselves, do not comment on their link either. The assistant and its provider can see the names and the links: ask for pairs only if the organizer agreed to see them (montrer_paires, off by default). Names are processed during the call and never stored. Keep the id, the deletion token and the links: delete_draw and add_to_draw need them. ' +
        `The server erases the draw by itself ${DELAI_EFFACEMENT}.`,
      inputSchema: z.object({
        participants,
        exclusions,
        couples,
        ...details,
        idees: z
          .record(prenom, z.string().max(300))
          .optional()
          .describe(
            'Gift ideas, keyed by the first name of the person who would receive the gift. Each key must be one of participants (case and spaces ignored); an unknown name or two ideas for the same person is refused with an error, and nothing is drawn.',
          ),
        montrer_paires: z
          .boolean()
          .optional()
          .describe('Return who gives to whom. Default false: it spoils the surprise.'),
        langue,
      }),
      annotations: {
        title: 'Draw Secret Santa and get the links',
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (entrees) => {
      try {
        const { montrer_paires: montrerPaires, ...reste } = entrees
        const lg = entrees.langue ?? 'fr'
        await limiterCreation(lg)
        const s = await creerTirage(env, { ...reste, montrerPaires })
        const t = textesDe(lg)
        return pourOrganisateur(
          t.tirage({
            liens: s.liens,
            paires: s.paires,
            effacementLe: s.effacementLe,
            avecDate: s.avecDate,
            id: s.id,
            jeton: s.jetonSuppression,
          }),
          t.consigneTirage,
          { ...s },
        )
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  serveur.registerTool(
    'create_group',
    {
      title: 'Create a sign-up group',
      description:
        'Create an "everyone signs up" Secret Santa group. Prefer this over create_draw when the participants can sign up themselves: each person adds their own name and gift idea with the invitation link, they get anonymous messaging with their giver or recipient, and nobody sees the pairs, not even the organizer or this assistant. The organizer then runs the draw on the site. No names are needed here. Returns an invitation link (share it with everyone) and an organizer link (keep it secret: it runs the draw).',
      inputSchema: z.object({
        ...details,
        messagerie: z
          .boolean()
          .optional()
          .describe('Anonymous messaging between a giver and their recipient (default true).'),
        max_participants: z
          .number()
          .int()
          .min(2)
          .max(BORNES.participantsMax)
          .optional()
          .describe('Maximum number of sign-ups (2 to 50, default 20).'),
        langue,
      }),
      annotations: {
        title: 'Create a sign-up group',
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ max_participants: maxParticipants, ...entrees }) => {
      try {
        const lg = entrees.langue ?? 'fr'
        await limiterCreation(lg)
        const g = await creerGroupe(env, { ...entrees, maxParticipants })
        return texte(textesDe(lg).groupe(g.invitation, g.organisateur), {
          invitation: g.invitation,
          organisateur: g.organisateur,
        })
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  serveur.registerTool(
    'add_to_draw',
    {
      title: 'Add someone after the draw',
      description:
        "Add one person to a draw made with create_draw, without redoing it. One giver (donneur) gives up their recipient: the giver now gives to the new person, and the new person gives to the giver's former recipient. Nobody else changes. The giver's link keeps the same address but shows the new assignment, so they must reopen it. Pass the draw's links (all of them, including any added before): the server reads them only to find the giver and to refuse a name already in the draw. Leave donneur empty to pick the giver at random among those links; the giver is then not named. Never open the links and never reveal who gives to whom. Returns the new person's link only.",
      inputSchema: z.object({
        id: z.string().regex(IDENTIFIANT_TIRAGE).describe('Draw id returned by create_draw.'),
        jeton: z
          .string()
          .regex(/^[A-Za-z0-9_-]{43}$/)
          .describe('Deletion token returned by create_draw.'),
        liens: z
          .array(z.string().max(300))
          .min(1)
          .max(BORNES.missionsMax + BORNES.missionsTardivesMax)
          .describe(
            "Participant links of this draw, as returned by create_draw and earlier add_to_draw calls. At least the giver's.",
          ),
        nouveau: prenom.describe('First name of the person joining.'),
        donneur: prenom
          .optional()
          .describe(
            'First name of the participant who gives up their recipient to the new person. Omit to pick at random.',
          ),
        idee: z
          .string()
          .max(300)
          .optional()
          .describe('Gift idea for the new person, shown to whoever gives to them.'),
        langue,
      }),
      annotations: {
        title: 'Add someone after the draw',
        readOnlyHint: false,
        // La cible d'un lien déjà envoyé change : le client peut demander confirmation.
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (entrees) => {
      try {
        const lg = entrees.langue ?? 'fr'
        await limiterCreation(lg)
        const s = await ajouterAuTirage(env, entrees)
        const t = textesDe(lg)
        return pourOrganisateur(
          t.ajout({ nouveau: s.participant, lien: s.lien, donneur: s.donneur }),
          t.consigneAjout(s.participant),
          { ...s },
        )
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  serveur.registerTool(
    'delete_draw',
    {
      title: 'Erase a draw',
      description: `Erase a draw made with create_draw, so its links stop working. Needs the id and the deletion token returned by create_draw. Cannot be undone. Calling it again on an erased draw changes nothing. Without it, the server erases the draw by itself ${DELAI_EFFACEMENT}.`,
      inputSchema: z.object({
        id: z.string().regex(IDENTIFIANT_TIRAGE).describe('Draw id returned by create_draw.'),
        jeton: z
          .string()
          .regex(/^[A-Za-z0-9_-]{43}$/)
          .describe('Deletion token returned by create_draw.'),
        langue,
      }),
      annotations: {
        title: 'Erase a draw',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id, jeton, langue: lg }) => {
      try {
        const t = textesDe(lg ?? 'fr')
        const existait = await supprimerTirage(env, id, jeton, lg ?? 'fr')
        return texte(existait ? t.efface : t.dejaEfface, { efface: true })
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  return serveur
}
