import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { chiffrerMission } from './crypto/lienChiffre'
import { encoderBase64 } from './crypto/lienBase64'

describe('App', () => {
  it('affiche l’écran organisateur sans lien', () => {
    window.history.replaceState(null, '', '/secretsanta/')
    render(<App />)
    expect(screen.getByLabelText('Nom du participant')).toBeInTheDocument()
  })

  it('révèle la mission d’un lien chiffré', async () => {
    const fragment = await chiffrerMission({ de: 'Bastien', pour: 'Zoé', lieu: 'Chez Maman' })
    window.history.replaceState(null, '', `/secretsanta/#${fragment}`)
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByText(/Ce lien est pour Bastien/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Déplier le papier/ }))
    expect(screen.getByText('Zoé')).toBeInTheDocument()
    expect(screen.getByText(/Chez Maman/)).toBeInTheDocument()
  })

  it('révèle encore la mission d’un ancien lien Base64', async () => {
    const code = encoderBase64({
      pour: 'Zoé',
      date: '2025-12-24',
      budget: '20€',
      lieu: 'Chez Maman',
      notes: '',
    })
    window.history.replaceState(null, '', `/secretsanta/?data=${encodeURIComponent(code)}`)
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Déplier le papier/ }))
    expect(screen.getByText('Zoé')).toBeInTheDocument()
  })

  it('signale un lien chiffré abîmé', async () => {
    window.history.replaceState(null, '', '/secretsanta/#1.abc.def')
    render(<App />)
    expect(await screen.findByText(/Ce lien est illisible/)).toBeInTheDocument()
  })

  it('prévient quand le navigateur ne sait pas déchiffrer', async () => {
    const fragment = await chiffrerMission({ pour: 'Zoé' })
    window.history.replaceState(null, '', `/secretsanta/#${fragment}`)
    const subtle = vi
      .spyOn(crypto, 'subtle', 'get')
      .mockReturnValue(undefined as unknown as SubtleCrypto)
    render(<App />)
    expect(await screen.findByText(/navigateur récent/)).toBeInTheDocument()
    subtle.mockRestore()
  })
})
