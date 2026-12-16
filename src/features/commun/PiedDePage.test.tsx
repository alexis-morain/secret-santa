import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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

describe('le pied de page mène à l’activité et aux autres projets d’Alexis', () => {
  const nav = () => screen.getByRole('navigation', { name: /autres projets|other work/ })
  const lien = (nom: RegExp) => within(nav()).getByRole('link', { name: nom })

  it('en français : le nom mène au site vitrine, puis activité, scrapers, création de site, SaaS Radar, Malt, LinkedIn', () => {
    render(<PiedDePage />)
    expect(screen.getByRole('link', { name: 'Alexis Morain' })).toHaveAttribute(
      'href',
      'https://alexis.morain.fr/',
    )
    expect(nav()).toHaveAccessibleName('Mes autres projets')
    expect(lien(/Outbound et automatisation IA/)).toHaveAttribute(
      'href',
      'https://alexis.morain.fr/',
    )
    expect(lien(/Scrapers/)).toHaveAttribute('href', 'https://alexis.morain.fr/scrapers/')
    expect(lien(/Création de site/)).toHaveAttribute(
      'href',
      'https://alexis.morain.fr/creation-site-internet/',
    )
    expect(lien(/SaaS Radar/)).toHaveAttribute('href', 'https://www.saasradar.fr/')
    expect(lien(/Malt/)).toHaveAttribute('href', 'https://www.malt.fr/profile/alexismorain')
    expect(lien(/LinkedIn/)).toHaveAttribute('href', 'https://www.linkedin.com/in/alexis-morain/')
    for (const a of within(nav()).getAllByRole('link')) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', expect.stringContaining('noopener'))
    }
  })

  it('en anglais : les versions anglaises quand elles existent', () => {
    render(
      <ContexteTextes.Provider value={en}>
        <PiedDePage />
      </ContexteTextes.Provider>,
    )
    expect(screen.getByRole('link', { name: 'Alexis Morain' })).toHaveAttribute(
      'href',
      'https://alexis.morain.fr/en/',
    )
    expect(nav()).toHaveAccessibleName('My other work')
    expect(lien(/scrapers/i)).toHaveAttribute('href', 'https://alexis.morain.fr/en/scrapers/')
    expect(lien(/SaaS Radar/)).toHaveAttribute('href', 'https://www.saasradar.fr/en')
    // La page « création de site » n'existe qu'en français : le libellé le dit.
    expect(lien(/Website creation \(in French\)/)).toHaveAttribute(
      'href',
      'https://alexis.morain.fr/creation-site-internet/',
    )
  })
})
