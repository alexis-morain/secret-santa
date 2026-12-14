import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LienGarde } from './LienGarde'
import { tronquer } from './tronquer'

const LONG = `http://localhost/secretsanta/#p.${'a'.repeat(300)}`

describe('lien à garder', () => {
  it('tronque un lien long, garde un lien court tel quel', () => {
    expect(tronquer('http://x/#g.abc')).toBe('http://x/#g.abc')
    const t = tronquer(LONG)
    expect(t.length).toBeLessThan(70)
    expect(t).toContain('…')
    expect(t.startsWith('http://localhost/secretsanta/#p.')).toBe(true)
    expect(t.endsWith(LONG.slice(-6))).toBe(true)
  })

  it('montre la version tronquée, jamais les 300 caractères', () => {
    render(<LienGarde lien={LONG} message="Mon lien" />)
    expect(screen.queryByText(LONG)).not.toBeInTheDocument()
    expect(document.querySelector('code')?.textContent).toContain('…')
  })

  it('copie le lien entier', async () => {
    const user = userEvent.setup()
    render(<LienGarde lien={LONG} message="Mon lien" />)
    await user.click(screen.getByRole('button', { name: 'Copier le lien' }))
    expect(await navigator.clipboard.readText()).toBe(LONG)
    expect(await screen.findByText('Lien copié')).toBeInTheDocument()
  })

  it('propose le partage du téléphone quand il existe', async () => {
    const partager = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: partager, configurable: true })
    const user = userEvent.setup()
    render(<LienGarde lien={LONG} message="Mon lien" />)
    await user.click(screen.getByRole('button', { name: 'Partager' }))
    expect(partager).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining(LONG) }),
    )
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  })

  it('donne le lien à sélectionner quand la copie échoue', async () => {
    const user = userEvent.setup()
    // Après setup : user-event pose sa propre fausse presse-papiers.
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('refusé')) },
      configurable: true,
    })
    render(<LienGarde lien={LONG} message="Mon lien" />)
    await user.click(screen.getByRole('button', { name: 'Copier le lien' }))
    expect(await screen.findByDisplayValue(LONG)).toBeInTheDocument()
  })
})
