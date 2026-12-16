import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { chiffrerMissionCourte } from '../../crypto/lienChiffre'
import type { Mission } from '../../domain/evenement'
import { ContexteTirages } from '../commun/contexteTirages'
import { ErreurTirages, type ClientTirages } from '../commun/tirages'
import { Revelation } from './Revelation'

const mission: Mission = {
  de: 'Alice',
  pour: 'Bastien',
  date: '2026-12-24',
  lieu: 'Chez Maman',
  budget: '20 €',
  notes: '',
  envie: 'Un livre',
}

function avec(client: Partial<ClientTirages>, ui: ReactNode) {
  return render(
    <ContexteTirages.Provider value={client as ClientTirages}>{ui}</ContexteTirages.Provider>,
  )
}

const lien = (cle: string) => ({ type: 'court' as const, id: 'AbCdEfGh', rang: 3, cle })

describe('ouverture d’un lien court', () => {
  it('pendant le chargement, l’écran a déjà son titre principal', () => {
    const lire = vi.fn().mockReturnValue(new Promise(() => {}))
    avec({ lire }, <Revelation lien={lien('A'.repeat(22))} />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Ouverture du lien…' }),
    ).toBeInTheDocument()
  })

  it('demande le texte au serveur, le déchiffre ici avec la clé du lien, et déplie la cible', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    const lire = vi.fn().mockResolvedValue(donnees)
    const user = userEvent.setup()
    avec({ lire }, <Revelation lien={lien(cle)} />)
    await user.click(await screen.findByRole('button', { name: 'Déplier le papier' }))
    expect(await screen.findByText('Bastien', { selector: '.nom-cible' })).toBeInTheDocument()
    expect(screen.getByText('Un livre')).toBeInTheDocument()
    // Le serveur n'a reçu que l'id et le rang : jamais la clé.
    expect(lire).toHaveBeenCalledWith('AbCdEfGh', 3)
    expect(JSON.stringify(lire.mock.calls)).not.toContain(cle)
  })

  it('dit quand le serveur est injoignable, et laisse réessayer', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    const lire = vi
      .fn()
      .mockRejectedValueOnce(new ErreurTirages('injoignable'))
      .mockResolvedValueOnce(donnees)
    const user = userEvent.setup()
    avec({ lire }, <Revelation lien={lien(cle)} />)
    expect(
      await screen.findByRole('heading', { name: 'Le serveur ne répond pas' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Déplier le papier' })).toBeInTheDocument()
    expect(lire).toHaveBeenCalledTimes(2)
  })

  it('dit qu’un lien effacé ou inconnu a expiré, sans proposer de réessayer', async () => {
    const { cle } = await chiffrerMissionCourte(mission)
    avec(
      { lire: vi.fn().mockRejectedValue(new ErreurTirages('introuvable')) },
      <Revelation lien={lien(cle)} />,
    )
    expect(
      await screen.findByRole('heading', { name: 'Ce lien a expiré ou a été effacé' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('rejette un texte modifié comme un lien illisible', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    const altere = donnees.slice(0, -2) + (donnees.endsWith('AA') ? 'BB' : 'AA')
    avec({ lire: vi.fn().mockResolvedValue(altere) }, <Revelation lien={lien(cle)} />)
    expect(
      await screen.findByRole('heading', { name: 'Ce lien est illisible' }),
    ).toBeInTheDocument()
  })

  it('rejette une mauvaise clé comme un lien illisible', async () => {
    const { donnees } = await chiffrerMissionCourte(mission)
    const autre = (await chiffrerMissionCourte(mission)).cle
    avec({ lire: vi.fn().mockResolvedValue(donnees) }, <Revelation lien={lien(autre)} />)
    expect(
      await screen.findByRole('heading', { name: 'Ce lien est illisible' }),
    ).toBeInTheDocument()
  })
})

describe('cible changée après le tirage', () => {
  const BANDEAU = /Ta cible a changé : quelqu’un a rejoint l’échange après le tirage/

  it('affiche le bandeau quand la mission porte « changee »', async () => {
    const { cle, donnees } = await chiffrerMissionCourte({ ...mission, changee: true })
    const user = userEvent.setup()
    avec({ lire: vi.fn().mockResolvedValue(donnees) }, <Revelation lien={lien(cle)} />)
    await user.click(await screen.findByRole('button', { name: 'Déplier le papier' }))
    expect(await screen.findByText(BANDEAU)).toBeInTheDocument()
    expect(screen.getByText(/parle-en à l’organisateur/)).toBeInTheDocument()
    expect(screen.getByText('Bastien', { selector: '.nom-cible' })).toBeInTheDocument()
  })

  it('n’affiche rien pour une mission ordinaire', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    const user = userEvent.setup()
    avec({ lire: vi.fn().mockResolvedValue(donnees) }, <Revelation lien={lien(cle)} />)
    await user.click(await screen.findByRole('button', { name: 'Déplier le papier' }))
    await screen.findByText('Bastien', { selector: '.nom-cible' })
    expect(screen.queryByText(BANDEAU)).not.toBeInTheDocument()
  })
})
