import { defineConfig, devices } from '@playwright/test'

// Par défaut : le build local servi par vite preview. E2E_URL=https://… : le site en ligne.
const enLigne = process.env.E2E_URL
// E2E_PORT : un autre port quand plusieurs copies du dépôt lancent leurs e2e en même temps.
const PORT = process.env.E2E_PORT ?? '4173'
const adresse = enLigne ?? `http://localhost:${PORT}/secretsanta/`

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  // Navigateurs en français par défaut : l'appli passe en anglais pour un navigateur anglais.
  // Sur le site en ligne : réseau réel, Turnstile compris, donc plus de temps.
  timeout: enLigne ? 60_000 : 30_000,
  expect: { timeout: enLigne ? 20_000 : 5_000 },
  use: { baseURL: adresse, trace: 'retain-on-failure', locale: 'fr-FR' },
  projects: [
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'] } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
  ],
  ...(enLigne
    ? {}
    : {
        webServer: {
          // wrangler dev (local) : mêmes assets et mêmes en-têtes qu'en production, plus l'API des liens courts.
          // La limitation de débit est coupée : toutes les requêtes locales viennent de la même adresse.
          // Turnstile et le sel des adresses : clés de TEST de Cloudflare et sel de test, jamais en production.
          command: `npm run build && npx wrangler dev --local --ip localhost --port ${PORT} --var SANS_LIMITE_DEBIT:1 --var TURNSTILE_SITEKEY:1x00000000000000000000AA --var TURNSTILE_SECRET:1x0000000000000000000000000000000AA --var TURNSTILE_HOTE:example.com --var SEL_ADRESSES:sel-e2e --var TELEGRAM_BOT_NOM:SantaE2EBot --var DISCORD_APPLICATION_ID:1234567890 --var TELEGRAM_BOT_TOKEN:faux-e2e --var DISCORD_BOT_TOKEN:faux-e2e`,
          url: adresse,
          timeout: 120_000,
          reuseExistingServer: !process.env.CI,
        },
      }),
})
