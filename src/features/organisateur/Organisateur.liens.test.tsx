import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'
import { dechiffrerMission } from '../../crypto/lienChiffre'

describe('liens produits par l’écran organisateur', () => {
  it('donne à chacun un lien chiffré vers sa cible, sans nom lisible dans l’adresse', async () => {
    const noms = ['Alice', 'Bob', 'Chloé', 'David']
    const user = userEvent.setup()
    render(<Organisateur />)
    const champ = screen.getByPlaceholderText('Nom du participant')
    for (const nom of noms) await user.type(champ, `${nom}{Enter}`)
    await user.type(screen.getByPlaceholderText('Lieu (ex. : chez Maman)'), 'Chez Zoé')
    await user.selectOptions(screen.getByLabelText('Qui'), 'Alice')
    await user.selectOptions(screen.getByLabelText('Personne à ne pas tirer'), 'Bob')
    await user.click(screen.getByRole('button', { name: 'Ajouter l’exclusion' }))
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)

    const cibles: string[] = []
    for (const nom of noms) {
      await user.click(
        within(screen.getByRole('group', { name: nom })).getByRole('button', {
          name: 'Copier le lien',
        }),
      )
      const url = await navigator.clipboard.readText()
      expect(url.startsWith(`${window.location.origin}/secretsanta/#1.`)).toBe(true)
      for (const autre of noms) expect(url).not.toContain(autre)
      const mission = await dechiffrerMission(url.split('#')[1] ?? '')
      expect(mission?.de).toBe(nom)
      expect(mission?.lieu).toBe('Chez Zoé')
      expect(mission?.pour).not.toBe(nom)
      cibles.push(mission?.pour ?? '')
    }
    expect([...cibles].sort()).toEqual([...noms].sort())
    expect(cibles[0]).not.toBe('Bob')
    expect(cibles[1]).not.toBe('Alice')
  })
})
