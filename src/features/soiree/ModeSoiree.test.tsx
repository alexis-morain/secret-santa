import { describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModeSoiree } from './ModeSoiree'
import type { TirageFait } from '../organisateur/groupe'

const evenement = { date: '2026-12-21', lieu: 'Chez Zoé', budget: '20 €', notes: 'Pas de chocolat' }
const tirageInitial: TirageFait = {
  paires: [
    { de: 'Alice', pour: 'Chloé', lien: 'l1' },
    { de: 'Bob', pour: 'Alice', lien: 'l2' },
    { de: 'Chloé', pour: 'Bob', lien: 'l3' },
  ],
  envoyes: [],
  vus: [],
  soiree: false,
}

function Banc({ onQuitter = () => {} }: { onQuitter?: () => void }) {
  const [tirage, setTirage] = useState(tirageInitial)
  return (
    <ModeSoiree tirage={tirage} evenement={evenement} onChange={setTirage} onQuitter={onQuitter} />
  )
}

const cibleAffichee = () => screen.queryByTestId('cible')

describe('mode soirée', () => {
  it('liste les prénoms sans rien révéler', () => {
    render(<Banc />)
    for (const nom of ['Alice', 'Bob', 'Chloé'])
      expect(screen.getByRole('button', { name: nom })).toBeInTheDocument()
    expect(cibleAffichee()).not.toBeInTheDocument()
    expect(screen.getByText('0 sur 3 ont vu leur cible')).toBeInTheDocument()
  })

  it('demande confirmation, montre la cible, puis la cache', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.click(screen.getByRole('button', { name: 'Bob' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tu es bien Bob\u00a0?' })).toHaveFocus()
    expect(cibleAffichee()).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    expect(cibleAffichee()).toHaveTextContent('Alice')
    expect(screen.getByText(/Chez Zoé/)).toBeInTheDocument()
    expect(screen.getByText(/20 €/)).toBeInTheDocument()
    expect(screen.getByText('Pas de chocolat')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Bob, tu offres à…' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'J’ai vu, je cache' }))
    expect(cibleAffichee()).not.toBeInTheDocument()
    expect(screen.getByText('1 sur 3 ont vu leur cible')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bob, déjà vu' })).toBeInTheDocument()
  })

  it('revient à la liste sans rien montrer si ce n’est pas la bonne personne', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.click(screen.getByRole('button', { name: 'Alice' }))
    await user.click(screen.getByRole('button', { name: 'Non, retour' }))
    expect(cibleAffichee()).not.toBeInTheDocument()
    expect(screen.getByText('0 sur 3 ont vu leur cible')).toBeInTheDocument()
  })

  it('laisse revoir sa cible à qui l’a oubliée, après un avertissement', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.click(screen.getByRole('button', { name: 'Alice' }))
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    await user.click(screen.getByRole('button', { name: 'J’ai vu, je cache' }))
    await user.click(screen.getByRole('button', { name: 'Alice, déjà vu' }))
    expect(screen.getByText(/Alice a déjà vu sa cible/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    expect(cibleAffichee()).toHaveTextContent('Chloé')
  })

  it('annonce la fin quand tout le monde a vu sa cible', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    for (const nom of ['Alice', 'Bob', 'Chloé']) {
      await user.click(screen.getByRole('button', { name: nom }))
      await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
      await user.click(screen.getByRole('button', { name: 'J’ai vu, je cache' }))
    }
    expect(screen.getByText(/Tout le monde a vu sa cible/)).toBeInTheDocument()
  })

  it('se quitte depuis la liste', async () => {
    const quitter = vi.fn()
    const user = userEvent.setup()
    render(<Banc onQuitter={quitter} />)
    await user.click(screen.getByRole('button', { name: 'Quitter le mode soirée' }))
    expect(quitter).toHaveBeenCalled()
  })

  it('garde l’écran allumé pendant la soirée, puis le libère', async () => {
    const release = vi.fn().mockResolvedValue(undefined)
    const request = vi.fn().mockResolvedValue({ release })
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    const { unmount } = render(<Banc />)
    expect(request).toHaveBeenCalledWith('screen')
    await Promise.resolve()
    unmount()
    await vi.waitFor(() => expect(release).toHaveBeenCalled())
    Reflect.deleteProperty(navigator, 'wakeLock')
  })
})

describe('mode soirée : cible changée après le tirage', () => {
  const BANDEAU = /Ta cible a changé : quelqu’un a rejoint l’échange après le tirage/

  it('prévient seulement ceux dont la cible a changé', async () => {
    const user = userEvent.setup()
    const tirage = { ...tirageInitial, changes: ['Bob'] }
    render(
      <ModeSoiree tirage={tirage} evenement={evenement} onChange={() => {}} onQuitter={() => {}} />,
    )
    await user.click(screen.getByRole('button', { name: 'Bob' }))
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    expect(screen.getByText(BANDEAU)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'J’ai vu, je cache' }))
    await user.click(screen.getByRole('button', { name: 'Alice' }))
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    expect(screen.queryByText(BANDEAU)).not.toBeInTheDocument()
  })
})
