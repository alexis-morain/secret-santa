import { describe, expect, it } from 'vitest'
import { decoderBase64, encoderBase64 } from './lienBase64'

describe('liens Base64 (format historique)', () => {
  const mission = {
    pour: 'Zoé Ñúñez 🎁',
    date: '2025-12-24',
    budget: '20 €',
    lieu: 'Chez Maman',
    notes: 'Pas de chocolat\nMerci',
  }

  it('relit ce qu’il a encodé, accents et emoji compris', () => {
    expect(decoderBase64(encoderBase64(mission))).toEqual(mission)
  })

  it('lit un lien produit par la version de décembre 2025', () => {
    // Encodage exact de l'ancien App.jsx : btoa(unescape(encodeURIComponent(json)))
    const ancien = btoa(unescape(encodeURIComponent(JSON.stringify(mission))))
    expect(decoderBase64(ancien)).toEqual(mission)
  })

  it('renvoie null pour un code illisible', () => {
    expect(decoderBase64('pas du base64 !')).toBeNull()
    expect(decoderBase64(btoa('{"sans":"pour"}'))).toBeNull()
  })
})
