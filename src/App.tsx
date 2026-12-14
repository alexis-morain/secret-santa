import { useState } from 'react'
import { Organisateur } from './features/organisateur/Organisateur'
import { Revelation } from './features/revelation/Revelation'
import { lireLien } from './features/commun/adresses'
import './App.css'

export default function App() {
  const [lien] = useState(() => lireLien(new URL(window.location.href)))
  return <main>{lien ? <Revelation lien={lien} /> : <Organisateur />}</main>
}
