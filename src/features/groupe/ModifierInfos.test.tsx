import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
import { GroupeOrganisateur } from './GroupeOrganisateur'
import { creerServeurFactice } from './serveurFactice'
import { chiffrerEvenement } from './vue'

const G = 'G'.repeat(22)

beforeEach(() => {
  window.location.hash = ''
})

async function preparer(inscrits = 0) {
  const s = creerServeurFactice()
  const kg = await genererCleGroupe()
  const kgTexte = await exporterCleGroupe(kg)
  const cree = await s.client.creer(
    {
      evenement: await chiffrerEvenement(kg, {
        date: '2030-12-24',
        lieu: 'Chez Maman',
        budget: '20 €',
        notes: 'Pas de chocolat',
      }),
      dateEvenement: '2030-12-24',
      reglages: { messagerie: true, maxParticipants: 20 },
    },
    'jeton-de-test',
  )
  for (let i = 0; i < inscrits; i++) {
    const paire = await genererPaireMessagerie()
    await s.client.rejoindre(
      G,
      { prenom: await chiffrerChamp(kg, 'prenom', `Personne${i}`), clePublique: paire.publique },
      'jeton-de-test',
    )
  }
  return { s, kgTexte, organisateur: cree.jetonOrganisateur }
}

const afficher = (s: Awaited<ReturnType<typeof preparer>>['s'], jeton: string, kg: string) =>
  render(
    <ContexteApi.Provider value={s.client}>
      <GroupeOrganisateur groupe={G} jeton={jeton} kg={kg} />
    </ContexteApi.Provider>,
  )

describe('« Modifier les infos » de l’organisateur', () => {
  it('est replié par défaut, et s’ouvre avec les infos actuelles', async () => {
    const { s, kgTexte, organisateur } = await preparer()
    const user = userEvent.setup()
    afficher(s, organisateur, kgTexte)
    const resume = await screen.findByText('Modifier les infos')
    expect(screen.queryByLabelText('Lieu')).not.toBeVisible()
    await user.click(resume)
    const form = screen.getByRole('form', { name: 'Modifier les infos' })
    expect(within(form).getByLabelText('Date')).toHaveValue('2030-12-24')
    expect(within(form).getByLabelText('Lieu')).toHaveValue('Chez Maman')
    expect(within(form).getByLabelText('Budget')).toHaveValue('20 €')
    expect(within(form).getByLabelText(/Notes/)).toHaveValue('Pas de chocolat')
  })

  it('dit que les rappels par mail suivent la nouvelle date', async () => {
    const { s, kgTexte, organisateur } = await preparer()
    const user = userEvent.setup()
    afficher(s, organisateur, kgTexte)
    await user.click(await screen.findByText('Modifier les infos'))
    expect(screen.getByText(/Les rappels par mail suivent la nouvelle date/)).toBeInTheDocument()
  })

  it('enregistre chiffré, la date en clair, puis montre les nouvelles infos', async () => {
    const { s, kgTexte, organisateur } = await preparer()
    const user = userEvent.setup()
    afficher(s, organisateur, kgTexte)
    await user.click(await screen.findByText('Modifier les infos'))
    const form = screen.getByRole('form', { name: 'Modifier les infos' })
    const lieu = within(form).getByLabelText('Lieu')
    await user.clear(lieu)
    await user.type(lieu, 'Au bureau')
    const date = within(form).getByLabelText('Date')
    await user.clear(date)
    await user.type(date, '2030-12-31')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(s.groupe.dateEvenement).toBe('2030-12-31'))
    const envoye = s.journal.filter((l) => l.startsWith('["evenement"')).join()
    expect(envoye).toContain('"dateEvenement":"2030-12-31"')
    expect(envoye).not.toContain('Au bureau')
    expect(await screen.findByText('Au bureau')).toBeInTheDocument()
    expect(within(form).getByRole('status')).toHaveTextContent('Infos enregistrées')
  })

  it('sans date, n’envoie pas de date (plus de rappel possible)', async () => {
    const { s, kgTexte, organisateur } = await preparer()
    const user = userEvent.setup()
    afficher(s, organisateur, kgTexte)
    await user.click(await screen.findByText('Modifier les infos'))
    const form = screen.getByRole('form', { name: 'Modifier les infos' })
    await user.clear(within(form).getByLabelText('Date'))
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(s.groupe.dateEvenement).toBeNull())
    expect(s.journal.filter((l) => l.startsWith('["evenement"')).join()).not.toContain(
      'dateEvenement',
    )
  })

  it('reste disponible après le tirage', async () => {
    const { s, kgTexte, organisateur } = await preparer(3)
    await s.client.tirer(G, organisateur)
    afficher(s, organisateur, kgTexte)
    expect(await screen.findByText('Modifier les infos')).toBeInTheDocument()
  })

  it('dit pourquoi le serveur refuse (événement passé)', async () => {
    const { s, kgTexte, organisateur } = await preparer()
    s.client.modifierEvenement = () => Promise.reject(new ErreurApi(410, 'termine'))
    const user = userEvent.setup()
    afficher(s, organisateur, kgTexte)
    await user.click(await screen.findByText('Modifier les infos'))
    const form = screen.getByRole('form', { name: 'Modifier les infos' })
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('L’événement est passé')
  })

  it('en anglais', async () => {
    const { s, kgTexte, organisateur } = await preparer()
    const user = userEvent.setup()
    render(
      <ContexteTextes.Provider value={en}>
        <ContexteApi.Provider value={s.client}>
          <GroupeOrganisateur groupe={G} jeton={organisateur} kg={kgTexte} />
        </ContexteApi.Provider>
      </ContexteTextes.Provider>,
    )
    await user.click(await screen.findByText('Edit details'))
    expect(screen.getByText(/Email reminders follow the new date/)).toBeInTheDocument()
  })
})
