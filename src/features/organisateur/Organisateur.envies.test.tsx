import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'
import { dechiffrerMission } from '../../crypto/lienChiffre'
import App from '../../App'

async function groupeADeux(user: ReturnType<typeof userEvent.setup>) {
  render(<Organisateur />)
  for (const nom of ['Alice', 'Bob'])
    await user.type(screen.getByLabelText('Nom du participant'), `${nom}{Enter}`)
}

describe('idées de cadeaux', () => {
  it('voyagent dans le lien de la personne qui tire, et s’affichent à l’ouverture', async () => {
    const user = userEvent.setup()
    await groupeADeux(user)
    await user.click(screen.getByText('Idées de cadeaux (facultatif)'))
    await user.type(screen.getByLabelText('Idée pour Bob'), 'un livre de cuisine')
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    await user.click(
      within(screen.getByRole('group', { name: 'Alice' })).getByRole('button', {
        name: 'Copier le lien',
      }),
    )
    const url = await navigator.clipboard.readText()
    const mission = await dechiffrerMission(url.split('#')[1] ?? '')
    expect(mission).toMatchObject({ de: 'Alice', pour: 'Bob', envie: 'un livre de cuisine' })

    window.history.replaceState(null, '', `/secretsanta/#${url.split('#')[1] ?? ''}`)
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Déplier le papier' }))
    expect(screen.getByText('un livre de cuisine')).toBeInTheDocument()
    window.history.replaceState(null, '', '/secretsanta/')
  })

  it('rend cliquable un lien de liste web, jamais un lien javascript', async () => {
    const user = userEvent.setup()
    await groupeADeux(user)
    await user.click(screen.getByText('Idées de cadeaux (facultatif)'))
    await user.type(screen.getByLabelText('Idée pour Alice'), 'https://exemple.fr/ma-liste')
    await user.type(screen.getByLabelText('Idée pour Bob'), 'javascript:alert(1)')
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await user.click(await screen.findByRole('button', { name: 'Mode soirée' }))
    await user.click(screen.getByRole('button', { name: 'Bob' }))
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    expect(screen.getByRole('link', { name: 'Voir sa liste' })).toHaveAttribute(
      'href',
      'https://exemple.fr/ma-liste',
    )
    expect(screen.getByText('(exemple.fr)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'J’ai vu, je cache' }))
    await user.click(screen.getByRole('button', { name: 'Alice' }))
    await user.click(screen.getByRole('button', { name: 'Oui, c’est moi' }))
    expect(screen.getByText('javascript:alert(1)')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Voir sa liste' })).not.toBeInTheDocument()
  })

  it('oublie l’idée de quelqu’un qu’on retire du groupe', async () => {
    const user = userEvent.setup()
    await groupeADeux(user)
    await user.click(screen.getByText('Idées de cadeaux (facultatif)'))
    await user.type(screen.getByLabelText('Idée pour Bob'), 'un pull')
    await user.click(screen.getByRole('button', { name: 'Retirer Bob' }))
    await user.type(screen.getByLabelText('Nom du participant'), 'Bob{Enter}')
    expect(screen.getByLabelText('Idée pour Bob')).toHaveValue('')
  })
})
