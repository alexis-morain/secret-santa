import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { dechiffrerMission, dechiffrerMissionCourte } from '../../crypto/lienChiffre'
import { ContexteTirages } from '../commun/contexteTirages'
import { lireFragmentCourt } from '../commun/liensCourts'
import { ErreurTirages, type ClientTirages } from '../commun/tirages'
import { CLE_GROUPE, chargerGroupe } from './groupe'
import { Organisateur } from './Organisateur'

const NOMS = ['Alice', 'Bob', 'Chloé', 'David']

/** Un faux serveur qui garde les textes comme le vrai : par id et rang. */
function serveur(options: { echec?: boolean } = {}) {
  const gardes = new Map<string, string[]>()
  let n = 0
  const client = {
    publier: vi.fn(async (missions: readonly string[], date?: string) => {
      void date
      if (options.echec) throw new ErreurTirages('injoignable')
      n += 1
      const id = `Id${String(n).padStart(6, '0')}`
      gardes.set(id, [...missions])
      return { id, jetonSuppression: `jeton-${n}` }
    }),
    supprimer: vi.fn(async (id: string) => void gardes.delete(id)),
    lire: vi.fn(),
  }
  return { client, gardes }
}

async function tirer(
  client: unknown,
  reglages?: (user: ReturnType<typeof userEvent.setup>) => Promise<void>,
) {
  const user = userEvent.setup()
  render(
    <ContexteTirages.Provider value={client as ClientTirages}>
      <Organisateur />
    </ContexteTirages.Provider>,
  )
  const champ = screen.getByLabelText('Nom du participant')
  for (const nom of NOMS) await user.type(champ, `${nom}{Enter}`)
  await user.type(screen.getByLabelText('Lieu'), 'Chez Zoé')
  await reglages?.(user)
  await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
  await screen.findByText(/Tirage prêt/)
  return user
}

async function lienDe(user: ReturnType<typeof userEvent.setup>, nom: string) {
  await user.click(
    within(screen.getByRole('group', { name: nom })).getByRole('button', {
      name: 'Copier le lien',
    }),
  )
  return navigator.clipboard.readText()
}

beforeEach(() => localStorage.clear())

describe('liens courts produits par l’écran organisateur', () => {
  it('publie les textes chiffrés et donne à chacun un lien court qui se déchiffre ici', async () => {
    const { client, gardes } = serveur()
    const user = await tirer(client)
    expect(client.publier).toHaveBeenCalledTimes(1)

    const cibles: string[] = []
    for (const nom of NOMS) {
      const url = await lienDe(user, nom)
      expect(url.startsWith(`${window.location.origin}/secretsanta/#2.`)).toBe(true)
      const court = lireFragmentCourt(url.split('#')[1] ?? '')
      expect(court).not.toBeNull()
      expect((url.split('#')[1] ?? '').length).toBeLessThanOrEqual(36)
      const texte = gardes.get(court?.id ?? '')?.[court?.rang ?? -1] ?? ''
      const mission = await dechiffrerMissionCourte(court?.cle ?? '', texte)
      expect(mission?.de).toBe(nom)
      expect(mission?.lieu).toBe('Chez Zoé')
      cibles.push(mission?.pour ?? '')
      for (const autre of NOMS) expect(url).not.toContain(autre)
    }
    expect([...cibles].sort()).toEqual([...NOMS].sort())
    expect(screen.queryByText(/liens courts n’ont pas pu être créés/)).not.toBeInTheDocument()
  })

  it('n’envoie au serveur ni prénom, ni lieu, ni clé', async () => {
    const { client } = serveur()
    const user = await tirer(client)
    const clesDesLiens: string[] = []
    for (const nom of NOMS) {
      clesDesLiens.push(lireFragmentCourt((await lienDe(user, nom)).split('#')[1] ?? '')?.cle ?? '')
    }
    const envoye = JSON.stringify(client.publier.mock.calls)
    for (const secret of [...NOMS, 'Chez Zoé', ...clesDesLiens])
      expect(envoye).not.toContain(secret)
    expect(clesDesLiens.every((c) => c.length === 22)).toBe(true)
  })

  it('garde l’id et le jeton de suppression avec le groupe, dans ce navigateur', async () => {
    const { client } = serveur()
    await tirer(client)
    const groupe = chargerGroupe(localStorage)
    expect(groupe.tirage?.serveur).toEqual({ id: 'Id000001', jeton: 'jeton-1' })
    expect(localStorage.getItem(CLE_GROUPE)).toContain('Id000001')
  })

  it('envoie la date de l’événement quand elle est valable, sinon rien', async () => {
    const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    const a = serveur()
    await tirer(a.client, async (user) => {
      await user.type(screen.getByLabelText('Date'), demain)
    })
    expect(a.client.publier.mock.calls[0]?.[1]).toBe(demain)
  })

  it('n’envoie pas une date déjà lointaine dans le passé', async () => {
    const b = serveur()
    await tirer(b.client, async (user) => {
      await user.type(screen.getByLabelText('Date'), '2001-01-01')
    })
    expect(b.client.publier.mock.calls[0]?.[1]).toBeUndefined()
  })

  it('refaire le tirage supprime l’ancien du serveur, et le nouveau reçoit un autre id', async () => {
    const { client, gardes } = serveur()
    const user = await tirer(client)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Refaire le tirage' }))
    expect(client.supprimer).toHaveBeenCalledWith('Id000001', 'jeton-1')
    expect(gardes.has('Id000001')).toBe(false)
    await user.click(await screen.findByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    expect(chargerGroupe(localStorage).tirage?.serveur?.id).toBe('Id000002')
  })

  it('effacer le groupe supprime aussi le tirage du serveur', async () => {
    const { client } = serveur()
    const user = await tirer(client)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Effacer ce groupe' }))
    expect(client.supprimer).toHaveBeenCalledWith('Id000001', 'jeton-1')
  })

  it('le mode soirée n’envoie rien de plus au serveur', async () => {
    const { client } = serveur()
    const user = await tirer(client)
    await user.click(screen.getByRole('button', { name: 'Mode soirée' }))
    await screen.findByText(/Passe le téléphone/)
    expect(client.publier).toHaveBeenCalledTimes(1)
    expect(client.supprimer).not.toHaveBeenCalled()
    expect(client.lire).not.toHaveBeenCalled()
  })
})

describe('rangs mélangés avant publication', () => {
  it('le rang d’un lien ne suit pas l’ordre de la liste des participants', async () => {
    const { client } = serveur()
    const user = await tirer(client)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const rangsDAlice = new Set<number>()
    const lireRang = async () =>
      lireFragmentCourt((await lienDe(user, 'Alice')).split('#')[1] ?? '')?.rang ?? -1
    rangsDAlice.add(await lireRang())
    // Plusieurs tirages : si les rangs suivaient la liste, Alice serait toujours au rang 0.
    for (let i = 0; i < 12 && rangsDAlice.size < 2; i++) {
      await user.click(screen.getByRole('button', { name: 'Refaire le tirage' }))
      await user.click(await screen.findByRole('button', { name: /Lancer le tirage/ }))
      await screen.findByText(/Tirage prêt/)
      rangsDAlice.add(await lireRang())
    }
    expect(rangsDAlice.size).toBeGreaterThan(1)
  })

  it('chaque rang ouvre toujours la mission de son porteur, quel que soit l’ordre publié', async () => {
    const { client, gardes } = serveur()
    const user = await tirer(client)
    const rangs: number[] = []
    for (const nom of NOMS) {
      const court = lireFragmentCourt((await lienDe(user, nom)).split('#')[1] ?? '')
      rangs.push(court?.rang ?? -1)
      const mission = await dechiffrerMissionCourte(
        court?.cle ?? '',
        gardes.get(court?.id ?? '')?.[court?.rang ?? -1] ?? '',
      )
      expect(mission?.de).toBe(nom)
    }
    expect([...rangs].sort()).toEqual([0, 1, 2, 3])
  })
})

describe('repli sur les liens longs', () => {
  it('garde les liens « #1. » sans perte et le dit, quand le serveur ne répond pas', async () => {
    const { client } = serveur({ echec: true })
    const user = await tirer(client)
    expect(await screen.findByText(/liens courts n’ont pas pu être créés/)).toBeInTheDocument()
    for (const nom of NOMS) {
      const url = await lienDe(user, nom)
      expect(url.startsWith(`${window.location.origin}/secretsanta/#1.`)).toBe(true)
      const mission = await dechiffrerMission(url.split('#')[1] ?? '')
      expect(mission?.de).toBe(nom)
    }
    expect(chargerGroupe(localStorage).tirage?.serveur).toBeUndefined()
    expect(chargerGroupe(localStorage).tirage?.repli).toBe(true)
  })

  it('un lien long n’a rien à supprimer : refaire ne contacte pas le serveur', async () => {
    const { client } = serveur({ echec: true })
    const user = await tirer(client)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Refaire le tirage' }))
    expect(client.supprimer).not.toHaveBeenCalled()
  })
})
