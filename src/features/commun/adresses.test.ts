import { describe, expect, it } from 'vitest'
import { adresseAccueil } from './adresses'

describe('adresses', () => {
  it("renvoie l'accueil de l'appli sous /secretsanta/, pas la racine du site", () => {
    expect(adresseAccueil()).toBe('/secretsanta/')
  })
})
