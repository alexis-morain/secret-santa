import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'

async function liensAffiches(user: ReturnType<typeof userEvent.setup>, noms: string[]) {
  const liens: string[] = []
  for (const nom of noms) {
    await user.click(
      within(screen.getByRole('group', { name: nom })).getByRole('button', {
        name: 'Copier le lien',
      }),
    )
    liens.push(await navigator.clipboard.readText())
  }
  return liens
}

describe('tirage conservé dans le navigateur', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('retrouve le groupe en cours de saisie après un rechargement', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Organisateur />)
    await user.type(screen.getByPlaceholderText('Lieu (ex. : chez Maman)'), 'Chez Zoé')
    for (const nom of ['Alice', 'Bob', 'Chloé'])
      await user.type(screen.getByPlaceholderText('Nom du participant'), `${nom}{Enter}`)
    await user.selectOptions(screen.getByLabelText('Qui'), 'Alice')
    await user.selectOptions(screen.getByLabelText('Personne à ne pas tirer'), 'Bob')
    await user.click(screen.getByRole('button', { name: 'Ajouter l’exclusion' }))
    unmount()

    render(<Organisateur />)
    expect(screen.getByPlaceholderText('Lieu (ex. : chez Maman)')).toHaveValue('Chez Zoé')
    expect(screen.getByText('Participants (3)', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('Alice et Bob ne se tirent pas')).toBeInTheDocument()
  })

  it('retrouve le même tirage et les mêmes liens après un rechargement', async () => {
    const noms = ['Alice', 'Bob', 'Chloé']
    const user = userEvent.setup()
    const { unmount } = render(<Organisateur />)
    for (const nom of noms)
      await user.type(screen.getByPlaceholderText('Nom du participant'), `${nom}{Enter}`)
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    const avant = await liensAffiches(user, noms)
    unmount()

    render(<Organisateur />)
    expect(screen.getByText(/Tirage prêt/)).toBeInTheDocument()
    expect(await liensAffiches(user, noms)).toEqual(avant)
  })

  it('efface le groupe sur demande, après confirmation', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    for (const nom of ['Alice', 'Bob'])
      await user.type(screen.getByPlaceholderText('Nom du participant'), `${nom}{Enter}`)
    const confirmer = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: /Effacer ce groupe/ }))
    expect(screen.getByText('Participants (2)', { exact: false })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Effacer ce groupe/ }))
    expect(confirmer).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Participants (0)', { exact: false })).toBeInTheDocument()
    expect(localStorage.getItem('secret-santa:groupe:v1')).toBeNull()
  })

  it('demande confirmation avant de jeter un tirage dont les liens ont pu partir', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    for (const nom of ['Alice', 'Bob', 'Chloé'])
      await user.type(screen.getByPlaceholderText('Nom du participant'), `${nom}{Enter}`)
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: /Refaire le tirage/ }))
    expect(screen.getByText(/Tirage prêt/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Refaire le tirage/ }))
    expect(screen.queryByText(/Tirage prêt/)).not.toBeInTheDocument()
    expect(screen.getByText('Participants (3)', { exact: false })).toBeInTheDocument()
  })

  it('suit les changements faits dans un autre onglet', async () => {
    render(<Organisateur />)
    expect(screen.getByText('Participants (0)', { exact: false })).toBeInTheDocument()
    const ailleurs = JSON.stringify({
      evenement: { date: '', lieu: '', budget: '', notes: '' },
      participants: ['Alice', 'Bob'],
      exclusions: [],
      tirage: null,
    })
    localStorage.setItem('secret-santa:groupe:v1', ailleurs)
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'secret-santa:groupe:v1', newValue: ailleurs }),
      )
    })
    expect(await screen.findByText('Participants (2)', { exact: false })).toBeInTheDocument()
  })

  it('prévient quand le navigateur ne garde rien (navigation privée)', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError')
    })
    const user = userEvent.setup()
    render(<Organisateur />)
    await user.type(screen.getByPlaceholderText('Nom du participant'), 'Alice{Enter}')
    expect(screen.getByText(/ne garde pas ce groupe/)).toBeInTheDocument()
  })

  it('montre « Effacer ce groupe » dès qu’un champ est rempli et vide aussi la saisie en cours', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    expect(screen.queryByRole('button', { name: /Effacer ce groupe/ })).not.toBeInTheDocument()
    await user.type(screen.getByPlaceholderText('Lieu (ex. : chez Maman)'), 'Chez Zoé')
    await user.type(screen.getByPlaceholderText('Nom du participant'), 'Ali')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: /Effacer ce groupe/ }))
    expect(screen.getByPlaceholderText('Lieu (ex. : chez Maman)')).toHaveValue('')
    expect(screen.getByPlaceholderText('Nom du participant')).toHaveValue('')
  })
})
