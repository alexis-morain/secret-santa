import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

describe('App (comportement actuel)', () => {
  it('ajoute des participants puis lance le tirage', async () => {
    window.history.replaceState(null, '', '/')
    const user = userEvent.setup()
    render(<App />)
    const champ = screen.getByPlaceholderText('Nom du participant')
    for (const nom of ['Alice', 'Bob', 'Chloé']) {
      await user.type(champ, `${nom}{Enter}`)
    }
    expect(screen.getByText('Participants (3)', { exact: false })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    expect(screen.getByText(/Tirage prêt/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /partager son lien secret/ })).toHaveLength(3)
  })

  it('affiche la révélation pour un ancien lien Base64', async () => {
    const data = { pour: 'Zoé', date: '2025-12-24', budget: '20€', lieu: 'Chez Maman', notes: '' }
    const code = btoa(unescape(encodeURIComponent(JSON.stringify(data))))
    window.history.replaceState(null, '', `/?data=${encodeURIComponent(code)}`)
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /OUVRIR VITE/ }))
    expect(screen.getByText('Zoé')).toBeInTheDocument()
    expect(screen.getByText(/Chez Maman/)).toBeInTheDocument()
  })
})
