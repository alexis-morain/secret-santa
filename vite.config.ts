import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { pageAnglaise } from './outils/pageAnglaise'
import { enTetesDe, lireEnTetes } from './outils/enTetes'

// L'appli vit sous alexis.morain.fr/secretsanta/ : même chemin dans dist/
// pour que Cloudflare serve les fichiers à la bonne adresse.
export const BASE = '/secretsanta/'

export default defineConfig({
  base: BASE,
  plugins: [react(), pageAnglaise()],
  // Mêmes en-têtes qu'en production (config/_headers) : les tests de bout en bout
  // tournent sous la vraie CSP.
  preview: { headers: enTetesDe(lireEnTetes(), '/secretsanta/') },
  build: {
    outDir: 'dist/secretsanta',
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'outils/**/*.test.ts'],
    // Vitest ne reprend pas la base de Vite : même valeur qu'en production.
    env: { BASE_URL: BASE },
  },
})
