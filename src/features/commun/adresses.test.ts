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

  it('reconnaît un lien court #2., et le distingue d’un lien chiffré #1.', () => {
    const f = `2.AbCdEf_-0.${'k'.repeat(22)}`
    expect(lireLien(new URL(`https://x.fr/secretsanta/#${f}`))).toEqual({
      type: 'court',
      id: 'AbCdEf_-',
      rang: 0,
      cle: 'k'.repeat(22),
    })
    // Un « 2. » mal formé n'est ni un lien court ni un lien chiffré lisible : il reste « chiffré » (illisible).
    expect(lireLien(new URL('https://x.fr/secretsanta/#2.abc.def'))).toEqual({
      type: 'chiffre',
      fragment: '2.abc.def',
    })
  })
})

describe('pages légales', () => {
  it('reconnaît les deux pages par leur fragment exact', async () => {
    const { lirePageLegale } = await import('./adresses')
    expect(lirePageLegale(new URL('https://x.fr/secretsanta/#mentions-legales'))).toBe(
      'mentions-legales',
    )
    expect(lirePageLegale(new URL('https://x.fr/secretsanta/en/#confidentialite'))).toBe(
      'confidentialite',
    )
  })

  it('ne prend jamais un lien ou une autre ancre pour une page légale', async () => {
    const { lirePageLegale } = await import('./adresses')
    const cle = 'k'.repeat(22)
    for (const hash of [
      '',
      '#',
      '#1.abc.def',
      `#2.AbCdEf_-0.${cle}`,
      '#confidentialite.x',
      '#mentions-legales2',
      '#Confidentialite',
      '#haut',
    ]) {
      expect(lirePageLegale(new URL(`https://x.fr/secretsanta/${hash}`)), hash).toBeNull()
    }
  })
})
