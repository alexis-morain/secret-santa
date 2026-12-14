import { useEffect, useState } from 'react'
import { Organisateur } from './features/organisateur/Organisateur'
import { Revelation } from './features/revelation/Revelation'
import { PiedDePage } from './features/commun/PiedDePage'
import { lireLien } from './features/commun/adresses'
import { ContexteTextes } from './i18n/contexte'
import { cheminLangue, choisirLangue, langueDeLUrl, retenirLangue } from './i18n/langue'
import { en, fr } from './i18n/textes'
import './styles.css'

export default function App() {
  const [lien] = useState(() => lireLien(new URL(window.location.href)))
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
      <main className="page">{lien ? <Revelation lien={lien} /> : <Organisateur />}</main>
      <PiedDePage />
    </ContexteTextes.Provider>
  )
}
