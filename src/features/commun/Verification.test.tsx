import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { ContexteVerificateur } from './contexteVerificateur'
import { Verification } from './Verification'
import type { RappelsWidget, Verificateur } from './turnstile'

function fauxVerificateur() {
  const montes: RappelsWidget[] = []
  const retires: number[] = []
  const v: Verificateur = {
    monter: (_el, r) => {
      montes.push(r)
      const n = montes.length
      return () => void retires.push(n)
    },
    jetonDiscret: async () => null,
  }
  return { v, montes, retires }
}

const avec = (v: Verificateur, ui: React.ReactNode) =>
  render(<ContexteVerificateur.Provider value={v}>{ui}</ContexteVerificateur.Provider>)

describe('<Verification>', () => {
  it('monte le widget, remonte le jeton, et le retire au démontage', () => {
    const { v, montes, retires } = fauxVerificateur()
    const onJeton = vi.fn()
    const { unmount } = avec(v, <Verification onJeton={onJeton} />)
    expect(montes).toHaveLength(1)
    act(() => montes[0]?.jeton('abc'))
    expect(onJeton).toHaveBeenLastCalledWith('abc')
    unmount()
    expect(retires).toEqual([1])
  })

  it('dit « vérification en cours » tant qu’il n’y a pas de jeton, puis se tait', () => {
    const { v, montes } = fauxVerificateur()
    avec(v, <Verification onJeton={() => {}} />)
    expect(screen.getByText('Vérification anti-robot en cours…')).toBeInTheDocument()
    act(() => montes[0]?.jeton('abc'))
    expect(screen.queryByText('Vérification anti-robot en cours…')).not.toBeInTheDocument()
  })

  it('un jeton qui expire est retiré, et un nouveau widget repart', () => {
    const { v, montes } = fauxVerificateur()
    const onJeton = vi.fn()
    avec(v, <Verification onJeton={onJeton} />)
    act(() => montes[0]?.jeton('abc'))
    act(() => montes[0]?.expire())
    expect(onJeton).toHaveBeenLastCalledWith(null)
    expect(montes).toHaveLength(2)
  })

  it('si le widget ne se charge pas : message clair, jeton nul, et « Réessayer » relance', async () => {
    const { v, montes } = fauxVerificateur()
    const onJeton = vi.fn()
    avec(v, <Verification onJeton={onJeton} />)
    act(() => montes[0]?.echec())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /vérification anti-robot n’a pas pu se charger/i,
    )
    expect(onJeton).toHaveBeenLastCalledWith(null)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(montes).toHaveLength(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('une nouvelle « essai » (jeton consommé par l’envoi) remonte un widget neuf', () => {
    const { v, montes, retires } = fauxVerificateur()
    const { rerender } = avec(v, <Verification onJeton={() => {}} essai={0} />)
    rerender(
      <ContexteVerificateur.Provider value={v}>
        <Verification onJeton={() => {}} essai={1} />
      </ContexteVerificateur.Provider>,
    )
    expect(montes).toHaveLength(2)
    expect(retires).toEqual([1])
  })
})
