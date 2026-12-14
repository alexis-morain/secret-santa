import { describe, expect, it } from 'vitest'
import { aller } from './navigation'

describe('navigation entre écrans', () => {
  it('change le fragment sans ajouter d’entrée à l’historique (pas de retour arrière piégé)', () => {
    const avant = window.history.length
    aller('p.abc')
    expect(window.location.hash).toBe('#p.abc')
    expect(window.history.length).toBe(avant)
    aller('')
    expect(window.location.hash).toBe('')
    expect(window.history.length).toBe(avant)
  })
})
