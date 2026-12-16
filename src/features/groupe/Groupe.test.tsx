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
import App from '../../App'
import { Organisateur } from '../organisateur/Organisateur'
import { ErreurApi } from './api'
import { ContexteApi } from './contexteApi'
import { GroupeOrganisateur } from './GroupeOrganisateur'
import { Invitation } from './Invitation'
import { lireLienGroupe } from './liens'
import { NouveauGroupe } from './NouveauGroupe'
import { PagePerso } from './PagePerso'
import { creerServeurFactice, type ServeurFactice } from './serveurFactice'
import { lireSauvegarde, memoriser } from './stockage'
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
  const cree = await s.client.creer(
    {
      evenement: await chiffrerEvenement(kg, {
        date: '2026-12-24',
        lieu: 'Chez Maman',
        budget: '20 €',
        notes: '',
      }),
      reglages: { messagerie: true, maxParticipants: 20 },
    },
    'jeton-de-test',
  )
  const membres = []
  for (const prenom of prenoms) {
    const paire = await genererPaireMessagerie()
    const r = await s.client.rejoindre(
      G,
      {
        prenom: await chiffrerChamp(kg, 'prenom', prenom),
        idee: await chiffrerChamp(kg, 'idee', `Idée de ${prenom}`),
        clePublique: paire.publique,
      },
      'jeton-de-test',
    )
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
    await user.type(await screen.findByLabelText('Ton prénom'), 'Zoé')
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
    s.client.ouverture = async () => ({
      tire: false,
      complet: false,
      dateEvenement: null,
      placeTardive: false,
    })
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(await screen.findByLabelText('Ton prénom'), 'Zoé')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    expect(await screen.findByText(/Ce groupe est complet/)).toBeInTheDocument()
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
    // Le lien d'invitation est montré tronqué ; « Copier » donne le lien entier.
    const invitation = screen.getByRole('region', { name: 'Lien d’invitation' })
    await user.click(within(invitation).getByRole('button', { name: 'Copier le lien' }))
    expect(await navigator.clipboard.readText()).toMatch(new RegExp(`#g\\.${G}\\.${kgTexte}$`))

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
    // Le lien personnel est tronqué à l'écran, copié en entier.
    const lienPerso = screen.getByRole('region', { name: 'Ton lien personnel' })
    expect(within(lienPerso).getByText(/#p\.G+/)).toBeInTheDocument()
    await user.click(within(lienPerso).getByRole('button', { name: 'Copier le lien' }))
    expect(await navigator.clipboard.readText()).toContain(`#p.${G}.${alice.id}.`)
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
    expect(
      await screen.findByText('Quelle taille de gants ?', { selector: '.message-texte' }),
    ).toBeInTheDocument()
    expect(s.journal.join()).not.toContain('gants')
    // Le message est dans la liste (pas seulement dans le champ de saisie) : l'envoi est terminé.
    a.unmount()

    // Autre navigateur : Bastien voit le message non lu, ouvert d'office, et répond sans savoir qui écrit.
    localStorage.clear()
    avec(s, <PagePerso {...creds(kgTexte, bastien)} />)
    const deplierB = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(deplierB).toBeEnabled())
    await user.click(deplierB)
    expect(
      await screen.findByText('Quelle taille de gants ?', { selector: '.message-texte' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 nouveau message')).toBeInTheDocument()
    expect(screen.getByText('Ton Santa')).toBeInTheDocument()
    expect(screen.queryByText('Alice', { selector: '.message *' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Ton message')).toBeEnabled())
    await user.type(screen.getByLabelText('Ton message'), 'Du M, merci')
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(
      await screen.findByText('Du M, merci', { selector: '.message-texte' }),
    ).toBeInTheDocument()
    // Ses propres messages ne comptent pas comme nouveaux.
    expect(screen.getByRole('button', { name: 'De mon Santa' })).toBeInTheDocument()
  }, 20_000)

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
    // Rien à répondre : ni champ ni bouton, juste la raison.
    expect(screen.queryByLabelText('Ton message')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Envoyer' })).not.toBeInTheDocument()
  })
})

describe('corrections de relecture', () => {
  const creds = (kgTexte: string, m: { id: string; jeton: string; privee: string }) => ({
    groupe: G,
    kg: kgTexte,
    participant: m.id,
    jeton: m.jeton,
    privee: m.privee,
  })

  it('un inscrit retiré rouvre l’invitation : le navigateur oublie et il peut se réinscrire', async () => {
    const { s, kgTexte, organisateur, membres } = await preparer(['Alice', 'Bastien'])
    const alice = membres[0]!
    memoriser(localStorage, G, {
      kg: kgTexte,
      moi: { id: alice.id, jeton: alice.jeton, privee: alice.privee },
    })
    await s.client.retirer(G, organisateur, alice.id)
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kgTexte} />)
    const champ = await screen.findByLabelText('Ton prénom')
    expect(window.location.hash).not.toMatch(/^#p\./)
    expect(lireSauvegarde(localStorage)[G]).toBeUndefined()
    const avant = window.history.length
    await user.type(champ, 'Alice')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    // Remplacement d'entrée : « retour » ne ramène pas sur le formulaire.
    expect(window.history.length).toBe(avant)
  })

  it('un inscrit que le serveur reconnaît va directement sur sa page', async () => {
    const { s, kgTexte, membres } = await preparer(['Alice', 'Bastien'])
    const alice = membres[0]!
    memoriser(localStorage, G, {
      kg: kgTexte,
      moi: { id: alice.id, jeton: alice.jeton, privee: alice.privee },
    })
    avec(s, <Invitation groupe={G} kg={kgTexte} />)
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    expect(screen.queryByLabelText('Ton prénom')).not.toBeInTheDocument()
  })

  it('un retardataire apprend que le tirage est fait, sans formulaire', async () => {
    const { s, kgTexte, organisateur } = await preparer(['Alice', 'Bastien'])
    await s.client.tirer(G, organisateur)
    avec(s, <Invitation groupe={G} kg={kgTexte} />)
    expect(
      await screen.findByText(/Le tirage est déjà fait, on ne peut plus s’inscrire/),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Ton prénom')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'On t’invite à un Secret Santa' }),
    ).toBeInTheDocument()
  })

  it('une invitation pour un groupe effacé est expliquée', async () => {
    const s = creerServeurFactice()
    s.client.ouverture = () => Promise.reject(new ErreurApi(404, 'introuvable'))
    const kg = await exporterCleGroupe(await genererCleGroupe())
    avec(s, <Invitation groupe={G} kg={kg} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/n’existe plus/)
  })

  it('une page personnelle dont le serveur ne reconnaît plus le jeton est purgée du navigateur', async () => {
    const { s, kgTexte, organisateur, membres } = await preparer(['Alice', 'Bastien'])
    const alice = membres[0]!
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    await screen.findByText(/Le tirage n’est pas encore fait/)
    expect(lireSauvegarde(localStorage)[G]?.moi?.jeton).toBe(alice.jeton)
    await s.client.retirer(G, organisateur, alice.id)
    // L'état est relu au retour sur l'onglet.
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(lireSauvegarde(localStorage)[G]).toBeUndefined())
  })

  it('met en garde l’organisateur sur son lien, à la création et sur le tableau de bord', async () => {
    avec(creerServeurFactice(), <NouveauGroupe />)
    expect(
      screen.getByText(/sans lui, personne ne peut lancer le tirage ni gérer le groupe/),
    ).toBeInTheDocument()
  })

  it('montre le lien d’organisateur tronqué, avec la mise en garde, et distingue le lien personnel', async () => {
    const { s, kgTexte, organisateur } = await preparer(['Alice'])
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    const bloc = await screen.findByRole('region', { name: 'Ton lien d’organisateur' })
    expect(
      within(bloc).getByText(/sans lui, personne ne peut lancer le tirage ni gérer le groupe/),
    ).toBeInTheDocument()
    expect(within(bloc).getByText(/#o\.G+/)).toBeInTheDocument()
    await user.click(within(bloc).getByRole('button', { name: 'Copier le lien' }))
    expect(await navigator.clipboard.readText()).toContain(`#o.${G}.${organisateur}.${kgTexte}`)

    const form = screen.getByRole('form', { name: 'Je participe aussi' })
    await user.type(within(form).getByLabelText('Ton prénom'), 'Olivier')
    await user.click(within(form).getByRole('button', { name: 'Je m’inscris' }))
    expect(
      await screen.findByText(/celui qui te montrera ta cible, n’est pas ton lien d’organisateur/),
    ).toBeInTheDocument()
  })

  it('dit à celui qui écrit depuis un autre navigateur que le fil ne peut pas s’afficher ici', async () => {
    const { s, kgTexte, organisateur, membres } = await preparer(['Alice', 'Bastien'])
    await s.client.tirer(G, organisateur)
    const alice = membres[0]!
    // Alice a écrit depuis un autre téléphone : sa clé éphémère n'est pas dans ce navigateur.
    const autre = await genererPaireMessagerie()
    await s.client.ecrire(G, alice.jeton, {
      fil: 'donne',
      cleSanta: autre.publique,
      contenu: 'x'.repeat(60),
    })
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const deplier = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(deplier).toBeEnabled())
    await user.click(deplier)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Tu as écrit à ta cible depuis un autre navigateur/,
    )
    expect(screen.queryByLabelText('Ton message')).not.toBeInTheDocument()
  })

  it('présente les deux modes sur l’accueil, avec ce que le serveur voit', () => {
    render(<Organisateur />)
    expect(screen.getByText(/Deux façons de faire/)).toBeInTheDocument()
    expect(
      screen.getByText(/Dans les deux cas, le serveur voit la date de l’événement/),
    ).toBeInTheDocument()
    expect(document.querySelector('footer .pied-texte p:nth-of-type(2)')?.textContent).toMatch(
      /Si chacun s’inscrit, il garde des données chiffrées/,
    )
  })

  it('annonce « sans compte » dans l’en-tête', () => {
    render(<App />)
    expect(screen.getByText('Tirage au sort entre amis, sans compte')).toBeInTheDocument()
    expect(screen.queryByText(/sans inscription/)).not.toBeInTheDocument()
  })
})
