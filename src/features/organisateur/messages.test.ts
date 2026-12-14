import { describe, expect, it } from 'vitest'
import { messageEchec } from './messages'

describe('messageEchec', () => {
  it('explique chaque cas en nommant les personnes', () => {
    expect(messageEchec({ type: 'trop-peu' })).toBe('Il faut au moins 2 personnes.')
    expect(messageEchec({ type: 'doublon', nom: 'alice' })).toBe(
      '« alice » est déjà dans la liste.',
    )
    expect(messageEchec({ type: 'sans-cible', nom: 'Bob' })).toBe(
      'Bob ne peut offrir à personne : retire une de ses exclusions.',
    )
    expect(messageEchec({ type: 'blocage', donneurs: ['A', 'B', 'C'], cibles: ['D', 'E'] })).toBe(
      'A, B et C ne peuvent offrir qu’à D et E : il manque une personne. Retire une exclusion.',
    )
    expect(messageEchec({ type: 'blocage', donneurs: ['A', 'B'], cibles: ['D'] })).toBe(
      'A et B ne peuvent offrir qu’à D : il manque une personne. Retire une exclusion.',
    )
  })
})
