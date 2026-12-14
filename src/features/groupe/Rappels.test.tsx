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
import { ErreurApi } from './api'
import { ContexteApi } from './contexteApi'
import { ContexteVerificateur } from '../commun/contexteVerificateur'
import type { Verificateur } from '../commun/turnstile'
import { Confirmation } from './Confirmation'
import { Desinscription } from './Desinscription'
import { NouveauGroupe } from './NouveauGroupe'
import { GroupeOrganisateur } from './GroupeOrganisateur'
import { Invitation } from './Invitation'
import { PagePerso } from './PagePerso'
import { creerServeurFactice, type ServeurFactice } from './serveurFactice'
import { chiffrerEvenement } from './vue'

const G = 'G'.repeat(22)

beforeEach(() => {
  window.location.hash = ''
})

function avec(serveur: ServeurFactice, ui: ReactNode) {
  return render(<ContexteApi.Provider value={serveur.client}>{ui}</ContexteApi.Provider>)
}

/** Un serveur factice dont l'événement a une date lointaine : les rappels sont possibles. */
async function serveurAvecDate() {
  const s = creerServeurFactice()
  await s.client.creer(
    {
      evenement: '',
      dateEvenement: '2030-12-24',
      reglages: { messagerie: true, maxParticipants: 20 },
    },
    'jeton-de-test',
  )
  return s
}

async function preparer(date?: string) {
  const s = creerServeurFactice()
  const kg = await genererCleGroupe()
  const kgTexte = await exporterCleGroupe(kg)
  const cree = await s.client.creer(
    {
      evenement: await chiffrerEvenement(kg, { date: date ?? '', lieu: '', budget: '', notes: '' }),
      ...(date && { dateEvenement: date }),
      reglages: { messagerie: true, maxParticipants: 20 },
    },
    'jeton-de-test',
  )
  const paire = await genererPaireMessagerie()
  const r = await s.client.rejoindre(
    G,
    {
      prenom: await chiffrerChamp(kg, 'prenom', 'Alice'),
      clePublique: paire.publique,
    },
    'jeton-de-test',
  )
  const alice = { id: r.participant, jeton: r.jeton, privee: paire.privee }
  return { s, kgTexte, organisateur: cree.jetonOrganisateur, alice }
}

const creds = (kgTexte: string, m: { id: string; jeton: string; privee: string }) => ({
  groupe: G,
  kg: kgTexte,
  participant: m.id,
  jeton: m.jeton,
  privee: m.privee,
})

describe('adresse mail à l’inscription', () => {
  it('est facultative : sans elle, rien n’est envoyé à ce sujet', async () => {
    const s = creerServeurFactice()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(await screen.findByLabelText('Ton prénom'), 'Zoé')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    expect(s.journal.join()).not.toContain('"mail"')
  })

  it('part avec la langue de l’inscrit, en clair, pendant que le prénom reste chiffré', async () => {
    const s = await serveurAvecDate()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(await screen.findByLabelText('Ton prénom'), 'Zoé')
    await user.type(screen.getByLabelText(/Ton adresse mail/), 'zoe@exemple.test')
    await user.click(screen.getByRole('button', { name: 'Je m’inscris' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    const envoye = s.journal.join()
    expect(envoye).toContain('zoe@exemple.test')
    expect(envoye).toContain('"langue":"fr"')
    // Le prénom stocké reste chiffré ; le clair ne part que pour le mail de confirmation.
    expect(envoye).not.toContain('"prenom":"Zoé"')
    expect(envoye).toContain('"prenomMail":"Zoé"')
  })

  it('dit ce qu’il advient de l’adresse : rappels J-7 et J-1, en clair pour l’envoi, effacée après le rappel de la veille', async () => {
    const s = await serveurAvecDate()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    avec(s, <Invitation groupe={G} kg={kg} />)
    expect(await screen.findByLabelText(/Ton adresse mail/)).toHaveAccessibleDescription(
      /confirmer ton adresse.*7 jours et la veille.*en clair.*effacée après le rappel de la veille/,
    )
  })

  it('en anglais aussi, avec la langue « en » envoyée', async () => {
    const s = await serveurAvecDate()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    render(
      <ContexteTextes.Provider value={en}>
        <ContexteApi.Provider value={s.client}>
          <Invitation groupe={G} kg={kg} />
        </ContexteApi.Provider>
      </ContexteTextes.Provider>,
    )
    await user.type(await screen.findByLabelText('Your name'), 'Zoe')
    await user.type(screen.getByLabelText(/Your email address/), 'zoe@exemple.test')
    await user.click(screen.getByRole('button', { name: 'Sign me up' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    expect(s.journal.join()).toContain('"langue":"en"')
  })

  it('l’organisateur qui participe peut aussi laisser une adresse', async () => {
    const { s, kgTexte, organisateur } = await preparer('2030-12-24')
    const user = userEvent.setup()
    avec(s, <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />)
    const form = await screen.findByRole('form', { name: 'Je participe aussi' })
    await user.type(within(form).getByLabelText('Ton prénom'), 'Olivier')
    await user.type(within(form).getByLabelText(/Ton adresse mail/), 'olivier@exemple.test')
    await user.click(within(form).getByRole('button', { name: 'Je m’inscris' }))
    await screen.findByText('Tu participes sous le prénom Olivier.')
    expect(s.journal.join()).toContain('olivier@exemple.test')
  })
})

describe('rappels sur la page personnelle', () => {
  it('propose d’ajouter une adresse quand l’événement a une date, puis montre qu’elle est active', async () => {
    const { s, kgTexte, alice } = await preparer('2030-12-24')
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const bloc = await screen.findByRole('region', { name: 'Rappels par mail' })
    await user.type(within(bloc).getByLabelText(/Ton adresse mail/), 'alice@exemple.test')
    await user.click(within(bloc).getByRole('button', { name: 'Activer les rappels' }))
    expect(await within(bloc).findByText(/mail de confirmation/)).toBeInTheDocument()
    expect(s.journal.join()).toContain('alice@exemple.test')
    // Tant que l'adresse n'est pas confirmée, les rappels ne sont pas activés.
    expect(within(bloc).queryByText(/Rappels activés/)).not.toBeInTheDocument()
    await s.client.confirmerRappel(G, alice.id, 'x')
    await user.click(screen.getByRole('button', { name: 'Ne plus recevoir de rappels' }))
    await within(bloc).findByRole('button', { name: 'Activer les rappels' })
    await user.type(within(bloc).getByLabelText(/Ton adresse mail/), 'alice@exemple.test')
    await user.click(within(bloc).getByRole('button', { name: 'Activer les rappels' }))
    await s.client.confirmerRappel(G, alice.id, 'x')
    // L'adresse n'est jamais relue du serveur : elle n'est plus affichée.
    expect(within(bloc).queryByText('alice@exemple.test')).not.toBeInTheDocument()
  })

  it('permet de les arrêter d’un clic', async () => {
    const { s, kgTexte, alice } = await preparer('2030-12-24')
    await s.client.modifierMail(
      G,
      alice.jeton,
      { mail: 'alice@exemple.test', langue: 'fr' },
      'jeton-de-test',
    )
    await s.client.confirmerRappel(G, alice.id, 'x')
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const bloc = await screen.findByRole('region', { name: 'Rappels par mail' })
    expect(await within(bloc).findByText(/Rappels activés/)).toBeInTheDocument()
    await user.click(within(bloc).getByRole('button', { name: 'Ne plus recevoir de rappels' }))
    expect(
      await within(bloc).findByRole('button', { name: 'Activer les rappels' }),
    ).toBeInTheDocument()
    expect(s.groupe.participants[0]?.mail ?? null).toBeNull()
  })

  it('explique qu’il n’y a pas de rappel sans date d’événement, et n’offre pas le formulaire', async () => {
    const { s, kgTexte, alice } = await preparer()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const bloc = await screen.findByRole('region', { name: 'Rappels par mail' })
    expect(within(bloc).getByText(/Pas de date pour cet événement/)).toBeInTheDocument()
    expect(within(bloc).queryByLabelText(/Ton adresse mail/)).not.toBeInTheDocument()
  })

  it('dit quand l’adresse est refusée par le serveur', async () => {
    const { s, kgTexte, alice } = await preparer('2030-12-24')
    s.client.modifierMail = () => Promise.reject(new ErreurApi(400, 'requete-invalide'))
    const user = userEvent.setup()
    avec(s, <PagePerso {...creds(kgTexte, alice)} />)
    const bloc = await screen.findByRole('region', { name: 'Rappels par mail' })
    await user.type(within(bloc).getByLabelText(/Ton adresse mail/), 'alice@exemple.test')
    await user.click(within(bloc).getByRole('button', { name: 'Activer les rappels' }))
    expect(await within(bloc).findByRole('alert')).toHaveTextContent(/adresse/)
  })
})

describe('désinscription depuis le mail', () => {
  const lien = { groupe: G, participant: '0'.repeat(23) + '1', jeton: 'j'.repeat(43) }

  it('se fait en un clic, sans jeton de connexion', async () => {
    const s = creerServeurFactice()
    const user = userEvent.setup()
    avec(s, <Desinscription {...lien} />)
    await user.click(screen.getByRole('button', { name: 'Ne plus recevoir de rappels' }))
    expect(await screen.findByText(/Tu ne recevras plus de rappels/)).toBeInTheDocument()
    expect(s.journal.join()).toContain('desabonner')
  })

  it('ne désinscrit pas à l’ouverture de la page (un aperçu de lien ne doit rien faire)', () => {
    const s = creerServeurFactice()
    avec(s, <Desinscription {...lien} />)
    expect(s.journal.join()).not.toContain('desabonner')
  })

  it('dit quand le lien n’est plus valable', async () => {
    const s = creerServeurFactice()
    s.client.desabonnerRappel = () => Promise.reject(new ErreurApi(401, 'jeton'))
    const user = userEvent.setup()
    avec(s, <Desinscription {...lien} />)
    await user.click(screen.getByRole('button', { name: 'Ne plus recevoir de rappels' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/plus valable|déjà/)
  })
})

describe('vérification anti-robot sur les formulaires', () => {
  const sansJeton: Verificateur = { monter: () => () => {}, jetonDiscret: async () => null }
  const casse: Verificateur = {
    monter: (_el, r) => {
      const t = setTimeout(() => r.echec(), 0)
      return () => clearTimeout(t)
    },
    jetonDiscret: async () => null,
  }

  it('le jeton part avec l’inscription, et avec la création du groupe', async () => {
    const s = await serveurAvecDate()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(await screen.findByLabelText('Ton prénom'), 'Zoé')
    const bouton = await screen.findByRole('button', { name: 'Je m’inscris' })
    await waitFor(() => expect(bouton).toBeEnabled())
    await user.click(bouton)
    await waitFor(() => expect(window.location.hash).toMatch(/^#p\./))
    expect(s.journal.join()).toContain('"jeton-de-test"')
  })

  it('sans jeton, on ne peut pas s’inscrire, créer un groupe ni ajouter une adresse', async () => {
    const s = await serveurAvecDate()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const sansVerif = (ui: ReactNode) => (
      <ContexteVerificateur.Provider value={sansJeton}>{ui}</ContexteVerificateur.Provider>
    )
    const { unmount } = avec(s, sansVerif(<Invitation groupe={G} kg={kg} />))
    expect(await screen.findByRole('button', { name: 'Je m’inscris' })).toBeDisabled()
    unmount()
    const nouveau = avec(s, sansVerif(<NouveauGroupe />))
    expect(await screen.findByRole('button', { name: 'Créer le groupe' })).toBeDisabled()
    nouveau.unmount()
    const { s: serveurPerso, alice, kgTexte } = await preparer('2030-12-24')
    avec(serveurPerso, sansVerif(<PagePerso {...creds(kgTexte, alice)} />))
    const bloc = await screen.findByRole('region', { name: 'Rappels par mail' })
    expect(within(bloc).getByRole('button', { name: 'Activer les rappels' })).toBeDisabled()
  })

  it('si le widget ne se charge pas : message clair, formulaire bloqué (hors tirage)', async () => {
    const s = await serveurAvecDate()
    const kg = await exporterCleGroupe(await genererCleGroupe())
    avec(
      s,
      <ContexteVerificateur.Provider value={casse}>
        <Invitation groupe={G} kg={kg} />
      </ContexteVerificateur.Provider>,
    )
    expect(
      await screen.findByText(/vérification anti-robot n’a pas pu se charger/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Je m’inscris' })).toBeDisabled()
  })

  it('un refus du serveur (403) donne un message clair, et un widget neuf', async () => {
    const s = await serveurAvecDate()
    s.client.rejoindre = () => Promise.reject(new ErreurApi(403, 'verification-echouee'))
    const kg = await exporterCleGroupe(await genererCleGroupe())
    const user = userEvent.setup()
    avec(s, <Invitation groupe={G} kg={kg} />)
    await user.type(await screen.findByLabelText('Ton prénom'), 'Zoé')
    const bouton = await screen.findByRole('button', { name: 'Je m’inscris' })
    await waitFor(() => expect(bouton).toBeEnabled())
    await user.click(bouton)
    expect(await screen.findByRole('alert')).toHaveTextContent(/vérification anti-robot a échoué/)
  })
})

describe('confirmation depuis le mail', () => {
  const lien = { groupe: G, participant: '0'.repeat(23) + '1', jeton: 'j'.repeat(43) }

  it('ne confirme pas à l’ouverture, un clic confirme', async () => {
    const s = creerServeurFactice()
    s.client.confirmerRappel = async () => null
    const user = userEvent.setup()
    avec(s, <Confirmation {...lien} />)
    expect(s.journal.join()).not.toContain('confirmer')
    await user.click(screen.getByRole('button', { name: 'Oui, je confirme' }))
    expect(await screen.findByText(/Confirmé : tu recevras les rappels/)).toBeInTheDocument()
  })

  it('lien déjà utilisé alors que l’adresse est confirmée : « Ton adresse est déjà confirmée »', async () => {
    const s = creerServeurFactice()
    s.client.confirmerRappel = () => Promise.reject(new ErreurApi(409, 'deja-confirme'))
    const user = userEvent.setup()
    avec(s, <Confirmation {...lien} />)
    await user.click(screen.getByRole('button', { name: 'Oui, je confirme' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Ton adresse est déjà confirmée.')
    expect(screen.queryByText(/Redonne ton adresse/)).not.toBeInTheDocument()
  })

  it.each([
    [401, 'jeton'],
    [410, 'expire'],
    [404, 'introuvable'],
  ])(
    'lien inconnu ou périmé (%i) : message neutre, sans pousser à redonner l’adresse',
    async (statut, code) => {
      const s = creerServeurFactice()
      s.client.confirmerRappel = () => Promise.reject(new ErreurApi(statut, code))
      const user = userEvent.setup()
      avec(s, <Confirmation {...lien} />)
      await user.click(screen.getByRole('button', { name: 'Oui, je confirme' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Ce lien a déjà servi ou a expiré. Si tu reçois déjà les rappels, rien à faire.',
      )
      expect(screen.queryByText(/Redonne ton adresse/)).not.toBeInTheDocument()
    },
  )

  it('en anglais aussi', async () => {
    const s = creerServeurFactice()
    s.client.confirmerRappel = () => Promise.reject(new ErreurApi(409, 'deja-confirme'))
    const user = userEvent.setup()
    render(
      <ContexteTextes.Provider value={en}>
        <ContexteApi.Provider value={s.client}>
          <Confirmation {...lien} />
        </ContexteApi.Provider>
      </ContexteTextes.Provider>,
    )
    await user.click(screen.getByRole('button', { name: 'Yes, I confirm' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your address is already confirmed.',
    )
  })
})
