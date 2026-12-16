import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import {
  chiffrerChamp,
  exporterCleGroupe,
  importerCleGroupe,
  genererCleGroupe,
  genererPaireMessagerie,
} from '../../crypto/groupe'
import { ContexteTextes } from '../../i18n/contexte'
import { en } from '../../i18n/textes'
import { ErreurApi } from './api'
import { ContexteApi } from './contexteApi'
import { GroupeOrganisateur } from './GroupeOrganisateur'
import { Invitation } from './Invitation'
import { lireLienGroupe } from './liens'
import { lireSauvegarde, memoriser } from './stockage'
import { PagePerso } from './PagePerso'
import { creerServeurFactice, type ServeurFactice } from './serveurFactice'
import { chiffrerEvenement } from './vue'

const G = 'G'.repeat(22)

beforeEach(() => {
  window.location.hash = ''
})

function avec(serveur: ServeurFactice, ui: ReactNode, textes = null as typeof en | null) {
  const arbre = <ContexteApi.Provider value={serveur.client}>{ui}</ContexteApi.Provider>
  return render(
    textes ? <ContexteTextes.Provider value={textes}>{arbre}</ContexteTextes.Provider> : arbre,
  )
}

/** Un groupe tiré, avec ses inscrits, comme le serveur le garderait. */
async function groupeTire(prenoms = ['Alice', 'Bastien', 'Chloé']) {
  const s = creerServeurFactice()
  const kg = await genererCleGroupe()
  const kgTexte = await exporterCleGroupe(kg)
  const cree = await s.client.creer(
    {
      evenement: await chiffrerEvenement(kg, {
        date: '2026-12-24',
        lieu: 'Chez Maman',
        budget: '',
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
        clePublique: paire.publique,
      },
      'jeton-de-test',
    )
    membres.push({ prenom, id: r.participant, jeton: r.jeton, privee: paire.privee })
  }
  await s.client.tirer(G, cree.jetonOrganisateur)
  return { s, kg, kgTexte, organisateur: cree.jetonOrganisateur, membres }
}

describe('organisateur : ajouter une personne en retard', () => {
  it('propose « Au hasard » sans jamais lister les inscrits, et donne le lien d’invitation', async () => {
    const { s, kgTexte, organisateur } = await groupeTire()
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    const bloc = await screen.findByRole('region', { name: /Quelqu’un arrive après le tirage/ })
    const bouton = within(bloc).getByRole('button', { name: 'Ouvrir une place' })
    expect(bouton).toBeDisabled()
    // Aucun prénom, et pas « Moi » : l'organisateur n'est pas inscrit.
    const choix = within(bloc).getByRole('combobox', { name: /Qui lui cède sa cible/ })
    expect(
      within(choix)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choisis', 'Au hasard (personne ne saura qui)'])
    await user.selectOptions(choix, 'Au hasard (personne ne saura qui)')
    await user.click(bouton)
    expect(await within(bloc).findByText(/Une place est ouverte/)).toBeInTheDocument()
    expect(s.groupe.placeTardive).toBe('hasard')
    await user.click(within(bloc).getByRole('button', { name: 'Copier le lien' }))
    expect(await navigator.clipboard.readText()).toMatch(new RegExp(`#g\\.${G}\\.${kgTexte}$`))
  })

  it('propose « Moi » seulement à l’organisateur inscrit, avec le jeton de son participant', async () => {
    const { s, kgTexte, organisateur, membres } = await groupeTire()
    const olivier = membres[0]!
    memoriser(localStorage, G, {
      kg: kgTexte,
      organisateur,
      moi: { id: olivier.id, jeton: olivier.jeton, privee: olivier.privee },
    })
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    const bloc = await screen.findByRole('region', { name: /Quelqu’un arrive après le tirage/ })
    const choix = within(bloc).getByRole('combobox', { name: /Qui lui cède sa cible/ })
    expect(
      within(choix)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choisis', 'Moi (je lui cède ma cible)', 'Au hasard (personne ne saura qui)'])
    await user.selectOptions(choix, 'Moi (je lui cède ma cible)')
    await user.click(within(bloc).getByRole('button', { name: 'Ouvrir une place' }))
    expect(await within(bloc).findByText(/Une place est ouverte/)).toBeInTheDocument()
    expect(s.groupe.placeTardive).toBe(olivier.id)
  })

  it('annule la place tant que personne ne l’a prise', async () => {
    const { s, kgTexte, organisateur } = await groupeTire()
    s.groupe.placeTardive = 'hasard'
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    await user.click(await screen.findByRole('button', { name: 'Annuler la place' }))
    await waitFor(() => expect(s.groupe.placeTardive).toBeNull())
    expect(await screen.findByRole('button', { name: 'Ouvrir une place' })).toBeInTheDocument()
  })

  it('n’apparaît pas avant le tirage ni dans un groupe complet', async () => {
    const avant = creerServeurFactice()
    avant.groupe.tire = false
    const kgTexte = await exporterCleGroupe(await genererCleGroupe())
    avec(avant, <GroupeOrganisateur groupe={G} jeton={avant.groupe.organisateur} kg={kgTexte} />)
    await screen.findByRole('heading', { name: /Inscrits/ })
    expect(screen.queryByText(/Quelqu’un arrive après le tirage/)).not.toBeInTheDocument()
  })

  it('n’apparaît pas quand le groupe est complet', async () => {
    const { s, kgTexte, organisateur } = await groupeTire()
    s.groupe.reglages.maxParticipants = 3
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    await screen.findByRole('heading', { name: 'Tirage fait' })
    expect(screen.queryByText(/Quelqu’un arrive après le tirage/)).not.toBeInTheDocument()
  })

  it('explique un refus du serveur', async () => {
    const { s, kgTexte, organisateur } = await groupeTire()
    s.client.placeTardive = () => Promise.reject(new ErreurApi(410, 'termine'))
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Qui lui cède sa cible/ }),
      'Au hasard (personne ne saura qui)',
    )
    await user.click(screen.getByRole('button', { name: 'Ouvrir une place' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('L’événement est passé')
  })

  it('est traduit en anglais', async () => {
    const { s, kgTexte, organisateur } = await groupeTire()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />, en)
    expect(
      await screen.findByRole('heading', { name: 'Someone joins after the draw?' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open a spot' })).toBeInTheDocument()
  })
})

describe('invitation sur une place ouverte', () => {
  it('ouvre le formulaire après le tirage, et mène au lien personnel', async () => {
    const { s, kgTexte, membres } = await groupeTire()
    s.groupe.placeTardive = membres[0]!.id
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kgTexte} />)
    expect(await screen.findByText(/l’organisateur t’a gardé une place/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Ton prénom'), 'Eva')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    expect(lireLienGroupe(window.location.hash)).toMatchObject({ type: 'perso', groupe: G })
    expect(s.groupe.placeTardive).toBeNull()
  })

  it('la place déjà prise ferme le formulaire comme avant', async () => {
    const { s, kgTexte, membres } = await groupeTire()
    s.groupe.placeTardive = membres[0]!.id
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kgTexte} />)
    await user.type(await screen.findByLabelText('Ton prénom'), 'Eva')
    s.groupe.placeTardive = null
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    expect(
      await screen.findByText(/Le tirage est déjà fait, on ne peut plus s’inscrire/),
    ).toBeInTheDocument()
  })
})

describe('page de celui dont la cible a changé', () => {
  it('prévient par un bandeau, et la nouvelle cible s’affiche', async () => {
    const { s, kgTexte, membres } = await groupeTire()
    const [alice] = membres as [(typeof membres)[number]]
    s.groupe.placeTardive = alice.id
    const paire = await genererPaireMessagerie()
    // Le même parcours que le vrai serveur : une inscrite, qui prend la place.
    const r = await s.client.rejoindre(
      G,
      { prenom: 'chiffré', clePublique: paire.publique },
      'jeton-de-test',
    )
    expect(r.participant).toBeTruthy()
    avec(
      s,
      <PagePerso
        groupe={G}
        kg={kgTexte}
        participant={alice.id}
        jeton={alice.jeton}
        privee={alice.privee}
      />,
    )
    expect(await screen.findByText(/Ta cible a changé/)).toBeInTheDocument()
  })

  it('pas de bandeau pour les autres', async () => {
    const { s, kgTexte, membres } = await groupeTire()
    s.groupe.placeTardive = membres[0]!.id
    await s.client.rejoindre(G, { prenom: 'x', clePublique: 'y' }, 'jeton-de-test')
    const bastien = membres[1]!
    avec(
      s,
      <PagePerso
        groupe={G}
        kg={kgTexte}
        participant={bastien.id}
        jeton={bastien.jeton}
        privee={bastien.privee}
      />,
    )
    await screen.findByRole('button', { name: 'Déplier le papier' })
    expect(screen.queryByText(/Ta cible a changé/)).not.toBeInTheDocument()
  })
})

describe('messagerie de celui dont la cible a changé', () => {
  it('repart de zéro et d’une paire neuve, et peut écrire au nouveau', async () => {
    const { s, kgTexte, membres } = await groupeTire()
    const alice = membres[0]!
    const ancienne = await s.client.maCible(G, alice.jeton)
    // Ce navigateur avait lu 5 messages et gardait la paire du fil vers l'ancienne cible.
    const vieille = await genererPaireMessagerie()
    memoriser(localStorage, G, {
      kg: kgTexte,
      moi: { id: alice.id, jeton: alice.jeton, privee: alice.privee },
      fil: { privee: vieille.privee, publique: vieille.publique },
      lus: { donne: 5, recu: 0 },
      cibleLue: ancienne.cible,
    })
    // Quelqu'un prend la place d'Alice : sa cible devient le nouveau.
    s.groupe.placeTardive = alice.id
    const eva = await s.client.rejoindre(G, { prenom: 'Eva', clePublique: 'y' }, 'jeton-de-test')
    expect((await s.client.maCible(G, alice.jeton)).cible).toBe(eva.participant)
    const evaPaire = await genererPaireMessagerie()
    s.groupe.participants.find((p) => p.id === eva.participant)!.clePublique = evaPaire.publique
    s.groupe.participants.find((p) => p.id === eva.participant)!.prenom = await chiffrerChamp(
      await importerCleGroupe(kgTexte).then((k) => k!),
      'prenom',
      'Eva',
    )

    const user = userEvent.setup()
    avec(
      s,
      <PagePerso
        groupe={G}
        kg={kgTexte}
        participant={alice.id}
        jeton={alice.jeton}
        privee={alice.privee}
      />,
    )
    const deplier = await screen.findByRole('button', { name: 'Déplier le papier' })
    await waitFor(() => expect(deplier).toBeEnabled())
    await user.click(deplier)
    await user.click(await screen.findByRole('button', { name: /À ma cible/ }))
    await user.type(await screen.findByLabelText('Ton message'), 'Bienvenue')
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByText('Bienvenue', { selector: '.message-texte' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const e = lireSauvegarde(localStorage)[G]
    expect(e?.cibleLue).toBe(eva.participant)
    expect(e?.fil?.publique).not.toBe(vieille.publique)
    expect(e?.lus?.donne).toBe(1)
  }, 20_000)
})
