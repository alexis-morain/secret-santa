import { useState } from 'react'
import type { Exclusion } from '../../domain/tirage'
import { ajouterExclusion, regrouperExclusions, retirerLigne } from '../../domain/exclusions'

interface Props {
  participants: readonly string[]
  exclusions: readonly Exclusion[]
  onChange: (exclusions: Exclusion[]) => void
}

export function Exclusions({ participants, exclusions, onChange }: Props) {
  const [de, setDe] = useState('')
  const [pour, setPour] = useState('')
  const [couple, setCouple] = useState(true)

  if (participants.length < 2) return null

  // Un nom retiré du groupe (ou choisi des deux côtés) ne reste pas sélectionné en douce.
  const deChoisi = participants.includes(de) ? de : ''
  const pourChoisi = participants.includes(pour) && pour !== deChoisi ? pour : ''
  const valide = deChoisi !== '' && pourChoisi !== ''
  const ajouter = () => {
    if (!valide) return
    onChange(ajouterExclusion(exclusions, deChoisi, pourChoisi, couple))
    setDe('')
    setPour('')
  }

  return (
    <div className="section-block exclusions-section">
      <h2>
        <span className="emoji" aria-hidden="true">
          🚫
        </span>{' '}
        Exclusions
      </h2>
      <p className="aide">Pour éviter qu’un couple ou deux colocs se tirent entre eux.</p>

      <div className="exclusion-form">
        <select
          className="input-field"
          aria-label="Qui"
          value={deChoisi}
          onChange={(e) => setDe(e.target.value)}
        >
          <option value="">Qui…</option>
          {participants.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <span className="exclusion-verbe">ne tire pas</span>
        <select
          className="input-field"
          aria-label="Personne à ne pas tirer"
          value={pourChoisi}
          onChange={(e) => setPour(e.target.value)}
        >
          <option value="">Personne…</option>
          {participants
            .filter((p) => p !== deChoisi)
            .map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
        </select>
        <label className="exclusion-couple">
          <input type="checkbox" checked={couple} onChange={(e) => setCouple(e.target.checked)} />
          Dans les deux sens (couple)
        </label>
        <button className="btn-exclure" onClick={ajouter} disabled={!valide}>
          Ajouter l’exclusion
        </button>
      </div>

      {exclusions.length > 0 && (
        <ul className="liste-exclusions">
          {regrouperExclusions(exclusions).map((ligne) => {
            const texte = ligne.couple
              ? `${ligne.de} et ${ligne.pour} ne se tirent pas`
              : `${ligne.de} ne tire pas ${ligne.pour}`
            return (
              <li key={`${ligne.de}\u0000${ligne.pour}`}>
                {texte}
                <button
                  className="btn-remove"
                  aria-label={`Retirer : ${texte}`}
                  onClick={() => onChange(retirerLigne(exclusions, ligne))}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
