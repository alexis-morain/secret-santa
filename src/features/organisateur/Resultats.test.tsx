import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Resultats } from './Resultats'
import type { TirageFait } from './groupe'

const tirageInitial: TirageFait = {
  paires: [
    { de: 'Alice', pour: 'Bob', lien: 'https://x.fr/secretsanta/#1.aaa.bbb' },
    { de: 'Bob', pour: 'Alice', lien: 'https://x.fr/secretsanta/#1.ccc.ddd' },
  ],
  envoyes: [],
  vus: [],
  soiree: false,
}

function Banc() {
  const [tirage, setTirage] = useState(tirageInitial)
  return (
    <Resultats
      tirage={tirage}
      onChange={setTirage}
      onRefaire={() => {}}
      onSoiree={() => {}}
      onGarder={() => {}}
      onAjouter={() => Promise.resolve({ ok: false, raison: 'inconnu' })}
    />
  )
}

const ligne = (nom: string) => screen.getByRole('group', { name: nom })

describe('résultats et partage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'share')
  })

  it('propose WhatsApp, mail et SMS avec le lien de chacun, jamais celui d’un autre', () => {
    render(<Banc />)
    const alice = within(ligne('Alice'))
    for (const nom of ['WhatsApp', 'Mail', 'SMS']) {
      const href = alice.getByRole('link', { name: new RegExp(nom) }).getAttribute('href') ?? ''
      expect(decodeURIComponent(href)).toContain('#1.aaa.bbb')
      expect(decodeURIComponent(href)).not.toContain('#1.ccc.ddd')
    }
  })

  it('copie le lien et le confirme dans la page, sans le croire envoyé', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.click(within(ligne('Bob')).getByRole('button', { name: /Copier le lien/ }))
    expect(await navigator.clipboard.readText()).toBe('https://x.fr/secretsanta/#1.ccc.ddd')
    expect(within(ligne('Bob')).getByText('Lien copié')).toBeInTheDocument()
    expect(within(ligne('Bob')).getByRole('checkbox', { name: 'Envoyé' })).not.toBeChecked()
  })

  it('ne coche pas « envoyé » à l’ouverture de WhatsApp (rien ne dit que le message est parti)', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    const lienWa = within(ligne('Alice')).getByRole('link', { name: /WhatsApp/ })
    lienWa.addEventListener('click', (e) => e.preventDefault())
    await user.click(lienWa)
    expect(within(ligne('Alice')).getByRole('checkbox', { name: 'Envoyé' })).not.toBeChecked()
  })

  it('suit les envois cochés à la main', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    expect(screen.getByText('0 lien envoyé sur 2')).toBeInTheDocument()
    const coche = within(ligne('Alice')).getByRole('checkbox', { name: 'Envoyé' })
    await user.click(coche)
    expect(screen.getByText('1 lien envoyé sur 2')).toBeInTheDocument()
    await user.click(within(ligne('Bob')).getByRole('checkbox', { name: 'Envoyé' }))
    expect(screen.getByText('2 liens envoyés sur 2')).toBeInTheDocument()
    await user.click(coche)
    expect(screen.getByText('1 lien envoyé sur 2')).toBeInTheDocument()
  })

  it('nomme chaque carte même avec un prénom composé', () => {
    const tirage: TirageFait = {
      paires: [
        { de: 'Marie Claire', pour: 'Jean-Pierre', lien: 'https://x/#1.a.b' },
        { de: 'Jean-Pierre', pour: 'Marie Claire', lien: 'https://x/#1.c.d' },
      ],
      envoyes: [],
      vus: [],
      soiree: false,
    }
    render(
      <Resultats
        tirage={tirage}
        onChange={() => {}}
        onRefaire={() => {}}
        onSoiree={() => {}}
        onGarder={() => {}}
        onAjouter={() => Promise.resolve({ ok: false, raison: 'inconnu' })}
      />,
    )
    expect(screen.getByRole('group', { name: 'Marie Claire' })).toBeInTheDocument()
  })

  it('utilise le partage du téléphone quand il existe', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    const user = userEvent.setup()
    render(<Banc />)
    await user.click(within(ligne('Alice')).getByRole('button', { name: /Partager/ }))
    expect(share).toHaveBeenCalledWith({
      title: 'Secret Santa',
      text: expect.stringContaining('https://x.fr/secretsanta/#1.aaa.bbb') as string,
    })
    expect(within(ligne('Alice')).getByRole('checkbox', { name: 'Envoyé' })).toBeChecked()
  })

  it('ne coche rien si le partage du téléphone est annulé', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('annulé', 'AbortError'))
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    const user = userEvent.setup()
    render(<Banc />)
    await user.click(within(ligne('Alice')).getByRole('button', { name: /Partager/ }))
    expect(within(ligne('Alice')).getByRole('checkbox', { name: 'Envoyé' })).not.toBeChecked()
  })

  it('n’affiche pas « Partager » sans partage natif', () => {
    render(<Banc />)
    expect(
      within(ligne('Alice')).queryByRole('button', { name: /Partager/ }),
    ).not.toBeInTheDocument()
  })
})
