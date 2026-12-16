import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { IDENTIFIANT_TIRAGE, BORNES } from '../validation'
import {
  creerGroupe,
  creerTirage,
  ErreurOutil,
  supprimerTirage,
  verifierTirage,
  type EntreesDonnees,
} from './outils'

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

const couples = z
  .array(z.tuple([prenom, prenom]))
  .max(BORNES.participantsMax)
  .optional()
  .describe('Pairs of people who must not draw each other (excluded in both directions).')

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

/** Une erreur de l'appelant se dit telle quelle ; une panne ne dit rien (une erreur peut porter un prénom). */
function enReponse(e: unknown) {
  if (e instanceof ErreurOutil) return texte(e.message, { erreur: e.message }, true)
  return texte('Internal error, try again later.', { erreur: 'interne' }, true)
}

export function creerServeurMcp(env: Env): McpServer {
  const serveur = new McpServer(
    { name: 'secret-santa', version: '1.0.0' },
    {
      instructions:
        'Secret Santa draws. Each participant gets a private link that reveals only the person they give a gift to: send each link to its owner only, and do not open them. First names are processed during the call and never stored; only encrypted texts are kept by the server.',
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
        const r = verifierTirage(entrees as EntreesDonnees, lg)
        return r.possible
          ? texte(lg === 'en' ? 'A draw is possible.' : 'Un tirage est possible.', {
              possible: true,
            })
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
        'Run a Secret Santa draw and return one private link per participant. Each link reveals only whom that person gives a gift to: send it to its owner only. The assistant (and its provider) sees the names and the links, so can open them; ask for pairs only if the organizer agreed to see them (montrer_paires, off by default). Names are processed during the call and never stored. Keep the id and deletion token: delete_draw needs them. The server erases the draw by itself after the event.',
      inputSchema: z.object({
        participants,
        exclusions,
        couples,
        ...details,
        idees: z
          .record(prenom, z.string().max(300))
          .optional()
          .describe('Gift ideas, by first name of the person who would receive the gift.'),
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
        const s = await creerTirage(env, { ...reste, montrerPaires })
        const lignes = s.liens.map((l) => `- ${l.participant}: ${l.lien}`)
        const paires = s.paires?.map((p) => `- ${p.de} → ${p.pour}`)
        const corps =
          lg === 'en'
            ? [
                'Draw done. Send each link to its owner only:',
                ...lignes,
                ...(paires ? ['', 'Pairs (as requested):', ...paires] : []),
                '',
                `Erased automatically on ${s.effacementLe}. To erase it earlier: delete_draw with id "${s.id}" and token "${s.jetonSuppression}" (keep them).`,
              ]
            : [
                'Tirage fait. Envoie chaque lien à son propriétaire seulement :',
                ...lignes,
                ...(paires ? ['', 'Paires (demandées) :', ...paires] : []),
                '',
                `Effacé automatiquement le ${s.effacementLe}. Pour l'effacer avant : delete_draw avec l'id « ${s.id} » et le jeton « ${s.jetonSuppression} » (à garder).`,
              ]
        return texte(corps.join('\n'), { ...s })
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
        'Create a "everyone signs up" Secret Santa group: people register themselves with the invitation link, then the organizer runs the draw on the site. No names are needed here. Returns an invitation link (share it with everyone) and an organizer link (keep it secret: it runs the draw).',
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
        const g = await creerGroupe(env, { ...entrees, maxParticipants })
        const lg = entrees.langue ?? 'fr'
        const corps =
          lg === 'en'
            ? `Group created.\nInvitation (share with everyone): ${g.invitation}\nOrganizer (keep secret, runs the draw): ${g.organisateur}`
            : `Groupe créé.\nInvitation (à partager à tous) : ${g.invitation}\nOrganisateur (à garder secret, lance le tirage) : ${g.organisateur}`
        return texte(corps, { invitation: g.invitation, organisateur: g.organisateur })
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  serveur.registerTool(
    'delete_draw',
    {
      title: 'Erase a draw',
      description:
        'Erase a draw made with create_draw, so its links stop working. Needs the id and the deletion token returned by create_draw. Cannot be undone.',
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
        await supprimerTirage(env, id, jeton, lg ?? 'fr')
        return texte(lg === 'en' ? 'Draw erased.' : 'Tirage effacé.', { efface: true })
      } catch (e) {
        return enReponse(e)
      }
    },
  )

  return serveur
}
