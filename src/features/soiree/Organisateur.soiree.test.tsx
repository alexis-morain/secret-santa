import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from '../organisateur/Organisateur'

describe('mode soirée depuis l’écran organisateur', () => {
  it('s’ouvre après le tirage, garde qui a vu sa cible, et se quitte', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Organisateur />)
    for (const nom of ['Alice', 'Bob', 'Chloé'])
      await user.type(screen.getByPlaceholderText('Nom du participant'), `${nom}{Enter}`)
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await user.click(await screen.findByRole('button', { name: /Mode soirée/ }))
    expect(screen.queryByRole('button', { name: /Effacer ce groupe/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Alice' }))
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    await user.click(screen.getByRole('button', { name: 'J’ai vu, je cache' }))
    unmount()

    // Un rechargement en pleine soirée revient à la liste des prénoms, pas aux liens.
    render(<Organisateur />)
    expect(screen.getByText('1 sur 3 ont vu leur cible')).toBeInTheDocument()
    expect(screen.queryByText(/Tirage prêt/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Quitter le mode soirée' }))
    expect(screen.getByText(/Tirage prêt/)).toBeInTheDocument()
  })
})
