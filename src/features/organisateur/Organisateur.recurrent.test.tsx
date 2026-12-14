import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'
import { dechiffrerMission } from '../../crypto/lienChiffre'

const NOMS = ['Alice', 'Bob', 'Chloé']
let fichiers: Blob[] = []

beforeEach(() => {
  fichiers = []
  URL.createObjectURL = vi.fn((blob: Blob) => {
    fichiers.push(blob)
    return 'blob:groupe'
  })
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function pairesAffichees(user: ReturnType<typeof userEvent.setup>) {
  const paires: string[] = []
  for (const nom of NOMS) {
    await user.click(
      within(screen.getByRole('group', { name: nom })).getByRole('button', {
        name: 'Copier le lien',
      }),
    )
    const mission = await dechiffrerMission(
      (await navigator.clipboard.readText()).split('#')[1] ?? '',
    )
    paires.push(`${nom}>${mission?.pour ?? '?'}`)
  }
  return paires
}

describe('tirages d’une année sur l’autre', () => {
  it('garde le groupe dans un fichier, le reprend, et ne refait jamais une paire passée', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Organisateur />)
    for (const nom of NOMS)
      await user.type(screen.getByLabelText('Nom du participant'), `${nom}{Enter}`)
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    const anDernier = await pairesAffichees(user)
    await user.click(screen.getByRole('button', { name: 'Garder ce groupe pour l’an prochain' }))
    expect(fichiers).toHaveLength(1)
    const contenu = await (fichiers[0] as Blob).text()
    expect(contenu).not.toContain('#1.')
    unmount()
    localStorage.clear()

    render(<Organisateur />)
    const fichier = new File([contenu], 'secret-santa.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Reprendre un groupe d’une année passée'), fichier)
    expect(screen.getByText('Participants (3)', { exact: false })).toBeInTheDocument()
    expect(screen.getByLabelText('Pas la même personne que l’an dernier')).toBeChecked()

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    for (let i = 0; i < 5; i++) {
      await user.click(await screen.findByRole('button', { name: /Lancer le tirage/ }))
      await screen.findByText(/Tirage prêt/)
      const cetteAnnee = await pairesAffichees(user)
      for (const paire of cetteAnnee) expect(anDernier).not.toContain(paire)
      await user.click(screen.getByRole('button', { name: 'Refaire le tirage' }))
    }
  })

  it('refuse un fichier qui n’est pas un groupe, en le disant', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    const fichier = new File(['{"autre":1}'], 'x.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Reprendre un groupe d’une année passée'), fichier)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ce fichier n’est pas un groupe Secret Santa.',
    )
  })

  it('dit quand c’est l’option « an dernier » qui rend le tirage impossible', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Organisateur />)
    for (const nom of ['Alice', 'Bob'])
      await user.type(screen.getByLabelText('Nom du participant'), `${nom}{Enter}`)
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    await user.click(screen.getByRole('button', { name: 'Garder ce groupe pour l’an prochain' }))
    const contenu = await (fichiers[0] as Blob).text()
    unmount()
    localStorage.clear()

    render(<Organisateur />)
    await user.upload(
      screen.getByLabelText('Reprendre un groupe d’une année passée'),
      new File([contenu], 'g.json', { type: 'application/json' }),
    )
    expect(screen.getByRole('status')).toHaveTextContent(/Groupe repris.*2 participants/)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Pas la même personne que l’an dernier.*qui bloque/,
    )
    await user.click(screen.getByLabelText('Pas la même personne que l’an dernier'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
