import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'

describe('saisie des participants', () => {
  it('nettoie les espaces et refuse un doublon en le disant', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    const champ = screen.getByPlaceholderText('Nom du participant')
    await user.type(champ, '  Alice  {Enter}')
    expect(screen.getByText('Alice')).toBeInTheDocument()
    await user.type(champ, 'ALICE{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('« Alice » est déjà dans la liste.')
    expect(champ).toHaveValue('ALICE')
    expect(screen.getByText('Participants (1)', { exact: false })).toBeInTheDocument()
    await user.clear(champ)
    await user.type(champ, 'Bob{Enter}')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Participants (2)', { exact: false })).toBeInTheDocument()
  })

  it('ignore un nom vide', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    await user.type(screen.getByPlaceholderText('Nom du participant'), '   {Enter}')
    expect(screen.getByText('Participants (0)', { exact: false })).toBeInTheDocument()
  })
})
