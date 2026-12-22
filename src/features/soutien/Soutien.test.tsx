import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ContexteTextes } from '../../i18n/contexte'
import { en } from '../../i18n/textes'
import { PiedDePage } from '../commun/PiedDePage'
import { Soutien } from './Soutien'

const LIENS = [
  ['GitHub Sponsors', 'https://github.com/sponsors/alexis-morain'],
  ['Ko-fi', 'https://ko-fi.com/alexismorain'],
  ['Buy Me a Coffee', 'https://buymeacoffee.com/alexismorain'],
  ['PayPal', 'https://paypal.me/alexmorain2612'],
] as const

describe('page de soutien', () => {
  it('donne les quatre liens dans l’ordre, qui s’ouvrent à part', () => {
    render(<Soutien />)
    expect(screen.getByRole('heading', { level: 1, name: 'Soutenir Secret Santa' })).toBeVisible()
    const boutons = LIENS.map(([nom]) => screen.getByRole('link', { name: nom }))
    boutons.forEach((l, i) => {
      expect(l).toHaveAttribute('href', LIENS[i]?.[1])
      expect(l).toHaveAttribute('target', '_blank')
      expect(l).toHaveAttribute('rel', expect.stringContaining('noopener'))
    })
    expect(
      screen.getByText('Soutien volontaire, sans contrepartie. Pas de reçu fiscal.'),
    ).toBeVisible()
  })

  it('existe en anglais', () => {
    render(
      <ContexteTextes.Provider value={en}>
        <Soutien />
      </ContexteTextes.Provider>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Support Secret Santa' })).toBeVisible()
    expect(screen.getByText('Voluntary support, nothing in return. No tax receipt.')).toBeVisible()
  })

  it('le pied de page y mène, dans chaque langue', () => {
    const { unmount } = render(<PiedDePage />)
    expect(screen.getByRole('link', { name: 'Soutenir' })).toHaveAttribute('href', '#soutenir')
    unmount()
    render(
      <ContexteTextes.Provider value={en}>
        <PiedDePage />
      </ContexteTextes.Provider>,
    )
    expect(screen.getByRole('link', { name: 'Support' })).toHaveAttribute('href', '#support')
  })
})
