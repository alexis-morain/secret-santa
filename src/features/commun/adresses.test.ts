import { describe, expect, it } from 'vitest'
import { adresseAccueil, adresseLien, lireLien } from './adresses'

describe('adresses', () => {
  it("renvoie l'accueil de l'appli sous /secretsanta/, pas la racine du site", () => {
    expect(adresseAccueil()).toBe('/secretsanta/')
  })

  it('construit le lien depuis le site courant, sans domaine écrit en dur', () => {
    expect(adresseLien('1.abc.def', 'fr')).toBe(`${window.location.origin}/secretsanta/#1.abc.def`)
    expect(adresseLien('1.abc.def', 'en')).toBe(
      `${window.location.origin}/secretsanta/en/#1.abc.def`,
    )
  })

  it('reconnaît un lien chiffré, un ancien lien Base64, ou rien', () => {
    expect(lireLien(new URL('https://x.fr/secretsanta/#1.abc.def'))).toEqual({
      type: 'chiffre',
      fragment: '1.abc.def',
    })
    expect(lireLien(new URL('https://x.fr/secretsanta/?data=eyJ9'))).toEqual({
      type: 'ancien',
      code: 'eyJ9',
    })
    expect(lireLien(new URL('https://x.fr/?data=eyJ9'))).toEqual({ type: 'ancien', code: 'eyJ9' })
    expect(lireLien(new URL('https://x.fr/secretsanta/'))).toBeNull()
    expect(lireLien(new URL('https://x.fr/secretsanta/?data='))).toBeNull()
    expect(lireLien(new URL('https://x.fr/secretsanta/#'))).toBeNull()
    // Une simple ancre n'est pas un lien chiffré : l'ancien ?data= garde la main.
    expect(lireLien(new URL('https://x.fr/secretsanta/?data=eyJ9#haut'))).toEqual({
      type: 'ancien',
      code: 'eyJ9',
    })
    expect(lireLien(new URL('https://x.fr/secretsanta/#haut'))).toBeNull()
  })
})
