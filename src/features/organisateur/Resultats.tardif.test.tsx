import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Resultats } from './Resultats'
import type { TirageFait } from './groupe'
import type { ResultatAjout } from './retardataire'

const tirage: TirageFait = {
  paires: [
    { de: 'Alice', pour: 'Bob', lien: 'https://x.fr/secretsanta/#1.aaa.bbb' },
    { de: 'Bob', pour: 'Chloé', lien: 'https://x.fr/secretsanta/#1.ccc.ddd' },
    { de: 'Chloé', pour: 'Alice', lien: 'https://x.fr/secretsanta/#1.eee.fff' },
  ],
  envoyes: [],
  vus: [],
  soiree: false,
}

function monter(
  reponse: ResultatAjout | Promise<ResultatAjout> = { ok: true, groupe: {} as never },
  suite: TirageFait = tirage,
) {
  const onAjouter = vi.fn(() => Promise.resolve(reponse))
  render(
    <Resultats
      tirage={suite}
      onChange={() => {}}
      onRefaire={() => {}}
      onSoiree={() => {}}
      onGarder={() => {}}
      onAjouter={onAjouter}
    />,
  )
  return onAjouter
}

const bloc = () => screen.getByRole('region', { name: /Quelqu’un arrive après le tirage/ })

async function remplir(user: ReturnType<typeof userEvent.setup>, nom: string, cede?: string) {
  await user.type(within(bloc()).getByLabelText('Prénom de la personne qui arrive'), nom)
  if (cede) await user.selectOptions(within(bloc()).getByLabelText(/Qui lui offre/), cede)
}

describe('ajouter quelqu’un après le tirage', () => {
  it('propose chaque donneur, sans montrer aucune cible', () => {
    monter()
    const options = within(within(bloc()).getByLabelText(/Qui lui offre/)).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      'Choisis une personne',
      'Alice',
      'Bob',
      'Chloé',
    ])
  })

  it('envoie le prénom, l’idée et le donneur choisi', async () => {
    const user = userEvent.setup()
    const onAjouter = monter()
    await remplir(user, 'Zoé', 'Bob')
    await user.type(within(bloc()).getByLabelText(/Son idée de cadeau/), 'des gants')
    await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
    expect(onAjouter).toHaveBeenCalledWith({ nom: 'Zoé', idee: 'des gants', cede: 'Bob' })
  })

  it('confirme sans nommer la cible, et vide le formulaire', async () => {
    const user = userEvent.setup()
    monter()
    await remplir(user, 'Zoé', 'Bob')
    await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
    expect(await within(bloc()).findByRole('status')).toHaveTextContent(
      'Zoé est dans le tirage. Envoie-lui son lien ci-dessus, et préviens Bob : sa cible a changé.',
    )
    expect(within(bloc()).getByLabelText('Prénom de la personne qui arrive')).toHaveValue('')
  })

  it('demande le prénom et le donneur avant d’appeler quoi que ce soit', async () => {
    const user = userEvent.setup()
    const onAjouter = monter()
    await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
    expect(await within(bloc()).findByRole('alert')).toHaveTextContent(
      'Écris le prénom de la personne qui arrive.',
    )
    await remplir(user, 'Zoé')
    await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
    expect(await within(bloc()).findByRole('alert')).toHaveTextContent(
      'Choisis la personne qui lui offre.',
    )
    expect(onAjouter).not.toHaveBeenCalled()
  })

  it.each<[ResultatAjout, RegExp]>([
    [{ ok: false, raison: 'doublon', existant: 'Chloé' }, /Chloé est déjà dans le groupe/],
    [{ ok: false, raison: 'injoignable' }, /Le serveur ne répond pas\. Rien n’a changé/],
    [{ ok: false, raison: 'refuse' }, /Le serveur a refusé cet ajout\. Rien n’a changé/],
    [{ ok: false, raison: 'complet' }, /plus de place pour un ajout/],
    [{ ok: false, raison: 'efface' }, /n’est plus sur le serveur/],
    [{ ok: false, raison: 'chiffrement' }, /a échoué dans ce navigateur/],
  ])('affiche l’échec clairement et garde la saisie : %j', async (reponse, message) => {
    const user = userEvent.setup()
    monter(reponse)
    await remplir(user, 'Zoé', 'Alice')
    await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
    const alerte = await within(bloc()).findByRole('alert')
    expect(alerte).toHaveTextContent(message)
    expect(within(bloc()).getByLabelText('Prénom de la personne qui arrive')).toHaveValue('Zoé')
    // Le message ne cite jamais la cible de Alice (Bob).
    expect(alerte).not.toHaveTextContent(/Bob/)
  })

  it('n’écrit la cible de personne dans le bloc, et désactive le bouton pendant l’appel', async () => {
    const user = userEvent.setup()
    let fin: (r: ResultatAjout) => void = () => {}
    monter(new Promise<ResultatAjout>((resolve) => (fin = resolve)))
    await remplir(user, 'Zoé', 'Alice')
    await user.click(within(bloc()).getByRole('button', { name: 'Ajouter au tirage' }))
    expect(within(bloc()).getByRole('button', { name: 'Ajout en cours…' })).toBeDisabled()
    fin({ ok: false, raison: 'refuse' })
    expect(await within(bloc()).findByRole('alert')).toBeInTheDocument()
  })

  it('marque la carte de celui dont la cible a changé, tant que son lien n’est pas reparti', () => {
    monter(undefined, { ...tirage, changes: ['Alice'] })
    const carte = screen.getByRole('group', { name: 'Alice' })
    expect(within(carte).getByText('Cible changée, à prévenir')).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Bob' })).queryByText('Cible changée, à prévenir'),
    ).not.toBeInTheDocument()
  })

  it('n’affiche plus le badge une fois le lien marqué envoyé', () => {
    monter(undefined, { ...tirage, changes: ['Alice'], envoyes: ['Alice'] })
    expect(screen.queryByText('Cible changée, à prévenir')).not.toBeInTheDocument()
  })

  it('adapte le message de partage : « ta cible a changé »', () => {
    monter(undefined, { ...tirage, changes: ['Alice'] })
    const href = within(screen.getByRole('group', { name: 'Alice' }))
      .getByRole('link', { name: /WhatsApp/ })
      .getAttribute('href')
    expect(decodeURIComponent(href ?? '')).toContain('ta cible a changé')
    const bob = within(screen.getByRole('group', { name: 'Bob' }))
      .getByRole('link', { name: /WhatsApp/ })
      .getAttribute('href')
    expect(decodeURIComponent(bob ?? '')).not.toContain('ta cible a changé')
  })
})
