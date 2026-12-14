import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// Projet Vitest du Worker : tourne dans le vrai runtime workerd (Durable Objects,
// SQLite, alarmes). Le projet navigateur (vite.config.ts) reste séparé.
// La crypto du mode groupe y est rejouée aussi : elle doit marcher dans workerd.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })],
  test: {
    include: ['worker/**/*.test.ts', 'src/crypto/groupe.test.ts'],
  },
})
