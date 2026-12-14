import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import {
  chiffrerChamp,
  exporterCleGroupe,
  genererCleGroupe,
  genererPaireMessagerie,
} from '../../crypto/groupe'
import { ContexteTextes } from '../../i18n/contexte'
import { en } from '../../i18n/textes'
import { Organisateur } from '../organisateur/Organisateur'
import { ErreurApi } from './api'
import { ContexteApi } from './contexteApi'
import { GroupeOrganisateur } from './GroupeOrganisateur'
import { Invitation } from './Invitation'
import { lireLienGroupe } from './liens'
import { NouveauGroupe } from './NouveauGroupe'
import { PagePerso } from './PagePerso'
import { creerServeurFactice, type ServeurFactice } from './serveurFactice'
import { lireSauvegarde } from './stockage'
import { chiffrerEvenement } from './vue'

const G = 'G'.repeat(22)

beforeEach(() => {
  window.location.hash = ''
})

function avec(serveur: ServeurFactice, ui: ReactNode) {
  return render(<ContexteApi.Provider value={serveur.client}>{ui}</ContexteApi.Provider>)
}

/** Un groupe déjà créé, avec ses inscrits, comme le serveur le garderait. */
async function preparer(prenoms: string[]) {
  const s = creerServeurFactice()
  const kg = await genererCleGroupe()
  const kgTexte = await exporterCleGroupe(kg)
  const cree = await s.client.creer({
    evenement: await chiffrerEvenement(kg, {
      date: '2026-12-24',
      lieu: 'Chez Maman',
      budget: '20 €',
      notes: '',
    }),
    reglages: { messagerie: true, maxParticipants: 20 },
  })
  const membres = []
  for (const prenom of prenoms) {
    const paire = await genererPaireMessagerie()
    const r = await s.client.rejoindre(G, {
      prenom: await chiffrerChamp(kg, 'prenom', prenom),
      idee: await chiffrerChamp(kg, 'idee', `Idée de ${prenom}`),
      clePublique: paire.publique,
    })
    membres.push({ prenom, id: r.participant, jeton: r.jeton, privee: paire.privee })
  }
  return { s, kg, kgTexte, organisateur: cree.jetonOrganisateur, membres }
}

describe('choix du mode', () => {
  it('propose les deux façons de faire dès l’accueil, et garde le mode sans serveur', async () => {
    render(<Organisateur />)
    expect(screen.getByRole('link', { name: 'J’écris tous les prénoms' })).toHaveAttribute(
      'href',
      '#atelier',
    )
    expect(screen.getByRole('link', { name: 'Chacun s’inscrit lui-même' })).toHaveAttribute(
      'href',
      '#inscription',
    )
    expect(screen.getByLabelText('Nom du participant')).toBeInTheDocument()
  })
})

describe('création du groupe', () => {
  it('chiffre l’événement avant l’envoi et garde ses clés dans le navigateur', async () => {
    const s = creerServeurFactice()
    const user = userEvent.setup()
    avec(s, <NouveauGroupe />)
    await user.type(screen.getByLabelText('Lieu'), 'Chez Maman')
    await user.click(screen.getByRole('button', { name: 'Créer le groupe' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#o\./))
    expect(s.journal.join()).not.toContain('Chez Maman')
    const lien = lireLienGroupe(window.location.hash)
    expect(lien?.type).toBe('organisateur')
    expect(Object.values(lireSauvegarde(localStorage))[0]?.organisateur).toBe(s.groupe.organisateur)
  })

  it('dit ce que le serveur garde, sans détour', () => {
    avec(creerServeurFactice(), <NouveauGroupe />)
    expect(screen.getByText(/ne garde que des données qu’il ne peut pas lire/)).toBeInTheDocument()
    expect(
      screen.getByText(/30 jours après l’événement/, { selector: 'footer p' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Rien n’est envoyé à un serveur/)).not.toBeInTheDocument()
  })
})

describe('anglais', () => {
  it('traduit les écrans du mode inscription, pied compris', () => {
    render(
      <ContexteTextes.Provider value={en}>
        <ContexteApi.Provider value={creerServeurFactice().client}>
          <NouveauGroupe />
        </ContexteApi.Provider>
      </ContexteTextes.Provider>,
    )
    expect(screen.getByRole('heading', { name: 'Create your group' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create the group' })).toBeInTheDocument()
    expect(
      screen.getByText(/deleted 30 days after the event/, { selector: 'footer p' }),
    ).toBeInTheDocument()
  })
})

describe('invitation', () => {
  it('chiffre le prénom et l’idée, puis mène au lien personnel', async () => {
    const s = creerServeurFactice()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(screen.getByLabelText('Ton prénom'), 'Zoé')
    await user.type(screen.getByLabelText(/Ton idée de cadeau/), 'Des gants')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    expect(s.journal.join()).not.toContain('Zoé')
    expect(s.journal.join()).not.toContain('gants')
    expect(lireLienGroupe(window.location.hash)).toMatchObject({ type: 'perso', groupe: G, kg })
    expect(lireSauvegarde(localStorage)[G]?.moi?.jeton).toBe(s.groupe.participants[0]?.jeton)
  })

  it('explique un groupe complet', async () => {
    const s = creerServeurFactice()
    s.groupe.reglages.maxParticipants = 0
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(screen.getByLabelText('Ton prénom'), 'Zoé')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce groupe est complet.')
  })
})

describe('tableau de bord de l’organisateur', () => {
  it('liste les inscrits déchiffrés, retire quelqu’un, tire, sans jamais montrer de paire', async () => {
    const { s, kgTexte, organisateur } = await preparer(['Alice', 'Bastien', 'Chloé'])
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    expect(await screen.findByRole('heading', { name: 'Inscrits (3 sur 20)' })).toBeInTheDocument()
    for (const nom of ['Alice', 'Bastien', 'Chloé'])
      expect(screen.getByText(nom, { selector: '.prenom' })).toBeInTheDocument()
    expect(screen.getByText(/Chez Maman/)).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`#g\\.${G}\\.${kgTexte}`))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retirer Bastien' }))
    expect(await screen.findByRole('heading', { name: 'Inscrits (2 sur 20)' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Lancer le tirage' }))
    expect(await screen.findByRole('heading', { name: 'Tirage fait' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Retirer/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Lancer le tirage/)).not.toBeInTheDocument()
    expect(screen.getByText(/tu ne vois pas les paires/)).toBeInTheDocument()
  })

  it('ne propose pas de tirer à moins de deux inscrits', async () => {
    const { s, kgTexte, organisateur } = await preparer(['Alice'])
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    await screen.findByRole('heading', { name: 'Inscrits (1 sur 20)' })
    expect(screen.getByRole('button', { name: 'Lancer le tirage' })).toBeDisabled()
  })

  it('inscrit l’organisateur avec son propre lien personnel', async () => {
    const { s, kgTexte, organisateur } = await preparer(['Alice'])
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    const form = await screen.findByRole('form', { name: 'Je participe aussi' })
    await user.type(within(form).getByLabelText('Ton prénom'), 'Olivier')
    await user.click(within(form).getByRole('button', { name: 'Je m’inscris' }))
    expect(await screen.findByText('Tu participes sous le prénom Olivier.')).toBeInTheDocument()
    const lien = screen.getByRole('link', { name: 'Ouvrir ma page' })
    expect(lireLienGroupe(lien.getAttribute('href') ?? '')?.type).toBe('perso')
    expect(s.groupe.participants).toHaveLength(2)
    expect(lireSauvegarde(localStorage)[G]?.organisateur).toBe(organisateur)
  })

  it('explique un tirage impossible', async () => {
    const { s, kgTexte, organisateur } = await preparer(['Alice', 'Bastien'])
    s.client.tirer = () => Promise.reject(new ErreurApi(422, 'tirage-impossible', 'blocage'))
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    await screen.findByRole('heading', { name: 'Inscrits (2 sur 20)' })
    await user.click(screen.getByRole('button', { name: 'Lancer le tirage' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Le tirage est impossible avec ces exclusions',
    )
  })
})

describe('page personnelle', () => {
  const creds = (kgTexte: string, m: { id: string; jeton: string; privee: string }) => ({
    groupe: G,
    kg: kgTexte,
    participant: m.id,
    jeton: m.jeton,
    privee: m.privee,
  })

  it('attend le tirage et laisse modifier son idée, chiffrée', async () => {
    const { s, kgTexte, membres } = await preparer(['Alice', 'Bastien'])
    const alice = membres[0]!
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    expect(await screen.findByText(/Le tirage n’est pas encore fait/)).toBeInTheDocument()
    expect(screen.getByText('2 inscrits pour l’instant')).toBeInTheDocument()
    const champ = screen.getByLabelText(/Ton idée de cadeau/)
    expect(champ).toHaveValue('Idée de Alice')
    await user.clear(champ)
    await user.type(champ, 'Un bonnet')
    await user.click(screen.getByRole('button', { name: 'Enregistrer mon idée' }))
    expect(await screen.findByText('Idée enregistrée')).toBeInTheDocument()
    expect(s.journal.join()).not.toContain('bonnet')
    expect(screen.getByText(new RegExp(`#p\\.${G}\\.${alice.id}`))).toBeInTheDocument()
  })

  it('déplie le papier : la cible, son idée, et rien d’autre', async () => {
    const { s, kgTexte, organisateur, membres } = await preparer(['Alice', 'Bastien', 'Chloé'])
    await s.client.tirer(G, organisateur)
    const alice = membres[0]!
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const bouton = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(bouton).toBeEnabled())
    await user.click(bouton)
    expect(await screen.findByText('Bastien', { selector: '.nom-cible' })).toBeInTheDocument()
    expect(screen.getByText('Idée de Bastien')).toBeInTheDocument()
    expect(screen.queryByText('Chloé')).not.toBeInTheDocument()
  })

  it('échange des messages chiffrés de bout en bout entre le Santa et sa cible', async () => {
    const { s, kgTexte, organisateur, membres } = await preparer(['Alice', 'Bastien', 'Chloé'])
    await s.client.tirer(G, organisateur)
    const [alice, bastien] = [membres[0]!, membres[1]!]
    const user = userEvent.setup()

    // Alice (Santa de Bastien) écrit à sa cible.
    const a = avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const deplier = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(deplier).toBeEnabled())
    await user.click(deplier)
    await user.click(await screen.findByRole('button', { name: /À ma cible/ }))
    await user.type(await screen.findByLabelText('Ton message'), 'Quelle taille de gants ?')
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByText('Quelle taille de gants ?')).toBeInTheDocument()
    expect(s.journal.join()).not.toContain('gants')
    a.unmount()

    // Bastien voit un message non lu, l’ouvre, et répond sans savoir qui écrit.
    avec(s, <PagePerso {...creds(kgTexte, bastien)} />)
    const deplierB = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(deplierB).toBeEnabled())
    await user.click(deplierB)
    const fil = await screen.findByRole('button', { name: /De mon Santa.*1 nouveau message/ })
    await user.click(fil)
    expect(await screen.findByText('Quelle taille de gants ?')).toBeInTheDocument()
    expect(screen.getByText('Ton Santa')).toBeInTheDocument()
    expect(screen.queryByText('Alice', { selector: '.message *' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Ton message')).toBeEnabled())
    await user.type(screen.getByLabelText('Ton message'), 'Du M, merci')
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByText('Du M, merci')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'De mon Santa' })).toBeInTheDocument()
  })

  it('ne laisse pas répondre avant que le Santa ait écrit', async () => {
    const { s, kgTexte, organisateur, membres } = await preparer(['Alice', 'Bastien'])
    await s.client.tirer(G, organisateur)
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, membres[1]!)} />)
    const deplier = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(deplier).toBeEnabled())
    await user.click(deplier)
    await user.click(await screen.findByRole('button', { name: /De mon Santa/ }))
    expect(await screen.findByText(/Ton Santa n’a pas encore écrit/)).toBeInTheDocument()
    expect(screen.getByLabelText('Ton message')).toBeDisabled()
  })
})
