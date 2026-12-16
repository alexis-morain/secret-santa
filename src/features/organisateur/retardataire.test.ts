import { describe, expect, it, vi } from 'vitest'
import {
  chiffrerMission,
  chiffrerMissionCourte,
  dechiffrerMission,
  dechiffrerMissionCourte,
} from '../../crypto/lienChiffre'
import { adresseLien } from '../commun/adresses'
import { fragmentCourt, lireFragmentCourt } from '../commun/liensCourts'
import { ErreurTirages, type ClientTirages } from '../commun/tirages'
import { ajouterRetardataire } from './retardataire'
import { GROUPE_VIDE, type Groupe } from './groupe'

const evenement = { date: '2026-12-24', lieu: 'Chez Zoé', budget: '20 €', notes: '' }
const PAIRES = [
  { de: 'Alice', pour: 'Bob' },
  { de: 'Bob', pour: 'Chloé' },
  { de: 'Chloé', pour: 'Alice' },
]
const ENVIES = { Bob: 'un pull', Chloé: '', Alice: 'un livre' } as Record<string, string>

const fragmentDe = (lien: string) => new URL(lien).hash.slice(1)

/** Un groupe tiré avec liens courts : un faux serveur garde les textes par rang, comme le vrai. */
async function groupeCourt() {
  const gardes = new Map<number, string>()
  const paires = []
  for (const [rang, p] of PAIRES.entries()) {
    const envie = ENVIES[p.pour]
    const { cle, donnees } = await chiffrerMissionCourte({
      ...p,
      ...evenement,
      ...(envie && { envie }),
    })
    gardes.set(rang, donnees)
    paires.push({
      ...p,
      ...(envie && { envie }),
      lien: adresseLien(fragmentCourt({ id: 'IdServer', rang, cle }), 'fr'),
    })
  }
  const groupe: Groupe = {
    ...GROUPE_VIDE,
    evenement,
    participants: PAIRES.map((p) => p.de),
    envies: Object.entries(ENVIES).flatMap(([pour, texte]) => (texte ? [{ pour, texte }] : [])),
    tirage: {
      paires,
      envoyes: ['Alice', 'Bob'],
      vus: ['Alice', 'Chloé'],
      soiree: false,
      changes: [],
      serveur: { id: 'IdServer', jeton: 'jeton', expire: Date.now() + 1e9 },
    },
  }
  const client = {
    ajouter: vi.fn(
      async (_id: string, _jeton: string, rang: number, remplace: string, nouvelle: string) => {
        gardes.set(rang, remplace)
        const suivant = Math.max(...gardes.keys()) + 1
        gardes.set(suivant, nouvelle)
        return suivant
      },
    ),
  }
  return { groupe, gardes, client: client as unknown as ClientTirages, ajouter: client.ajouter }
}

describe('ajout tardif avec liens courts', () => {
  it('garde le lien de A (même clé, même rang) et le fait pointer sur le nouveau', async () => {
    const { groupe, gardes, client } = await groupeCourt()
    const r = await ajouterRetardataire({
      groupe,
      nom: ' Zoé ',
      idee: 'des gants',
      cede: 'Alice',
      tirages: client,
      langue: 'fr',
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const tirage = r.groupe.tirage
    const alice = tirage?.paires.find((p) => p.de === 'Alice')
    expect(alice?.lien).toBe(groupe.tirage?.paires[0]?.lien)
    const lienA = lireFragmentCourt(fragmentDe(alice?.lien ?? ''))
    expect(lienA?.rang).toBe(0)
    const missionA = await dechiffrerMissionCourte(lienA?.cle ?? '', gardes.get(0) ?? '')
    expect(missionA).toEqual({
      de: 'Alice',
      pour: 'Zoé',
      ...evenement,
      envie: 'des gants',
      changee: true,
    })
  })

  it('donne au nouveau un lien court sur le rang rendu, avec l’ancienne cible de A et son idée', async () => {
    const { groupe, gardes, client, ajouter } = await groupeCourt()
    const r = await ajouterRetardataire({
      groupe,
      nom: 'Zoé',
      idee: '',
      cede: 'Alice',
      tirages: client,
      langue: 'fr',
    })
    if (!r.ok) throw new Error('attendu : ok')
    expect(ajouter).toHaveBeenCalledWith(
      'IdServer',
      'jeton',
      0,
      expect.any(String),
      expect.any(String),
    )
    const zoe = r.groupe.tirage?.paires.find((p) => p.de === 'Zoé')
    expect(zoe).toMatchObject({ pour: 'Bob', envie: 'un pull' })
    const lien = lireFragmentCourt(fragmentDe(zoe?.lien ?? ''))
    expect(lien).toMatchObject({ id: 'IdServer', rang: 3 })
    const mission = await dechiffrerMissionCourte(lien?.cle ?? '', gardes.get(3) ?? '')
    expect(mission).toEqual({ de: 'Zoé', pour: 'Bob', ...evenement, envie: 'un pull' })
    // Pas d'idée donnée : pas de champ « envie » dans la mission de A.
    const missionA = await dechiffrerMissionCourte(
      lireFragmentCourt(fragmentDe(r.groupe.tirage?.paires[0]?.lien ?? ''))?.cle ?? '',
      gardes.get(0) ?? '',
    )
    expect(missionA).not.toHaveProperty('envie')
  })

  it('met le groupe à jour : participant, idée, A à prévenir, ni envoyé ni vu', async () => {
    const { groupe, client } = await groupeCourt()
    const r = await ajouterRetardataire({
      groupe,
      nom: 'Zoé',
      idee: 'des gants',
      cede: 'Alice',
      tirages: client,
      langue: 'fr',
    })
    if (!r.ok) throw new Error('attendu : ok')
    expect(r.groupe.participants).toEqual(['Alice', 'Bob', 'Chloé', 'Zoé'])
    expect(r.groupe.envies).toContainEqual({ pour: 'Zoé', texte: 'des gants' })
    expect(r.groupe.tirage).toMatchObject({
      envoyes: ['Bob'],
      vus: ['Chloé'],
      changes: ['Alice'],
      soiree: false,
    })
    expect(r.groupe.tirage?.paires.map((p) => [p.de, p.pour])).toEqual([
      ['Alice', 'Zoé'],
      ['Bob', 'Chloé'],
      ['Chloé', 'Alice'],
      ['Zoé', 'Bob'],
    ])
    // Les autres liens ne bougent pas.
    expect(r.groupe.tirage?.paires.slice(1, 3)).toEqual(groupe.tirage?.paires.slice(1, 3))
  })

  it('cumule les cibles changées sans doublon quand le même donneur cède deux fois', async () => {
    const { groupe, client } = await groupeCourt()
    const un = await ajouterRetardataire({
      groupe,
      nom: 'Zoé',
      idee: '',
      cede: 'Alice',
      tirages: client,
      langue: 'fr',
    })
    if (!un.ok) throw new Error('attendu : ok')
    const deux = await ajouterRetardataire({
      groupe: un.groupe,
      nom: 'Yann',
      idee: '',
      cede: 'Alice',
      tirages: client,
      langue: 'fr',
    })
    if (!deux.ok) throw new Error('attendu : ok')
    expect(deux.groupe.tirage?.changes).toEqual(['Alice'])
    expect(deux.groupe.tirage?.paires.find((p) => p.de === 'Yann')?.pour).toBe('Zoé')
  })

  it.each([
    ['injoignable', 'injoignable'],
    ['refuse', 'refuse'],
    ['complet', 'complet'],
    ['introuvable', 'efface'],
  ] as const)(
    'si le serveur répond « %s », rien ne change et la raison est claire',
    async (code, raison) => {
      const { groupe, client, ajouter } = await groupeCourt()
      ajouter.mockRejectedValue(new ErreurTirages(code))
      const r = await ajouterRetardataire({
        groupe,
        nom: 'Zoé',
        idee: '',
        cede: 'Alice',
        tirages: client,
        langue: 'fr',
      })
      expect(r).toEqual({ ok: false, raison })
    },
  )

  it('refuse un prénom vide, un doublon et un donneur inconnu sans appeler le serveur', async () => {
    const { groupe, client, ajouter } = await groupeCourt()
    const base = { groupe, idee: '', tirages: client, langue: 'fr' } as const
    expect(await ajouterRetardataire({ ...base, nom: ' ', cede: 'Alice' })).toEqual({
      ok: false,
      raison: 'vide',
    })
    expect(await ajouterRetardataire({ ...base, nom: 'bob', cede: 'Alice' })).toEqual({
      ok: false,
      raison: 'doublon',
      existant: 'Bob',
    })
    expect(await ajouterRetardataire({ ...base, nom: 'Zoé', cede: 'Yann' })).toEqual({
      ok: false,
      raison: 'inconnu',
    })
    expect(ajouter).not.toHaveBeenCalled()
  })

  it('échoue proprement si le lien de A n’est pas celui du serveur du groupe', async () => {
    const { groupe, client, ajouter } = await groupeCourt()
    const paires =
      groupe.tirage?.paires.map((p) => ({ ...p, lien: 'https://x/secretsanta/#1.aaa.bbb' })) ?? []
    const r = await ajouterRetardataire({
      groupe: {
        ...groupe,
        tirage: { ...(groupe.tirage as NonNullable<Groupe['tirage']>), paires },
      },
      nom: 'Zoé',
      idee: '',
      cede: 'Alice',
      tirages: client,
      langue: 'fr',
    })
    expect(r).toEqual({ ok: false, raison: 'chiffrement' })
    expect(ajouter).not.toHaveBeenCalled()
  })
})

describe('ajout tardif avec liens longs (repli)', () => {
  it('donne deux nouveaux liens longs, sans appeler le serveur, et garde le repli', async () => {
    const paires = []
    for (const p of PAIRES) {
      paires.push({
        ...p,
        lien: adresseLien(await chiffrerMission({ ...p, ...evenement }), 'fr'),
      })
    }
    const groupe: Groupe = {
      ...GROUPE_VIDE,
      evenement,
      participants: PAIRES.map((p) => p.de),
      tirage: { paires, envoyes: [], vus: [], soiree: false, repli: 'injoignable' },
    }
    const ajouter = vi.fn()
    const r = await ajouterRetardataire({
      groupe,
      nom: 'Zoé',
      idee: '',
      cede: 'Alice',
      tirages: { ajouter } as unknown as ClientTirages,
      langue: 'fr',
    })
    if (!r.ok) throw new Error('attendu : ok')
    expect(ajouter).not.toHaveBeenCalled()
    expect(r.groupe.tirage?.repli).toBe('injoignable')
    expect(r.groupe.tirage?.changes).toEqual(['Alice'])
    const [alice, , , zoe] = r.groupe.tirage?.paires ?? []
    expect(alice?.lien).not.toBe(paires[0]?.lien)
    expect(await dechiffrerMission(fragmentDe(alice?.lien ?? ''))).toMatchObject({
      de: 'Alice',
      pour: 'Zoé',
      changee: true,
    })
    expect(await dechiffrerMission(fragmentDe(zoe?.lien ?? ''))).toMatchObject({
      de: 'Zoé',
      pour: 'Bob',
    })
  })
})
