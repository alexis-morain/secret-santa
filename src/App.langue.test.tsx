import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'
import { chiffrerMission } from './crypto/lienChiffre'

describe('langue de l’appli', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.lang = 'fr'
  })

  it('parle anglais sous /en/, avec le lien vers le français', () => {
    window.history.replaceState(null, '', '/secretsanta/en/')
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Set up the draw')
    expect(screen.getByRole('link', { name: 'Français' })).toHaveAttribute('href', '/secretsanta/')
    expect(document.documentElement.lang).toBe('en')
  })

  it('passe à /en/ pour un navigateur en anglais, sans perdre le lien ouvert', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    const fragment = await chiffrerMission({ de: 'Bob', pour: 'Zoé' })
    window.history.replaceState(null, '', `/secretsanta/#${fragment}`)
    render(<App />)
    expect(window.location.pathname).toBe('/secretsanta/en/')
    expect(window.location.hash).toBe(`#${fragment}`)
    expect(
      await screen.findByText('This link is for Bob. If you are not Bob, do not open it.'),
    ).toBeInTheDocument()
  })

  it('reste en français par défaut, avec le lien vers l’anglais', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR'])
    window.history.replaceState(null, '', '/secretsanta/')
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Prépare le tirage')
    const lien = screen.getByRole('link', { name: 'English' })
    expect(lien).toHaveAttribute('href', '/secretsanta/en/')
    expect(lien).toHaveAttribute('lang', 'en')
  })
})
