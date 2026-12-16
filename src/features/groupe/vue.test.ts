import { describe, expect, it } from 'vitest'
import { chiffrerChamp, genererCleGroupe } from '../../crypto/groupe'
import type { EtatBrut } from './api'
import { chiffrerEvenement, dechiffrerEtat, etiquettes } from './vue'

async function etat(kg: CryptoKey): Promise<EtatBrut> {
  return {
    evenement: await chiffrerEvenement(kg, {
      date: '2026-12-24',
      lieu: 'Chez Maman',
      budget: '20 €',
      notes: '',
    }),
    dateEvenement: '2026-12-24',
    reglages: { messagerie: true, maxParticipants: 20 },
    tire: false,
    placeTardive: false,
    inscrits: 2,
    participants: [
      {
        id: 'a'.repeat(24),
        prenom: await chiffrerChamp(kg, 'prenom', 'Zoé'),
        idee: await chiffrerChamp(kg, 'idee', 'Un livre'),
        clePublique: 'x',
      },
      {
        id: 'b'.repeat(24),
        prenom: await chiffrerChamp(kg, 'prenom', 'Zoé'),
        idee: null,
        clePublique: 'y',
      },
    ],
    moi: {
      id: null,
      organisateur: true,
      derniers: null,
      rappel: false,
      rappelEnAttente: false,
      changee: false,
    },
  }
}

describe('lecture de l’état d’un groupe', () => {
  it('déchiffre événement, prénoms et idées', async () => {
    const kg = await genererCleGroupe()
    const vue = await dechiffrerEtat(await etat(kg), kg)
    expect(vue.evenement).toEqual({
      date: '2026-12-24',
      lieu: 'Chez Maman',
      budget: '20 €',
      notes: '',
    })
    expect(vue.inscrits.map((i) => [i.prenom, i.idee])).toEqual([
      ['Zoé', 'Un livre'],
      ['Zoé', null],
    ])
  })

  it('n’échoue pas avec une mauvaise clé : champs illisibles, signalés', async () => {
    const vue = await dechiffrerEtat(await etat(await genererCleGroupe()), await genererCleGroupe())
    expect(vue.evenement).toBeNull()
    expect(vue.inscrits.map((i) => i.prenom)).toEqual([null, null])
  })

  it('distingue deux inscrits qui ont le même prénom', () => {
    const noms = etiquettes(
      [
        { id: 'a', prenom: 'Zoé' },
        { id: 'b', prenom: 'Zoé' },
        { id: 'c', prenom: 'Léo' },
      ],
      '?',
    )
    expect(noms.get('a')).toBe('Zoé')
    expect(noms.get('b')).toBe('Zoé (2)')
    expect(noms.get('c')).toBe('Léo')
  })
})
