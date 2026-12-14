import { describe, expect, it } from 'vitest'
import { lienMail, lienSms, lienWhatsApp, messagePartage } from './partage'

const url = 'https://alexis.morain.fr/secretsanta/#1.abc_-.def'

describe('partage', () => {
  it('écrit un message qui nomme le destinataire et contient le lien', () => {
    expect(messagePartage('Zoé', url)).toBe(
      `Zoé, ton papier du Secret Santa est arrivé. Il dit à qui tu offres un cadeau, ouvre-le seul\u00a0:\n${url}`,
    )
  })

  it('prépare WhatsApp, mail et SMS avec le message encodé', () => {
    const message = messagePartage('Zoé', url)
    expect(lienWhatsApp(message)).toBe(`https://wa.me/?text=${encodeURIComponent(message)}`)
    expect(lienMail(message)).toBe(
      `mailto:?subject=${encodeURIComponent('Ton Secret Santa')}&body=${encodeURIComponent(message)}`,
    )
    // « ?&body= » : forme comprise à la fois par iOS et Android.
    expect(lienSms(message)).toBe(`sms:?&body=${encodeURIComponent(message)}`)
  })

  it('garde le fragment intact une fois décodé', () => {
    const decode = (adresse: string) => decodeURIComponent(adresse.split('text=')[1] ?? '')
    expect(decode(lienWhatsApp(messagePartage('A', url)))).toContain(url)
  })
})
