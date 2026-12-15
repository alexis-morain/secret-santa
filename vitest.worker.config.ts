import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// Projet Vitest du Worker : tourne dans le vrai runtime workerd (Durable Objects,
// SQLite, alarmes). Le projet navigateur (vite.config.ts) reste séparé.
// La crypto du mode groupe y est rejouée aussi : elle doit marcher dans workerd.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      // Secrets de test : la clé de test « toujours valide » de Cloudflare, et un sel de test.
      miniflare: {
        bindings: {
          TURNSTILE_SECRET: '1x0000000000000000000000000000000AA',
          TURNSTILE_HOTE: 'example.com',
          SEL_ADRESSES: 'sel-de-test',
          // Bots : de faux secrets, jamais une vraie requête (les clients sont injectés).
          TELEGRAM_BOT_TOKEN: 'jeton-tg-test',
          TELEGRAM_WEBHOOK_SECRET: 'secret-webhook-test',
          TELEGRAM_BOT_NOM: 'SantaTestBot',
          DISCORD_BOT_TOKEN: 'jeton-dc-test',
          DISCORD_APPLICATION_ID: '1234567890',
        },
      },
    }),
  ],
  test: {
    include: ['worker/**/*.test.ts', 'src/crypto/groupe.test.ts'],
    setupFiles: ['worker/setup.ts'],
  },
})
