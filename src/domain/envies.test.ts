import { describe, expect, it } from 'vitest'
import { adresseSure, nettoyerEnvie } from './envies'

describe('envies', () => {
  it('ne rend cliquable qu’une adresse web http ou https', () => {
    expect(adresseSure('https://www.amazon.fr/hz/wishlist/ls/ABC')).toBe(
      'https://www.amazon.fr/hz/wishlist/ls/ABC',
    )
    expect(adresseSure('  http://exemple.fr/liste ')).toBe('http://exemple.fr/liste')
    expect(adresseSure('javascript:alert(1)')).toBeNull()
    expect(adresseSure('data:text/html,<script>')).toBeNull()
    expect(adresseSure('un livre de cuisine')).toBeNull()
    expect(adresseSure('https://exemple.fr et un pull')).toBeNull()
    expect(adresseSure('https://exemple.fr\u00a0x')).toBeNull()
    expect(adresseSure(' JavaScript:alert(1)')).toBeNull()
  })

  it('nettoie et limite la longueur d’une envie', () => {
    expect(nettoyerEnvie('  un pull  ')).toBe('un pull')
    expect(nettoyerEnvie('x'.repeat(600))).toHaveLength(300)
    expect(Array.from(nettoyerEnvie('🎁'.repeat(400)))).toEqual(Array(300).fill('🎁'))
  })
})
