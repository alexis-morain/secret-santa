import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'

describe('tirage quand le chiffrement échoue', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('le dit au lieu de ne rien faire', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    for (const nom of ['Alice', 'Bob'])
      await user.type(screen.getByPlaceholderText('Nom du participant'), `${nom}{Enter}`)
    vi.spyOn(crypto.subtle, 'generateKey').mockRejectedValue(new Error('pas de WebCrypto'))
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/navigateur récent/)
    expect(screen.queryByText(/Tirage prêt/)).not.toBeInTheDocument()
  })
})
