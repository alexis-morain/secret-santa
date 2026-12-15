import { describe, expect, it } from 'vitest'
import { messagePartie, messagePrive, textesBot } from './textes'
import type { EtatPartie, LangueBot } from './types'

const etat = (
  langue: LangueBot,
  plateforme: 'tg' | 'dc',
  extra: Partial<EtatPartie> = {},
): EtatPartie => ({
  id: 'abcd1234',
  plateforme,
  chat: '-1',
  organisateur: { id: '1', nom: 'Alice' },
  budget: '20 €',
  date: '2030-12-24',
  langue,
  etat: 'ouverte',
  inscrits: [
    { id: '1', nom: 'Alice', langue, envoye: false, echec: null },
    { id: '2', nom: 'Bob', langue, envoye: false, echec: 'ferme' },
    { id: '3', nom: 'Chloé', langue, envoye: false, echec: 'erreur' },
  ],
  messageRef: null,
  fil: null,
  avisRef: null,
  ...extra,
})

/** Tout ce que le bot peut écrire, dans les deux langues. */
function tousLesTextes(langue: LangueBot): string[] {
  const t = textesBot(langue)
  const sortie: string[] = []
  for (const v of Object.values(t)) {
    if (typeof v === 'string') sortie.push(v)
    else if (typeof v === 'function')
      sortie.push(String((v as (...a: never[]) => unknown)(...(['Alice', 'lien'] as never[]))))
    else if (typeof v === 'object') sortie.push(...Object.values(v as Record<string, string>))
  }
  for (const plateforme of ['tg', 'dc'] as const) {
    for (const e of ['ouverte', 'tiree', 'annulee'] as const) {
      sortie.push(
        messagePartie(etat(langue, plateforme, { etat: e }), { lienBot: 'https://t.me/Bot' }).texte,
      )
    }
  }
  sortie.push(messagePrive(langue, 'Bob', '20 €', '2030-12-24', 'https://x.test'))
  return sortie
}

describe('copy des bots', () => {
  it.each(['fr', 'en'] as const)(
    '%s : aucune écriture inclusive, aucun tiret cadratin',
    (langue) => {
      for (const texte of tousLesTextes(langue)) {
        expect(texte).not.toMatch(/·|—|–/)
        expect(texte).not.toMatch(/\w\(e\)|\w·e\b/)
      }
    },
  )

  it('fr et en ont les mêmes clés', () => {
    expect(Object.keys(textesBot('en')).sort()).toEqual(Object.keys(textesBot('fr')).sort())
  })

  it('l’aide dit : trois participants, pas d’exclusions, 30 jours après le jour de l’événement, 60 jours sans date', () => {
    for (const langue of ['fr', 'en'] as const) {
      const aide = textesBot(langue).aide
      expect(aide).toMatch(/3 (participants|people)/)
      expect(aide).toMatch(/30 (jours|days)/)
      expect(aide).toMatch(/60 (jours|days)/)
    }
    expect(textesBot('fr').aide).toContain('30 jours après le jour de l’événement')
    expect(textesBot('en').aide).toContain('30 days after the day of the event')
  })

  it('le message public d’après tirage nomme ceux qui n’ont rien reçu, la raison, et le conseil de la plateforme', () => {
    const tg = messagePartie(etat('fr', 'tg', { etat: 'tiree' }), {
      lienBot: 'https://t.me/Bot?start=x',
    })
    expect(tg.texte).toContain('Bob (messages privés fermés)')
    expect(tg.texte).toContain('Chloé (erreur d’envoi)')
    expect(tg.texte).toContain('ouvre le bot en privé (https://t.me/Bot?start=x)')
    const dc = messagePartie(etat('en', 'dc', { etat: 'tiree' }))
    expect(dc.texte).toContain('Bob (private messages closed)')
    expect(dc.texte).toContain('opens their private messages for this server')
    expect(dc.boutons.flat().map((b) => b.action)).toEqual(['r'])
  })
})
