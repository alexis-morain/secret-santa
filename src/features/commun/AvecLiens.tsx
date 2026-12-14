import { Fragment } from 'react'

const LIEN = /\[([^\]]+)\]\(([^)\s]+)\)/g

/** Un texte où [mot](adresse) devient un lien : https://… s'ouvre à part, #ancre reste dans l'appli. */
export function AvecLiens({ texte }: { texte: string }) {
  const morceaux: React.ReactNode[] = []
  let fin = 0
  for (const m of texte.matchAll(LIEN)) {
    const [tout, nom = '', adresse = ''] = m
    morceaux.push(texte.slice(fin, m.index))
    morceaux.push(
      adresse.startsWith('#') || adresse.startsWith('mailto:') ? (
        <a key={m.index} href={adresse}>
          {nom}
        </a>
      ) : (
        <a key={m.index} href={adresse} target="_blank" rel="noopener noreferrer">
          {nom}
        </a>
      ),
    )
    fin = (m.index ?? 0) + tout.length
  }
  morceaux.push(texte.slice(fin))
  return (
    <>
      {morceaux.map((m, i) => (
        <Fragment key={i}>{m}</Fragment>
      ))}
    </>
  )
}
