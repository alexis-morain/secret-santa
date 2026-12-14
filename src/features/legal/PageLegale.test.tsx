import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import App from './../../App'
import { chiffrerMission } from '../../crypto/lienChiffre'
import { en, fr } from '../../i18n/textes'

function ouvrir(chemin: string) {
  window.history.replaceState(null, '', chemin)
  return render(<App />)
}

afterEach(() => {
  vi.restoreAllMocks()
  document.documentElement.lang = 'fr'
})

describe('mentions légales', () => {
  it('donne l’éditeur, l’hébergeur et la licence, en français', () => {
    ouvrir('/secretsanta/#mentions-legales')
    expect(screen.getByRole('heading', { level: 1, name: 'Mentions légales' })).toBeInTheDocument()
    const page = screen.getByRole('article')
    expect(page).toHaveTextContent('Alexis Morain, entrepreneur individuel')
    expect(page).toHaveTextContent('SIRET 878 037 886 00040')
    expect(page).toHaveTextContent('Fondettes (Indre-et-Loire)')
    expect(page).toHaveTextContent('Directeur de la publication')
    expect(page).toHaveTextContent('Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107')
    expect(
      within(page).getByRole('link', { name: /mentions légales de alexis\.morain\.fr/ }),
    ).toHaveAttribute('href', 'https://alexis.morain.fr/mentions-legales/')
    expect(within(page).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/alexis-morain/secret-santa',
    )
    expect(document.title).toBe('Mentions légales · Secret Santa')
    expect(document.documentElement.lang).toBe('fr')
  })

  it('existe en anglais sous /en/', () => {
    ouvrir('/secretsanta/en/#mentions-legales')
    expect(screen.getByRole('heading', { level: 1, name: 'Legal notice' })).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveTextContent('sole trader')
    expect(document.title).toBe('Legal notice · Secret Santa')
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('confidentialité', () => {
  it('annonce aucun cookie, la date, le serveur et la CNIL, en français', () => {
    ouvrir('/secretsanta/#confidentialite')
    expect(screen.getByRole('heading', { level: 1, name: 'Confidentialité' })).toBeInTheDocument()
    const page = screen.getByRole('article')
    expect(page).toHaveTextContent('Mise à jour le 15 décembre 2026')
    expect(page).toHaveTextContent('aucun cookie')
    expect(page).toHaveTextContent('30 jours')
    expect(page).toHaveTextContent('90 jours')
    expect(page).toHaveTextContent('7 jours')
    expect(page).toHaveTextContent('Data Privacy Framework')
    expect(within(page).getByRole('link', { name: /CNIL/ })).toHaveAttribute(
      'href',
      'https://www.cnil.fr/fr/plaintes',
    )
    expect(document.title).toBe('Confidentialité · Secret Santa')
  })

  it('existe en anglais sous /en/', () => {
    ouvrir('/secretsanta/en/#confidentialite')
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument()
    const page = screen.getByRole('article')
    expect(page).toHaveTextContent('Updated 15 December 2026')
    expect(page).toHaveTextContent('no cookies')
    expect(document.title).toBe('Privacy · Secret Santa')
  })

  it('ne parle pas encore du mode « chacun s’inscrit »', () => {
    for (const t of [fr.legal, en.legal]) {
      const texte = JSON.stringify(t).toLowerCase()
      expect(texte).not.toContain('inscri')
      expect(texte).not.toContain('sign-up')
    }
  })
})

describe('contenu des deux langues', () => {
  it('a les mêmes sections, sans tiret cadratin ni adresse mail', () => {
    for (const page of ['mentions', 'confidentialite'] as const) {
      expect(en.legal[page].sections.map((s) => s.blocs.length)).toEqual(
        fr.legal[page].sections.map((s) => s.blocs.length),
      )
    }
    for (const t of [fr.legal, en.legal]) {
      const texte = JSON.stringify(t)
      expect(texte).not.toContain('—')
      expect(texte).not.toContain('@')
    }
  })
})

describe('pied de page', () => {
  it('lie les deux pages depuis l’accueil, en français', () => {
    ouvrir('/secretsanta/')
    const pied = screen.getByRole('contentinfo')
    expect(within(pied).getByRole('link', { name: 'Mentions légales' })).toHaveAttribute(
      'href',
      '#mentions-legales',
    )
    expect(within(pied).getByRole('link', { name: 'Confidentialité' })).toHaveAttribute(
      'href',
      '#confidentialite',
    )
  })

  it('les lie aussi en anglais', () => {
    ouvrir('/secretsanta/en/')
    const pied = screen.getByRole('contentinfo')
    expect(within(pied).getByRole('link', { name: 'Legal notice' })).toBeInTheDocument()
    expect(within(pied).getByRole('link', { name: 'Privacy' })).toBeInTheDocument()
  })

  it('est aussi sur un lien ouvert', async () => {
    const fragment = await chiffrerMission({ de: 'Bob', pour: 'Zoé' })
    ouvrir(`/secretsanta/#${fragment}`)
    await screen.findByText(/Ce lien est pour Bob/)
    expect(
      within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Confidentialité' }),
    ).toBeInTheDocument()
  })

  it('« Comment ça marche » renvoie vers la confidentialité', () => {
    ouvrir('/secretsanta/')
    const section = screen.getByRole('region', { name: 'Comment ça marche' })
    expect(within(section).getByRole('link', { name: 'Confidentialité' })).toHaveAttribute(
      'href',
      '#confidentialite',
    )
  })
})

describe('navigation', () => {
  it('suit le fragment sans recharger, et revient à l’accueil', async () => {
    ouvrir('/secretsanta/')
    expect(screen.getByLabelText('Nom du participant')).toBeInTheDocument()
    act(() => {
      window.location.hash = '#confidentialite'
    })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Confidentialité' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Retour/ })).toHaveAttribute('href', '/secretsanta/')
    act(() => {
      window.location.hash = ''
    })
    expect(await screen.findByLabelText('Nom du participant')).toBeInTheDocument()
  })

  it('le lien de retour reste dans la langue', () => {
    ouvrir('/secretsanta/en/#mentions-legales')
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/secretsanta/en/')
  })

  it('un lien #1. n’est jamais une page légale', async () => {
    const fragment = await chiffrerMission({ de: 'Bob', pour: 'Zoé' })
    ouvrir(`/secretsanta/#${fragment}`)
    expect(await screen.findByText(/Ce lien est pour Bob/)).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('garde le fragment en changeant de langue', () => {
    ouvrir('/secretsanta/#confidentialite')
    expect(screen.getByRole('link', { name: 'English' })).toHaveAttribute(
      'href',
      '/secretsanta/en/#confidentialite',
    )
  })
})
