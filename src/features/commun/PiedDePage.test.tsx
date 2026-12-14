import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContexteTextes } from '../../i18n/contexte'
import { en } from '../../i18n/textes'
import { Organisateur } from '../organisateur/Organisateur'
import { PiedDePage } from './PiedDePage'

const pied = () => document.querySelector('footer .pied-texte p:nth-of-type(2)')?.textContent ?? ''

describe('le pied de page dit ce que le serveur garde, mode par mode', () => {
  it('liens courts : les prénoms ne partent jamais, textes chiffrés illisibles sans les liens', () => {
    render(<PiedDePage mode="liens" />)
    expect(pied()).toMatch(/Les prénoms ne quittent jamais ton navigateur/)
    expect(pied()).toMatch(
      /textes chiffrés, illisibles sans tes liens, effacés 30 jours après l’événement/,
    )
    expect(pied()).not.toMatch(/Rien n’est envoyé/)
  })

  it('mode soirée : rien de plus n’est envoyé', () => {
    render(<PiedDePage mode="soiree" />)
    expect(pied()).toMatch(/Le mode soirée n’envoie rien de plus/)
  })

  it('inscription : données chiffrées, et ce que le serveur voit en clair', () => {
    render(<PiedDePage mode="inscription" />)
    expect(pied()).toMatch(/données chiffrées qu’il ne peut pas lire/)
    expect(pied()).toMatch(/la date de l’événement, le nombre d’inscrits et les horaires/)
  })

  it('accueil : présente les deux modes', () => {
    render(<PiedDePage mode="accueil" />)
    expect(pied()).toMatch(/Si tu écris les prénoms toi-même/)
    expect(pied()).toMatch(/Si chacun s’inscrit/)
    expect(pied()).toMatch(/la date de l’événement, le nombre d’inscrits et les horaires/)
  })

  it('en anglais aussi', () => {
    render(
      <ContexteTextes.Provider value={en}>
        <PiedDePage mode="inscription" />
      </ContexteTextes.Provider>,
    )
    expect(pied()).toMatch(/the event date, the number of sign-ups and the times/)
  })

  it('sur l’écran du mode soirée, le pied est celui du mode soirée', async () => {
    const user = userEvent.setup()
    render(<Organisateur />)
    const champ = screen.getByLabelText('Nom du participant')
    for (const nom of ['Alice', 'Bob', 'Chloé']) await user.type(champ, `${nom}{Enter}`)
    await user.click(screen.getByRole('button', { name: /Lancer le tirage/ }))
    await screen.findByText(/Tirage prêt/)
    expect(pied()).toMatch(/Les prénoms ne quittent jamais ton navigateur/)
    await user.click(screen.getByRole('button', { name: 'Mode soirée' }))
    await screen.findByText(/Passe le téléphone/)
    expect(pied()).toMatch(/Le mode soirée n’envoie rien de plus/)
  })
})
