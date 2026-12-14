import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Bouton, Champ, Papier } from './index'

describe('composants de base', () => {
  it('Bouton : variante en classe, lien quand il a une adresse', () => {
    render(
      <>
        <Bouton variante="principal">Lancer</Bouton>
        <Bouton variante="discret" href="/secretsanta/">
          Accueil
        </Bouton>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Lancer' })).toHaveClass('bouton-principal')
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/secretsanta/')
  })

  it('Champ : étiquette reliée, aide et erreur annoncées avec le champ', () => {
    render(
      <Champ etiquette="Budget" aide="Par personne" erreur="Trop long">
        {(props) => <input {...props} />}
      </Champ>,
    )
    const champ = screen.getByLabelText('Budget')
    expect(champ).toHaveAccessibleDescription('Par personne Trop long')
    expect(champ).toHaveAttribute('aria-invalid', 'true')
  })

  it('Papier : un élément au choix, avec la classe du papier', () => {
    render(<Papier as="li">Alice</Papier>)
    expect(screen.getByRole('listitem')).toHaveClass('papier')
  })
})
