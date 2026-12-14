import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
  cleanup()
  // L'écran organisateur se souvient du groupe : chaque test repart de zéro.
  localStorage.clear()
})
