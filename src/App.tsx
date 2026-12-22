import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Organisateur } from './features/organisateur/Organisateur'
import { Revelation } from './features/revelation/Revelation'
import { lireLien, lirePageLegale } from './features/commun/adresses'
import { lireLienGroupe } from './features/groupe/liens'
import { ContexteTextes } from './i18n/contexte'
import { cheminLangue, choisirLangue, langueDeLUrl, retenirLangue } from './i18n/langue'
import { en, fr } from './i18n/textes'
import './styles.css'

// Chargés à la demande : l'accueil et la page d'un lien n'emportent ni le mode
// inscription ni les pages légales (performance du premier écran).
const GroupeOrganisateur = lazy(() =>
  import('./features/groupe/GroupeOrganisateur').then((m) => ({ default: m.GroupeOrganisateur })),
)
const Invitation = lazy(() =>
  import('./features/groupe/Invitation').then((m) => ({ default: m.Invitation })),
)
const Confirmation = lazy(() =>
  import('./features/groupe/Confirmation').then((m) => ({ default: m.Confirmation })),
)
const Desinscription = lazy(() =>
  import('./features/groupe/Desinscription').then((m) => ({ default: m.Desinscription })),
)
const Bots = lazy(() => import('./features/bots/Bots').then((m) => ({ default: m.Bots })))
const AssistantIA = lazy(() =>
  import('./features/assistant/AssistantIA').then((m) => ({ default: m.AssistantIA })),
)
const Soutien = lazy(() =>
  import('./features/soutien/Soutien').then((m) => ({ default: m.Soutien })),
)
const NouveauGroupe = lazy(() =>
  import('./features/groupe/NouveauGroupe').then((m) => ({ default: m.NouveauGroupe })),
)
const PagePerso = lazy(() =>
  import('./features/groupe/PagePerso').then((m) => ({ default: m.PagePerso })),
)
const PageLegale = lazy(() =>
  import('./features/legal/PageLegale').then((m) => ({ default: m.PageLegale })),
)

/** L'adresse ouverte, remise à jour quand seul le fragment change (pied de page, retour du navigateur). */
function useAdresse(): URL {
  const [href, setHref] = useState(window.location.href)
  useEffect(() => {
    const suivre = () => setHref(window.location.href)
    window.addEventListener('hashchange', suivre)
    return () => window.removeEventListener('hashchange', suivre)
  }, [])
  return useMemo(() => new URL(href), [href])
}

export default function App() {
  const adresse = useAdresse()
  const lien = lireLien(adresse)
  const lienGroupe = lireLienGroupe(adresse.hash)
  const pageLegale = lirePageLegale(adresse)
  const [langue] = useState(() => choisirLangue(window.location.pathname, navigator.languages))
  const textes = langue === 'en' ? en : fr
  // Une page légale, celle des assistants IA ou celle du soutien pose elle-même son titre (ses textes se chargent avec elle).
  const pageSoutien = adresse.hash === '#soutenir' || adresse.hash === '#support'
  const titrePage =
    pageLegale || adresse.hash === '#assistant-ia' || pageSoutien ? null : textes.titrePage

  // L'adresse dit la langue : /en/ si l'anglais a été choisi ailleurs que par l'adresse.
  useEffect(() => {
    const { pathname, search, hash } = window.location
    if (langueDeLUrl(pathname) !== langue) {
      window.history.replaceState(null, '', `${cheminLangue(langue)}${search}${hash}`)
    }
    document.documentElement.lang = langue
    if (titrePage) document.title = titrePage
  }, [langue, titrePage])

  const autre = textes.autreLangue
  const ecran = () => {
    if (pageLegale) return <PageLegale page={pageLegale} />
    if (lien) return <Revelation lien={lien} />
    // « key » : un autre groupe ou un autre rôle repart d'un écran neuf.
    switch (lienGroupe?.type) {
      case 'confirmation':
        return <Confirmation key={lienGroupe.participant} {...lienGroupe} />
      case 'rappel':
        return <Desinscription key={lienGroupe.participant} {...lienGroupe} />
      case 'invitation':
        return <Invitation key={lienGroupe.groupe} {...lienGroupe} />
      case 'perso':
        return <PagePerso key={lienGroupe.participant} {...lienGroupe} />
      case 'organisateur':
        return <GroupeOrganisateur key={lienGroupe.groupe} {...lienGroupe} />
    }
    if (adresse.hash === '#inscription') return <NouveauGroupe />
    if (adresse.hash === '#bots') return <Bots />
    if (adresse.hash === '#assistant-ia') return <AssistantIA />
    if (pageSoutien) return <Soutien />
    return <Organisateur />
  }
  return (
    <ContexteTextes.Provider value={textes}>
      <header className="entete">
        <a className="marque" href={cheminLangue(langue)}>
          Secret Santa
        </a>
        <span className="marque-sous-titre">{textes.sousTitre}</span>
        <a
          className="autre-langue"
          // Garde le lien ouvert (?data= ou #1.…) : changer de langue ne fait pas perdre son papier.
          href={`${cheminLangue(autre.code)}${window.location.search}${window.location.hash}`}
          hrefLang={autre.code}
          lang={autre.code}
          onClick={() => retenirLangue(autre.code)}
        >
          {autre.nom}
        </a>
      </header>
      <div className="page">
        <Suspense fallback={null}>{ecran()}</Suspense>
      </div>
    </ContexteTextes.Provider>
  )
}
