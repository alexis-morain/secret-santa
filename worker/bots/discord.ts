import { versBase64Url } from '../../src/crypto/base64url'
import { clientDiscordPour, composantsDiscord, type ClientDiscord } from './clients'
import { executer, lireAction, valider, type Acteur, type Transport } from './commun'
import { lireOptions } from './options'
import { langueDe, messagePartie, textesBot } from './textes'
import { nomPartie, type EtatPartie, type LangueBot } from './types'

/**
 * Le bot Discord, par l'endpoint d'interactions HTTP (`POST /secretsanta/api/discord`, signature
 * Ed25519 et fraîcheur déjà vérifiées). Discord coupe l'attente à 3 s : ce qui est lent (les messages
 * privés du tirage) part après la réponse, et le message public est mis à jour par le webhook de suivi.
 */

const MESSAGE = 4
const ACQUITTEMENT_MISE_A_JOUR = 6
const MISE_A_JOUR = 7
const SEUL_MOI = 64
const LIMITE_CONTENU = 1990
const PARTIES_PAR_HEURE = 5
const HEURE = 3_600_000
/** Discord rejette une interaction dont l'horodatage s'écarte de plus de 5 minutes : nous aussi (rejeu). */
const FRAICHEUR_MAX = 300

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

/** L'horodatage signé (secondes) est-il récent ? Sans cela, une requête signée se rejouerait à l'infini. */
export function horodatageFrais(horodatage: string, maintenantMs: number): boolean {
  if (!/^\d{9,12}$/.test(horodatage)) return false
  return Math.abs(maintenantMs / 1000 - Number(horodatage)) <= FRAICHEUR_MAX
}

/** Vérifie la signature Ed25519 d'une interaction (horodatage + corps brut), clé publique en hexadécimal. */
export async function signatureValide(
  clePublique: string,
  signature: string,
  horodatage: string,
  corps: string,
): Promise<boolean> {
  const octets = (h: string) =>
    /^([0-9a-fA-F]{2})+$/.test(h)
      ? Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))
      : null
  const cle = octets(clePublique)
  const sig = octets(signature)
  if (!cle || cle.length !== 32 || !sig || sig.length !== 64) return false
  try {
    const importee = await crypto.subtle.importKey('raw', cle, { name: 'Ed25519' }, false, [
      'verify',
    ])
    return await crypto.subtle.verify(
      { name: 'Ed25519' },
      importee,
      sig,
      new TextEncoder().encode(horodatage + corps),
    )
  } catch {
    return false
  }
}

/**
 * Un prénom ne doit ni casser le message ni en faire autre chose : markdown et liens `[texte](url)`
 * neutralisés, mentions et salons `<@…>` `<#…>` `<:emoji:…>` défaits, `@` coupé. Les mentions réelles
 * sont de toute façon coupées par `allowed_mentions`.
 */
export const echapper = (t: string) =>
  t
    .replace(/([\\*_~`|>[\]()])/g, '\\$1')
    .replace(/</g, '‹')
    .replace(/@/g, '@​')

function rendre(etat: EtatPartie, id: string) {
  const m = messagePartie({
    ...etat,
    inscrits: etat.inscrits.map((i) => ({ ...i, nom: echapper(i.nom) })),
  })
  return {
    content: m.texte.slice(0, LIMITE_CONTENU),
    components: composantsDiscord(m.boutons, id),
    allowed_mentions: { parse: [] as string[] },
  }
}

const ephemere = (content: string) => ({
  type: MESSAGE,
  data: { content, flags: SEUL_MOI, allowed_mentions: { parse: [] as string[] } },
})

const identifiant = () => versBase64Url(crypto.getRandomValues(new Uint8Array(6)))

interface Auteur {
  id: string
  noms: string[]
  /** Administrateur du serveur : MANAGE_GUILD, MANAGE_MESSAGES ou ADMINISTRATOR. */
  admin: boolean
}

const ADMINISTRATEUR = 0x8n
const GERER_SERVEUR = 0x20n
const GERER_MESSAGES = 0x2000n

function estAdmin(permissions: unknown): boolean {
  try {
    const p = BigInt(typeof permissions === 'string' ? permissions : '0')
    return (p & (ADMINISTRATEUR | GERER_SERVEUR | GERER_MESSAGES)) !== 0n
  } catch {
    return false
  }
}

function auteurDe(i: Record<string, unknown>): Auteur | null {
  const membre = objet(i.member)
  const u = objet(membre?.user) ?? objet(i.user)
  if (!u || typeof u.id !== 'string') return null
  const affiche = [membre?.nick, u.global_name, u.username].find(
    (x): x is string => typeof x === 'string' && x.trim() !== '',
  )
  const pseudo = typeof u.username === 'string' && u.username !== '' ? `@${u.username}` : ''
  const noms = affiche
    ? [affiche, ...(pseudo && !affiche.includes(pseudo.slice(1)) ? [`${affiche} (${pseudo})`] : [])]
    : pseudo
      ? [pseudo]
      : []
  return { id: u.id, noms, admin: estAdmin(membre?.permissions) }
}

export class InteractionInvalide extends Error {}

export interface ReponseDiscord {
  reponse: Record<string, unknown>
  /** Le travail lent, à lancer après avoir répondu (Discord attend 3 s au plus). */
  apres?: () => Promise<void>
}

export async function traiterDiscord(
  env: Env,
  interaction: unknown,
  client: ClientDiscord = clientDiscordPour(env),
): Promise<ReponseDiscord> {
  const i = objet(interaction)
  if (!i || typeof i.type !== 'number') throw new InteractionInvalide()
  if (i.type === 1) return { reponse: { type: 1 } }
  const auteur = auteurDe(i)
  const canal = typeof i.channel_id === 'string' ? i.channel_id : null
  if (!auteur || !canal) throw new InteractionInvalide()
  const langue = langueDe(typeof i.locale === 'string' ? i.locale : undefined)
  if (i.type === 2) return { reponse: await commande(env, i, auteur, canal, langue) }
  if (i.type === 3) return bouton(env, client, i, auteur, canal, langue)
  throw new InteractionInvalide()
}

async function commande(
  env: Env,
  i: Record<string, unknown>,
  auteur: Auteur,
  canal: string,
  langue: LangueBot,
) {
  const donnees = objet(i.data)
  if (donnees?.name !== 'secretsanta') throw new InteractionInvalide()
  const options = Array.isArray(donnees.options) ? donnees.options.map(objet) : []
  const valeur = (nom: string) => {
    const o = options.find((x) => x?.name === nom)
    return typeof o?.value === 'string' ? o.value : ''
  }
  const t = textesBot(langue)
  const lues = lireOptions(
    valeur('budget'),
    Date.now(),
    valeur('date') || undefined,
    valeur('langue'),
  )
  if (lues.aide) return ephemere(t.aide)
  const garde = env.GARDE_BOTS.getByName('central')
  if (!(await garde.autoriserCreation(`dc:${auteur.id}`, PARTIES_PAR_HEURE, HEURE))) {
    return ephemere(t.limite)
  }
  const langueMessage = lues.langue ?? langue
  const id = identifiant()
  const partie = env.PARTIES.getByName(nomPartie('dc', canal, id))
  await partie.creer({
    plateforme: 'dc',
    chat: canal,
    id,
    organisateur: { id: auteur.id, nom: auteur.noms[0] ?? '?' },
    budget: lues.budget,
    date: lues.date,
    langue: langueMessage,
  })
  const etat = await partie.etat()
  if (!etat) throw new Error('partie-non-creee')
  const rendu = rendre(etat, id)
  if (lues.dateRefusee) {
    rendu.content = `${rendu.content}\n\n${textesBot(langueMessage).dateRefusee}`.slice(
      0,
      LIMITE_CONTENU,
    )
  }
  return { type: MESSAGE, data: rendu }
}

async function bouton(
  env: Env,
  client: ClientDiscord,
  i: Record<string, unknown>,
  auteur: Auteur,
  canal: string,
  langue: LangueBot,
): Promise<ReponseDiscord> {
  const lue = lireAction(objet(i.data)?.custom_id)
  if (!lue) throw new InteractionInvalide()
  const t = textesBot(langue)
  const partie = env.PARTIES.getByName(nomPartie('dc', canal, lue.id))
  const avant = await partie.etat()
  if (!avant) return { reponse: ephemere(t.partieFinie) }

  const acteur: Acteur = {
    id: auteur.id,
    noms: auteur.noms,
    langue,
    admin: async () => auteur.admin,
  }
  const transport: Transport = {
    plateforme: 'dc',
    envoyerPrive: (id, texte) => client.envoyerMp(id, texte),
    echapper,
  }
  const { refus, admin } = await valider(lue.action, avant, acteur, echapper)
  if (refus) return { reponse: ephemere(refus) }

  const jouer = () => executer(env, partie, avant, lue.action, acteur, admin, transport)
  const etatRendu = async () => rendre((await partie.etat()) ?? avant, lue.id)

  if (lue.action === 't' || lue.action === 'r') {
    // Lent : on acquitte tout de suite, les messages privés partent ensuite, puis on met à jour.
    const jeton = typeof i.token === 'string' ? i.token : ''
    const application =
      typeof i.application_id === 'string' ? i.application_id : env.DISCORD_APPLICATION_ID
    return {
      reponse: { type: ACQUITTEMENT_MISE_A_JOUR },
      apres: async () => {
        await jouer()
        await client.mettreAJour(application, jeton, await etatRendu())
      },
    }
  }
  const issue = await jouer()
  if (issue.type === 'refus') return { reponse: ephemere(issue.texte) }
  return { reponse: { type: MISE_A_JOUR, data: await etatRendu() } }
}
