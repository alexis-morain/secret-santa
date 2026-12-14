import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'

// Chiffrement, polling et rendus asynchrones : une machine chargée ne doit pas faire échouer un test.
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
