import { legalEn, legalFr } from '../../i18n/legal'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import App from './../../App'
import { chiffrerMission } from '../../crypto/lienChiffre'

function ouvrir(chemin: string) {
  window.history.replaceState(null, '', chemin)
  return render(<App />)
}

afterEach(() => {
  vi.restoreAllMocks()
  document.documentElement.lang = 'fr'
})

describe('mentions légales', () => {
  it('donne l’éditeur, l’hébergeur et la licence, en français', async () => {
    ouvrir('/secretsanta/#mentions-legales')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mentions légales' }),
    ).toBeInTheDocument()
    const page = screen.getByRole('article')
    expect(page).toHaveTextContent('Alexis Morain, entrepreneur individuel')
    expect(page).toHaveTextContent('SIRET 878 037 886 00040')
    expect(page).toHaveTextContent('Fondettes (Indre-et-Loire)')
    expect(page).toHaveTextContent('+1 888 993 5273')
    expect(page).toHaveTextContent('Directeur de la publication')
    expect(page).toHaveTextContent('Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107')
    const mail = within(page).getByRole('link', { name: 'alexis@morain.fr' })
    expect(mail).toHaveAttribute('href', 'mailto:alexis@morain.fr')
    // Un lien de mail ouvre la messagerie, pas un nouvel onglet.
    expect(mail).not.toHaveAttribute('target')
    expect(within(page).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/alexis-morain/secret-santa',
    )
    expect(document.title).toBe('Mentions légales · Secret Santa')
    expect(document.documentElement.lang).toBe('fr')
  })

  it('existe en anglais sous /en/', async () => {
    ouvrir('/secretsanta/en/#mentions-legales')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Legal notice' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveTextContent('sole trader')
    expect(screen.getByRole('article')).toHaveTextContent('Editorial director: Alexis Morain')
    expect(screen.getByRole('article')).not.toHaveTextContent('Publication director')
    expect(screen.getByRole('article')).toHaveTextContent('+1 888 993 5273')
    expect(
      within(screen.getByRole('article')).getByRole('link', { name: 'alexis@morain.fr' }),
    ).toHaveAttribute('href', 'mailto:alexis@morain.fr')
    expect(document.title).toBe('Legal notice · Secret Santa')
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('confidentialité', () => {
  it('annonce aucun cookie, la date, le serveur et la CNIL, en français', async () => {
    ouvrir('/secretsanta/#confidentialite')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Confidentialité' }),
    ).toBeInTheDocument()
    const page = screen.getByRole('article')
    expect(page).toHaveTextContent('Mise à jour le 16 décembre 2026')
    expect(page).toHaveTextContent('aucune mesure d’audience de notre part')
    expect(page).toHaveTextContent('strictement nécessaire')
    expect(page).toHaveTextContent('article 82')
    expect(page).toHaveTextContent('Cloudflare, Inc. héberge l’appli')
    expect(page).toHaveTextContent('Bots Telegram et Discord')
    expect(page).toHaveTextContent('Assistants IA (MCP)')
    expect(page).toHaveTextContent('le serveur reçoit en clair les prénoms')
    expect(page).toHaveTextContent('un bot est un serveur')
    expect(page).toHaveTextContent(
      'Tout est effacé 30 jours après le jour de l’événement, ou 60 jours après la création',
    )
    expect(page).toHaveTextContent('Telegram et Discord sont des services tiers')
    expect(page).toHaveTextContent('Vérification anti-robots')
    expect(page).toHaveTextContent('Cloudflare Turnstile')
    expect(page).toHaveTextContent('jamais sur l’accueil ni quand tu ouvres un lien')
    expect(page).toHaveTextContent('aucun cookie publicitaire')
    expect(page).toHaveTextContent('Resend envoie les mails de confirmation et de rappel')
    expect(page).toHaveTextContent('stocke ses données aux États-Unis')
    expect(page).toHaveTextContent(
      'clauses contractuelles types de l’UE, intégrées à son accord de sous-traitance',
    )
    expect(page).toHaveTextContent('Data Privacy Framework UE-États-Unis auquel Resend adhère')
    expect(page).toHaveTextContent('Les traces d’envoi sont conservées 30 jours')
    expect(page).toHaveTextContent('effacée au bout de 48 h')
    expect(page).toHaveTextContent('effacée juste après le dernier rappel')
    expect(page).toHaveTextContent('Rappels par mail')
    expect(page).toHaveTextContent('Les rappels par mail reposent sur ton consentement')
    expect(page).toHaveTextContent('pays, la ville approximative et le réseau')
    expect(page).toHaveTextContent('ne garde pas ton adresse IP')
    expect(page).toHaveTextContent('Le serveur garde ces textes chiffrés')
    expect(page).toHaveTextContent('30 jours après le jour de l’événement')
    expect(page).toHaveTextContent('ou à la date prévue si le serveur ne répond pas')
    expect(page).toHaveTextContent('chacun s’inscrit lui-même')
    expect(page).toHaveTextContent(
      'la date de l’événement (pour programmer l’effacement), le nombre d’inscrits, les horaires',
    )
    expect(page).toHaveTextContent('il ne garde que l’empreinte')
    expect(page).toHaveTextContent('n’ajoute aucun envoi')
    expect(page).toHaveTextContent('n’envoient rien non plus')
    expect(page).toHaveTextContent('Le droit de t’opposer vaut pour la limitation du débit')
    expect(page).not.toHaveTextContent('rien n’est envoyé')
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

  it('existe en anglais sous /en/', async () => {
    ouvrir('/secretsanta/en/#confidentialite')
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument()
    const page = screen.getByRole('article')
    expect(page).toHaveTextContent('Updated 16 December 2026')
    expect(page).toHaveTextContent('no cookies')
    expect(page).toHaveTextContent('no analytics of our own')
    expect(page).toHaveTextContent('strictly necessary')
    expect(page).toHaveTextContent('Cloudflare, Inc. hosts the app')
    expect(page).toHaveTextContent('Telegram and Discord bots')
    expect(page).toHaveTextContent('AI assistants (MCP)')
    expect(page).toHaveTextContent('the server receives first names')
    expect(page).toHaveTextContent('a bot is a server')
    expect(page).toHaveTextContent('60 days after creation when there is no date')
    expect(page).toHaveTextContent('Telegram and Discord are third-party services')
    expect(page).toHaveTextContent('Bot check')
    expect(page).toHaveTextContent('Cloudflare Turnstile')
    expect(page).toHaveTextContent('never on the home page or when you open a link')
    expect(page).toHaveTextContent('no advertising cookie is set')
    expect(page).toHaveTextContent('Resend sends the confirmation and reminder emails')
    expect(page).toHaveTextContent('stores its data in the United States')
    expect(page).toHaveTextContent('deleted after 48 hours')
    expect(page).toHaveTextContent('deleted right after the last reminder')
    expect(page).toHaveTextContent('Email reminders')
    expect(page).toHaveTextContent('Email reminders rest on your consent')
    expect(page).toHaveTextContent('country, approximate city and network')
    expect(page).toHaveTextContent('does not keep your IP address')
    expect(page).toHaveTextContent('The server keeps these encrypted texts')
    expect(page).toHaveTextContent('everyone signs up themselves')
    expect(page).toHaveTextContent(
      'the event date (to schedule deletion), the number of sign-ups, the times',
    )
    expect(page).toHaveTextContent('it only keeps the fingerprint')
    expect(page).toHaveTextContent('Nor do the long fallback links')
    expect(page).toHaveTextContent('The right to object applies to rate limiting')
    expect(document.title).toBe('Privacy · Secret Santa')
  })

  it('parle du mode « chacun s’inscrit », puisqu’il existe', () => {
    expect(JSON.stringify(legalFr.confidentialite).toLowerCase()).toContain('inscri')
    expect(JSON.stringify(legalEn.confidentialite).toLowerCase()).toContain('signs up')
  })
})

describe('contenu des deux langues', () => {
  it('a les mêmes sections, sans tiret cadratin, et une seule adresse mail : le contact', () => {
    for (const page of ['mentions', 'confidentialite'] as const) {
      expect(legalEn[page].sections.map((s) => s.blocs.length)).toEqual(
        legalFr[page].sections.map((s) => s.blocs.length),
      )
    }
    for (const t of [legalFr, legalEn]) {
      const texte = JSON.stringify(t)
      expect(texte).not.toContain('—')
      expect(texte.match(/[\w.+-]+@[\w.-]+/g) ?? []).toEqual(
        expect.arrayContaining(['alexis@morain.fr']),
      )
      expect(new Set(texte.match(/[\w.+-]+@[\w.-]+/g))).toEqual(new Set(['alexis@morain.fr']))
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

describe('structure', () => {
  it('le pied de page est hors de <main>, sur chaque écran', async () => {
    const fragment = await chiffrerMission({ de: 'Bob', pour: 'Zoé' })
    for (const chemin of [
      '/secretsanta/',
      '/secretsanta/#confidentialite',
      `/secretsanta/#${fragment}`,
      '/secretsanta/#inscription',
      `/secretsanta/#g.${'A'.repeat(22)}.${'B'.repeat(43)}`,
      `/secretsanta/#o.${'A'.repeat(22)}.${'B'.repeat(43)}.${'C'.repeat(43)}`,
      `/secretsanta/#p.${'A'.repeat(22)}.${'0'.repeat(24)}.${'B'.repeat(43)}.${'C'.repeat(43)}.${'D'.repeat(184)}`,
    ]) {
      const { unmount } = ouvrir(chemin)
      const pied = await screen.findByRole('contentinfo')
      const mains = screen.getAllByRole('main')
      expect(mains, chemin).toHaveLength(1)
      expect(mains[0], chemin).not.toContainElement(pied)
      expect(document.querySelectorAll('footer'), chemin).toHaveLength(1)
      unmount()
    }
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
