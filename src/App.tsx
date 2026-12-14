import { useEffect, useState } from 'react'
import { Organisateur } from './features/organisateur/Organisateur'
import { Revelation } from './features/revelation/Revelation'
import { lireLien } from './features/commun/adresses'
import { Desinscription } from './features/groupe/Desinscription'
import { GroupeOrganisateur } from './features/groupe/GroupeOrganisateur'
import { Invitation } from './features/groupe/Invitation'
import { lireLienGroupe } from './features/groupe/liens'
import { NouveauGroupe } from './features/groupe/NouveauGroupe'
import { PagePerso } from './features/groupe/PagePerso'
import { ContexteTextes } from './i18n/contexte'
import { cheminLangue, choisirLangue, langueDeLUrl, retenirLangue } from './i18n/langue'
import { en, fr } from './i18n/textes'
import './styles.css'

export default function App() {
  // L'adresse décide de l'écran : les liens changent la page sans la recharger.
  const [adresse, setAdresse] = useState(() => new URL(window.location.href))
  useEffect(() => {
    const suivre = () => {
      setAdresse(new URL(window.location.href))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', suivre)
    return () => window.removeEventListener('hashchange', suivre)
  }, [])
  const lien = lireLien(adresse)
  const lienGroupe = lireLienGroupe(adresse.hash)
  const [langue] = useState(() => choisirLangue(window.location.pathname, navigator.languages))
  const textes = langue === 'en' ? en : fr

  // L'adresse dit la langue : /en/ si l'anglais a été choisi ailleurs que par l'adresse.
  useEffect(() => {
    const { pathname, search, hash } = window.location
    if (langueDeLUrl(pathname) !== langue) {
      window.history.replaceState(null, '', `${cheminLangue(langue)}${search}${hash}`)
    }
    document.documentElement.lang = langue
    document.title = textes.titrePage
  }, [langue, textes.titrePage])

  const autre = textes.autreLangue
  const ecran = () => {
    if (lien) return <Revelation lien={lien} />
    // « key » : un autre groupe ou un autre rôle repart d'un écran neuf.
    switch (lienGroupe?.type) {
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
      <main className="page">{ecran()}</main>
    </ContexteTextes.Provider>
  )
}
