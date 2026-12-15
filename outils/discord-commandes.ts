/**
 * Au déploiement (une fois, ou après un changement de commande) : enregistre la commande slash
 * globale /secretsanta auprès de Discord.
 *
 *   DISCORD_BOT_TOKEN=… DISCORD_APPLICATION_ID=… node outils/discord-commandes.ts
 *
 * Puis, dans le portail développeur Discord, « Interactions Endpoint URL » =
 * https://alexis.morain.fr/secretsanta/api/discord (Discord envoie un PING signé pour la valider).
 * Le jeton n'est jamais affiché. Sans dépendance : Node sait lancer ce fichier tel quel.
 */

type Appel = (url: string, init: RequestInit) => Promise<Response>

const COMMANDE = [
  {
    name: 'secretsanta',
    type: 1,
    description: 'Lancer un Secret Santa dans ce salon (budget et date en option)',
    description_localizations: {
      'en-US': 'Start a Secret Santa in this channel (budget and date optional)',
      'en-GB': 'Start a Secret Santa in this channel (budget and date optional)',
    },
    options: [
      {
        name: 'budget',
        type: 3,
        required: false,
        description: 'Budget, par exemple 20 €',
        description_localizations: {
          'en-US': 'Budget, for example 20',
          'en-GB': 'Budget, for example 20',
        },
      },
      {
        name: 'date',
        type: 3,
        required: false,
        description: 'Date de l’échange, AAAA-MM-JJ ou JJ/MM/AAAA',
        description_localizations: {
          'en-US': 'Exchange date, YYYY-MM-DD or DD/MM/YYYY',
          'en-GB': 'Exchange date, YYYY-MM-DD or DD/MM/YYYY',
        },
      },
      {
        name: 'langue',
        type: 3,
        required: false,
        description: 'Langue du message du salon (par défaut, la tienne)',
        description_localizations: {
          'en-US': 'Language of the channel message (default: yours)',
          'en-GB': 'Language of the channel message (default: yours)',
        },
        choices: [
          { name: 'Français', value: 'fr' },
          { name: 'English', value: 'en' },
        ],
      },
    ],
  },
]

export async function installerDiscord({
  jeton,
  applicationId,
  appel = (u, i) => fetch(u, i),
}: {
  jeton: string
  applicationId: string
  appel?: Appel
}): Promise<void> {
  if (!/^\d{5,25}$/.test(applicationId)) {
    throw new Error('DISCORD_APPLICATION_ID doit être l’identifiant numérique de l’application.')
  }
  const r = await appel(`https://discord.com/api/v10/applications/${applicationId}/commands`, {
    method: 'PUT',
    headers: { Authorization: `Bot ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(COMMANDE),
  })
  if (!r.ok) {
    const detail = (await r.text().catch(() => '')).slice(0, 200)
    throw new Error(`Discord a refusé l’enregistrement des commandes (${r.status}) : ${detail}`)
  }
}

const lancerDirectement = process.argv[1]?.endsWith('discord-commandes.ts') === true
if (lancerDirectement) {
  const { DISCORD_BOT_TOKEN: jeton, DISCORD_APPLICATION_ID: applicationId } = process.env
  if (!jeton || !applicationId) {
    console.error('Il faut DISCORD_BOT_TOKEN et DISCORD_APPLICATION_ID dans l’environnement.')
    process.exit(1)
  }
  installerDiscord({ jeton, applicationId }).then(
    () => console.log('Commande /secretsanta enregistrée.'),
    (e: Error) => {
      console.error(e.message)
      process.exit(1)
    },
  )
}
