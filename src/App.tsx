import { useState } from 'react'
import { Organisateur } from './features/organisateur/Organisateur'
import { Revelation } from './features/revelation/Revelation'
import './App.css'

export default function App() {
  const [modeRevelation] = useState(() =>
    Boolean(new URLSearchParams(window.location.search).get('data')),
  )
  return modeRevelation ? <Revelation /> : <Organisateur />
}
