/**
 * Au déploiement (une fois, ou après un changement de secret) : branche Telegram sur le Worker.
 *
 *   TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… node outils/telegram-webhook.ts
 *   (option : WEBHOOK_URL, par défaut https://alexis.morain.fr/secretsanta/api/telegram)
 *
 * Pose le webhook avec son `secret_token` (le Worker le compare en temps constant), limite les mises
 * à jour à celles dont le bot se sert, puis déclare les commandes. Jetons et secret ne sont jamais
 * affichés. Sans dépendance : Node sait lancer ce fichier tel quel.
 */

type Appel = (url: string, init: RequestInit) => Promise<Response>

export async function installerTelegram({
  jeton,
  secret,
  url,
  appel = (u, i) => fetch(u, i),
}: {
  jeton: string
  secret: string
  url: string
  appel?: Appel
}): Promise<void> {
  if (!url.startsWith('https://')) throw new Error('L’adresse du webhook doit être en https.')
  // Telegram accepte 1 à 256 caractères parmi A-Z a-z 0-9 _ - pour le secret.
  if (!/^[A-Za-z0-9_-]{8,256}$/.test(secret)) {
    throw new Error(
      'Le secret du webhook doit faire 8 à 256 caractères (lettres, chiffres, _ et -).',
    )
  }
  const api = async (methode: string, corps: Record<string, unknown>) => {
    const r = await appel(`https://api.telegram.org/bot${jeton}/${methode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
    })
    const json = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string }
    if (!r.ok || json.ok !== true) {
      throw new Error(
        `Telegram a refusé ${methode} (${r.status}) : ${json.description ?? 'sans détail'}`,
      )
    }
  }
  await api('setWebhook', {
    url,
    secret_token: secret,
    allowed_updates: ['message', 'callback_query'],
  })
  await api('setMyCommands', {
    commands: [
      { command: 'secretsanta', description: 'Lancer un Secret Santa (budget et date en option)' },
      { command: 'help', description: 'Comment ça marche' },
      { command: 'start', description: 'Recevoir son tirage en privé' },
    ],
  })
  await api('setMyCommands', {
    language_code: 'en',
    commands: [
      { command: 'secretsanta', description: 'Start a Secret Santa (budget and date optional)' },
      { command: 'help', description: 'How it works' },
      { command: 'start', description: 'Receive your draw in private' },
    ],
  })
}

const lancerDirectement = process.argv[1]?.endsWith('telegram-webhook.ts') === true
if (lancerDirectement) {
  const { TELEGRAM_BOT_TOKEN: jeton, TELEGRAM_WEBHOOK_SECRET: secret, WEBHOOK_URL } = process.env
  if (!jeton || !secret) {
    console.error('Il faut TELEGRAM_BOT_TOKEN et TELEGRAM_WEBHOOK_SECRET dans l’environnement.')
    process.exit(1)
  }
  installerTelegram({
    jeton,
    secret,
    url: WEBHOOK_URL ?? 'https://alexis.morain.fr/secretsanta/api/telegram',
  }).then(
    () => console.log('Webhook et commandes Telegram en place.'),
    (e: Error) => {
      console.error(e.message)
      process.exit(1)
    },
  )
}
