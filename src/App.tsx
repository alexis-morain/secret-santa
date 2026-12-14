import { useState } from 'react'
import { Organisateur } from './features/organisateur/Organisateur'
import { Revelation } from './features/revelation/Revelation'
import { PiedDePage } from './features/commun/PiedDePage'
import { adresseAccueil, lireLien } from './features/commun/adresses'
import './styles.css'

export default function App() {
  const [lien] = useState(() => lireLien(new URL(window.location.href)))
  return (
    <>
      <header className="entete">
        <a className="marque" href={adresseAccueil()}>
          Secret Santa
        </a>
        <span className="marque-sous-titre">Tirage au sort entre amis, sans inscription</span>
      </header>
      <main className="page">{lien ? <Revelation lien={lien} /> : <Organisateur />}</main>
      <PiedDePage />
    </>
  )
}
