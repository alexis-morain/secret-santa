import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContexteTextes } from '../../i18n/contexte'
import { en } from '../../i18n/textes'
import { PiedDePage } from '../commun/PiedDePage'
import { AssistantIA } from './AssistantIA'

const ADRESSE = `${window.location.origin}/secretsanta/mcp`

describe('page « Avec un assistant IA »', () => {
  it('donne l’adresse du serveur MCP, et la copie entière', async () => {
    const user = userEvent.setup()
    render(<AssistantIA />)
    expect(screen.getByRole('heading', { level: 1, name: 'Avec un assistant IA' })).toBeVisible()
    const adresse = screen.getByRole('region', { name: 'L’adresse du serveur' })
    expect(within(adresse).getByText(ADRESSE)).toBeInTheDocument()
    await user.click(within(adresse).getByRole('button', { name: 'Copier l’adresse' }))
    expect(await navigator.clipboard.readText()).toBe(ADRESSE)
    expect(within(adresse).getByRole('status')).toHaveTextContent('Adresse copiée.')
  })

  it('les étapes pour Claude, Claude Code et ChatGPT, avec des liens qui s’ouvrent à part', async () => {
    const user = userEvent.setup()
    render(<AssistantIA />)
    const claude = screen.getByRole('link', { name: /connecteurs de Claude/ })
    expect(claude).toHaveAttribute('href', 'https://claude.ai/customize/connectors')
    const chatgpt = screen.getByRole('link', { name: /plugins de ChatGPT/ })
    expect(chatgpt).toHaveAttribute('href', 'https://chatgpt.com/plugins')
    for (const l of [claude, chatgpt]) {
      expect(l).toHaveAttribute('target', '_blank')
      expect(l).toHaveAttribute('rel', expect.stringContaining('noopener'))
    }
    const commande = `claude mcp add --transport http secret-santa ${ADRESSE}`
    const code = screen.getByRole('region', { name: 'Claude Code' })
    expect(within(code).getByText(commande)).toBeInTheDocument()
    await user.click(within(code).getByRole('button', { name: 'Copier la commande' }))
    expect(await navigator.clipboard.readText()).toBe(commande)
  })

  it('dit le compromis sans détour, et la solution « chacun s’inscrit »', () => {
    render(<AssistantIA />)
    const voit = screen.getByRole('region', { name: 'Ce que voient le serveur et l’assistant' })
    expect(voit).toHaveTextContent(/le temps de l’appel/)
    expect(voit).toHaveTextContent(/voient les prénoms et les liens/)
    expect(voit).toHaveTextContent(/chacun s’inscrit/)
    expect(voit).toHaveTextContent(/30 jours après la fin de l’événement/)
    expect(within(voit).getByRole('link', { name: 'Confidentialité' })).toHaveAttribute(
      'href',
      '#confidentialite',
    )
  })

  it('en anglais aussi', () => {
    render(
      <ContexteTextes.Provider value={en}>
        <AssistantIA />
      </ContexteTextes.Provider>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'With an AI assistant' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Copy the address' })).toBeInTheDocument()
    expect(screen.getByText(/for the time of the call/)).toBeInTheDocument()
  })
})

describe('le pied de page mène aux autres façons de tirer', () => {
  it('vers la page des assistants IA et celle des bots', () => {
    render(<PiedDePage />)
    const nav = screen.getByRole('navigation', { name: 'Autres façons de tirer' })
    expect(within(nav).getByRole('link', { name: 'Avec un assistant IA' })).toHaveAttribute(
      'href',
      '#assistant-ia',
    )
    expect(within(nav).getByRole('link', { name: 'Avec Telegram ou Discord' })).toHaveAttribute(
      'href',
      '#bots',
    )
  })
})
