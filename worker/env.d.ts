/** Les secrets du Worker (`wrangler secret put`) : absents de wrangler.jsonc, donc de ses types générés. */
interface SecretsDuWorker {
  RESEND_API_KEY?: string | undefined
  /** Secret du widget Turnstile (siteverify). En dev et en test : la clé de test de Cloudflare. */
  TURNSTILE_SECRET?: string | undefined
  /** Hôte attendu dans la réponse de siteverify (alexis.morain.fr ; example.com en dev). */
  TURNSTILE_HOTE?: string | undefined
  /** Sel des empreintes d'adresses mail (plafond de confirmations). Obligatoire. */
  SEL_ADRESSES?: string | undefined
  /** Bots (étape 6) : absents tant que les jetons ne sont pas créés, les routes répondent 503. */
  TELEGRAM_BOT_TOKEN?: string | undefined
  TELEGRAM_WEBHOOK_SECRET?: string | undefined
  DISCORD_BOT_TOKEN?: string | undefined
}
/* eslint-disable @typescript-eslint/no-empty-object-type -- fusion de déclarations : ces interfaces n'ajoutent que l'héritage */
declare namespace Cloudflare {
  interface Env extends SecretsDuWorker {}
}
interface Env extends SecretsDuWorker {}
