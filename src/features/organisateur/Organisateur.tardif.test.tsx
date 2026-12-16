import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { dechiffrerMission, dechiffrerMissionCourte } from '../../crypto/lienChiffre'
import { ContexteTirages } from '../commun/contexteTirages'
import { lireFragmentCourt } from '../commun/liensCourts'
import { ErreurTirages, type ClientTirages } from '../commun/tirages'
import { chargerGroupe } from './groupe'
import { Organisateur } from './Organisateur'

const NOMS = ['Alice', 'Bob', 'Chloé', 'David']

/** Un faux serveur qui garde les textes comme le vrai, ajout compris. */
function serveur(options: { echec?: boolean | 'repli' } = {}) {
  const gardes = new Map<number, string>()
  const client = {
    publier: vi.fn(async (missions: readonly string[]) => {
      if (options.echec === 'repli') throw new ErreurTirages('injoignable')
      missions.forEach((m, i) => gardes.set(i, m))
      return { id: 'Id000001', jetonSuppression: 'jeton-1' }
    }),
    ajouter: vi.fn(
      async (_id: string, _jeton: string, rang: number, remplace: string, nouvelle: string) => {
        if (options.echec === true) throw new ErreurTirages('injoignable')
        gardes.set(rang, remplace)
        const suivant = Math.max(...gardes.keys()) + 1
        gardes.set(suivant, nouvelle)
        return suivant
      },
    ),
    supprimer: vi.fn(async () => true),
    lire: vi.fn(),
  }
  return { client, gardes }
}

async function tirer(client: unknown) {
  const user = userEvent.setup()
  render(
    <ContexteTirages.Provider value={client as ClientTirages}>
      <Organisateur />
    </ContexteTirages.Provider>,
  )
  for (const nom of NOMS)
    await user.type(screen.getByLabelText('Nom du participant'), `${nom}{Enter}`)
  await user.type(screen.getByLabelText('Lieu'), 'Chez Zoé')
  await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
  await screen.findByText(/Tirage prêt/)
  return user
}

const lienDe = async (user: ReturnType<typeof userEvent.setup>, nom: string) => {
  await user.click(
    within(screen.getByRole('group', { name: nom })).getByRole('button', {
      name: 'Copier le lien',
    }),
  )
  return navigator.clipboard.readText()
}

const bloc = () => screen.getByRole('region', { name: /Quelqu’un arrive après le tirage/ })

async function ajouter(
  user: ReturnType<typeof userEvent.setup>,
  nom: string,
  cede: string,
  idee = '',
) {
  await user.type(within(bloc()).getByLabelText('Prénom de la personne qui arrive'), nom)
  if (idee) await user.type(within(bloc()).getByLabelText(/Son idée de cadeau/), idee)
  await user.selectOptions(within(bloc()).getByLabelText(/Qui lui offre/), cede)
  await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('quelqu’un arrive après le tirage (écran organisateur)', () => {
  it('garde le lien de A, lui montre le nouveau, et donne au nouveau l’ancienne cible de A', async () => {
    const { client, gardes } = serveur()
    const user = await tirer(client)
    const avant = await lienDe(user, 'Alice')
    const courtAvant = lireFragmentCourt(avant.split('#')[1] ?? '')
    const missionAvant = await dechiffrerMissionCourte(
      courtAvant?.cle ?? '',
      gardes.get(courtAvant?.rang ?? -1) ?? '',
    )
    const cibleDeA = missionAvant?.pour

    await ajouter(user, 'Zoé', 'Alice', 'des gants')
    expect(await within(bloc()).findByRole('status')).toHaveTextContent(/Zoé est dans le tirage/)

    // Le lien de A n'a pas changé, mais ce qu'il ouvre, si.
    expect(await lienDe(user, 'Alice')).toBe(avant)
    const missionA = await dechiffrerMissionCourte(
      courtAvant?.cle ?? '',
      gardes.get(courtAvant?.rang ?? -1) ?? '',
    )
    expect(missionA).toMatchObject({ de: 'Alice', pour: 'Zoé', envie: 'des gants', changee: true })

    const zoe = lireFragmentCourt((await lienDe(user, 'Zoé')).split('#')[1] ?? '')
    expect(zoe?.rang).toBe(4)
    const missionZoe = await dechiffrerMissionCourte(zoe?.cle ?? '', gardes.get(4) ?? '')
    expect(missionZoe).toMatchObject({ de: 'Zoé', pour: cibleDeA, lieu: 'Chez Zoé' })
    expect(missionZoe).not.toHaveProperty('changee')
  })

  it('met le groupe à jour et signale A à prévenir', async () => {
    const { client } = serveur()
    const user = await tirer(client)
    await user.click(
      within(screen.getByRole('group', { name: 'Alice' })).getByRole('checkbox', {
        name: 'Envoyé',
      }),
    )
    await ajouter(user, 'Zoé', 'Alice')
    await within(bloc()).findByRole('status')
    expect(
      within(screen.getByRole('group', { name: 'Alice' })).getByText('Cible changée, à prévenir'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Alice' })).getByRole('checkbox', {
        name: 'Envoyé',
      }),
    ).not.toBeChecked()
    expect(screen.getByRole('group', { name: 'Zoé' })).toBeInTheDocument()
    const groupe = chargerGroupe(localStorage)
    expect(groupe.participants).toContain('Zoé')
    expect(groupe.tirage?.changes).toEqual(['Alice'])
    expect(groupe.tirage?.envoyes).toEqual([])
  })

  it('si le serveur échoue, rien ne change et l’erreur ne cite aucune cible', async () => {
    const { client, gardes } = serveur({ echec: true })
    const user = await tirer(client)
    const avant = localStorage.getItem('secret-santa:groupe:v1')
    const textesAvant = new Map(gardes)
    await ajouter(user, 'Zoé', 'Alice')
    const alerte = await within(bloc()).findByRole('alert')
    expect(alerte).toHaveTextContent('Rien n’a changé')
    for (const nom of NOMS) expect(alerte).not.toHaveTextContent(nom)
    expect(localStorage.getItem('secret-santa:groupe:v1')).toBe(avant)
    expect(gardes).toEqual(textesAvant)
    expect(screen.queryByRole('group', { name: 'Zoé' })).not.toBeInTheDocument()
  })

  it('montre des donneurs seulement : la cible de A n’est écrite nulle part sur l’écran', async () => {
    const { client, gardes } = serveur()
    const user = await tirer(client)
    const lien = lireFragmentCourt((await lienDe(user, 'Alice')).split('#')[1] ?? '')
    const mission = await dechiffrerMissionCourte(
      lien?.cle ?? '',
      gardes.get(lien?.rang ?? -1) ?? '',
    )
    await ajouter(user, 'Zoé', 'Alice')
    await within(bloc()).findByRole('status')
    expect(within(bloc()).getByRole('status')).not.toHaveTextContent(mission?.pour ?? '?')
  })

  it('sans serveur (liens longs), donne deux liens longs neufs', async () => {
    const { client } = serveur({ echec: 'repli' })
    const user = await tirer(client)
    const avant = await lienDe(user, 'Alice')
    await ajouter(user, 'Zoé', 'Alice')
    await within(bloc()).findByRole('status')
    expect(client.ajouter).not.toHaveBeenCalled()
    const apres = await lienDe(user, 'Alice')
    expect(apres).not.toBe(avant)
    expect(await dechiffrerMission(apres.split('#')[1] ?? '')).toMatchObject({
      pour: 'Zoé',
      changee: true,
    })
    expect(await dechiffrerMission((await lienDe(user, 'Zoé')).split('#')[1] ?? '')).toMatchObject({
      de: 'Zoé',
    })
  })
})
