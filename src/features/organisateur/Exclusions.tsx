import { useState } from 'react'
import type { Exclusion } from '../../domain/tirage'
import { ajouterExclusion, regrouperExclusions, retirerLigne } from '../../domain/exclusions'
import { Bouton } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'

interface Props {
  participants: readonly string[]
  exclusions: readonly Exclusion[]
  onChange: (exclusions: Exclusion[]) => void
}

export function Exclusions({ participants, exclusions, onChange }: Props) {
  const { exclusions: t } = useTextes()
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
    <section className="bloc" aria-labelledby="titre-exclusions">
      <h2 id="titre-exclusions">{t.titre}</h2>
      <p className="aide">{t.aide}</p>

      <div className="exclusion-form">
        <select aria-label={t.qui} value={deChoisi} onChange={(e) => setDe(e.target.value)}>
          <option value="">{t.quiChoix}</option>
          {participants.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <span className="exclusion-verbe">{t.verbe}</span>
        <select aria-label={t.cible} value={pourChoisi} onChange={(e) => setPour(e.target.value)}>
          <option value="">{t.cibleChoix}</option>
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
          {t.couple}
        </label>
        <Bouton variante="secondaire" onClick={ajouter} disabled={!valide}>
          {t.ajouter}
        </Bouton>
      </div>

      {exclusions.length > 0 && (
        <ul className="liste-exclusions">
          {regrouperExclusions(exclusions).map((ligne) => {
            const texte = ligne.couple
              ? t.ligneCouple(ligne.de, ligne.pour)
              : t.ligneSimple(ligne.de, ligne.pour)
            return (
              <li key={`${ligne.de}\u0000${ligne.pour}`}>
                {texte}
                <button
                  className="retirer"
                  aria-label={t.retirer(texte)}
                  onClick={() => onChange(retirerLigne(exclusions, ligne))}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
