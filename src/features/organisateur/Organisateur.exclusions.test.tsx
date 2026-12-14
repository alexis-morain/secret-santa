import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Organisateur } from './Organisateur'

async function groupe(noms: string[]) {
  const user = userEvent.setup()
  render(<Organisateur />)
  const champ = screen.getByLabelText('Nom du participant')
  for (const nom of noms) await user.type(champ, `${nom}{Enter}`)
  return user
}

async function exclure(
  user: ReturnType<typeof userEvent.setup>,
  de: string,
  pour: string,
  couple: boolean,
) {
  await user.selectOptions(screen.getByLabelText('Qui'), de)
  await user.selectOptions(screen.getByLabelText('Personne à ne pas tirer'), pour)
  const caseCouple = screen.getByLabelText('Dans les deux sens (couple)')
  if ((caseCouple as HTMLInputElement).checked !== couple) await user.click(caseCouple)
  await user.click(screen.getByRole('button', { name: 'Ajouter l’exclusion' }))
}

describe('exclusions dans l’écran organisateur', () => {
  it('ajoute un couple sur une ligne, une exclusion simple sur une autre, et les retire', async () => {
    const user = await groupe(['Alice', 'Bob', 'Chloé'])
    await exclure(user, 'Alice', 'Bob', true)
    await exclure(user, 'Chloé', 'Alice', false)
    expect(screen.getByText('Alice et Bob ne se tirent pas')).toBeInTheDocument()
    expect(screen.getByText('Chloé ne tire pas Alice')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Retirer\u00a0: Alice et Bob ne se tirent pas' }),
    )
    expect(screen.queryByText('Alice et Bob ne se tirent pas')).not.toBeInTheDocument()
  })

  it('dit qui bloque dès que les exclusions rendent le tirage impossible, avant tout clic', async () => {
    const user = await groupe(['Alice', 'Bob', 'Chloé'])
    await exclure(user, 'Alice', 'Bob', false)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await exclure(user, 'Alice', 'Chloé', false)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Alice ne peut offrir à personne : retire une de ses exclusions.',
    )
    expect(screen.getByRole('button', { name: /Lancer le tirage/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Retirer\u00a0: Alice ne tire pas Chloé' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Lancer le tirage/ })).toBeEnabled()
  })

  it('ne garde pas en douce un nom retiré du groupe dans les listes', async () => {
    const user = await groupe(['Alice', 'Bob', 'Chloé'])
    await user.selectOptions(screen.getByLabelText('Qui'), 'Chloé')
    const ligneChloe = screen
      .getAllByRole('listitem')
      .find((li) => li.textContent?.startsWith('Chloé'))
    if (!ligneChloe) throw new Error('Chloé absente')
    await user.click(within(ligneChloe).getByRole('button'))
    expect(screen.getByLabelText('Qui')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Ajouter l’exclusion' })).toBeDisabled()
  })

  it('oublie les exclusions de quelqu’un qu’on retire du groupe', async () => {
    const user = await groupe(['Alice', 'Bob', 'Chloé'])
    await exclure(user, 'Alice', 'Bob', true)
    const ligneBob = screen.getAllByRole('listitem').find((li) => li.textContent?.startsWith('Bob'))
    if (!ligneBob) throw new Error('Bob absent')
    await user.click(within(ligneBob).getByRole('button'))
    expect(screen.queryByText(/ne se tirent pas/)).not.toBeInTheDocument()
  })
})
