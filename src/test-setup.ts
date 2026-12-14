import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup, configure } from '@testing-library/react'

// Pas de script Cloudflare dans les tests : le widget anti-robot rend aussitôt un jeton.
// (Le module lui-même est testé dans commun/turnstile.test.ts, qui garde `creerVerificateur`.)
vi.mock('./features/commun/turnstile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./features/commun/turnstile')>()),
  verificateurTurnstile: {
    monter: (_el: HTMLElement, r: { jeton: (t: string) => void }) => {
      const t = setTimeout(() => r.jeton('jeton-de-test'), 0)
      return () => clearTimeout(t)
    },
    jetonDiscret: async () => 'jeton-de-test',
  },
}))

vi.mock('./features/commun/apresInteraction', () => ({ apresInteraction: async () => {} }))

// Chiffrement et rendus asynchrones : une machine chargée ne doit pas faire échouer un test.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
  // L'écran organisateur se souvient du groupe : chaque test repart de zéro.
  // Absent quand un fichier de test tourne en environnement node (outils/).
  globalThis.localStorage?.clear()
})

// jsdom se présente en anglais : les tests partent d'un navigateur français,
// sauf ceux qui changent la langue exprès (vi.spyOn(navigator, 'languages', 'get')).
Object.defineProperty(navigator, 'languages', { get: () => ['fr-FR'], configurable: true })
