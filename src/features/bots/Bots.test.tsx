import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { ContexteTextes } from '../../i18n/contexte'
import { en } from '../../i18n/textes'
import { Explication } from '../groupe/Explication'
import { Bots } from './Bots'
import { lienDiscord, lienTelegram } from './config'

afterEach(() => vi.unstubAllGlobals())

const config = (corps: unknown, statut = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(corps, { status: statut })),
  )

describe('page « Avec Telegram ou Discord »', () => {
  it('donne les liens d’ajout des bots quand ils existent', async () => {
    config({ turnstile: 'x', telegram: 'SantaTestBot', discord: '1234567890' })
    render(<Bots />)
    const t = await screen.findByRole('link', { name: /Ajouter sur Telegram/ })
    expect(t).toHaveAttribute('href', 'https://t.me/SantaTestBot')
    const d = screen.getByRole('link', { name: /Ajouter sur Discord/ })
    expect(d.getAttribute('href')).toBe(
      'https://discord.com/oauth2/authorize?client_id=1234567890&scope=bot%20applications.commands&permissions=0',
    )
    for (const l of [t, d]) expect(l).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  it('un seul des deux bots : seul son lien', async () => {
    config({ telegram: 'SantaTestBot', discord: null })
    render(<Bots />)
    await screen.findByRole('link', { name: /Ajouter sur Telegram/ })
    // Le pied de page mène aussi à cette page (« Avec Telegram ou Discord ») : on regarde la page seule.
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: /Discord/ }),
    ).not.toBeInTheDocument()
  })

  it('aucun bot (variables vides) ou serveur sans réponse : pas de lien, message neutre', async () => {
    config({ telegram: null, discord: null })
    const { unmount } = render(<Bots />)
    expect(await screen.findByText(/pas encore disponibles/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ajouter sur/ })).not.toBeInTheDocument()
    unmount()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('réseau'))),
    )
    render(<Bots />)
    expect(await screen.findByText(/pas encore disponibles/)).toBeInTheDocument()
  })

  it('dit sans détour ce que le bot voit et garde, et ses limites', async () => {
    config({ telegram: null, discord: null })
    render(<Bots />)
    await screen.findByText(/pas encore disponibles/)
    expect(screen.getByText(/lit les prénoms et garde les paires en clair/)).toBeInTheDocument()
    expect(screen.getByText(/30 jours après le jour de l’événement/)).toBeInTheDocument()
    expect(screen.getByText(/60 jours après la création/)).toBeInTheDocument()
    expect(screen.getByText(/Telegram et Discord sont des services tiers/)).toBeInTheDocument()
    expect(screen.getByText(/Pas d’exclusions/)).toBeInTheDocument()
    for (const l of screen.getAllByRole('link', { name: 'Confidentialité' })) {
      expect(l).toHaveAttribute('href', '#confidentialite')
    }
  })

  it('en anglais aussi', async () => {
    config({ telegram: 'SantaTestBot', discord: null })
    render(
      <ContexteTextes.Provider value={en}>
        <Bots />
      </ContexteTextes.Provider>,
    )
    expect(await screen.findByRole('link', { name: /Add on Telegram/ })).toBeInTheDocument()
    expect(
      screen.getByText(/reads the first names and keeps the pairs in clear/),
    ).toBeInTheDocument()
  })
})

describe('adresses des bots', () => {
  it('refusent un nom ou un identifiant qui ne ressemble pas à ce qu’ils sont', () => {
    expect(lienTelegram('SantaTestBot')).toBe('https://t.me/SantaTestBot')
    expect(lienTelegram('../x')).toBeNull()
    expect(lienTelegram('a b')).toBeNull()
    expect(lienTelegram(null)).toBeNull()
    expect(lienTelegram(12)).toBeNull()
    expect(lienDiscord('123')).toBeNull()
    expect(lienDiscord('1234567890&x=1')).toBeNull()
    expect(lienDiscord('1234567890')).toContain('client_id=1234567890')
  })
})

describe('lien depuis « Comment ça marche » du mode inscription', () => {
  it('renvoie vers la page des bots, en français comme en anglais', () => {
    const { unmount } = render(<Explication />)
    expect(screen.getByRole('link', { name: /Tu préfères Telegram ou Discord/ })).toHaveAttribute(
      'href',
      '#bots',
    )
    unmount()
    render(
      <ContexteTextes.Provider value={en}>
        <Explication />
      </ContexteTextes.Provider>,
    )
    expect(screen.getByRole('link', { name: /Prefer Telegram or Discord/ })).toHaveAttribute(
      'href',
      '#bots',
    )
  })
})
