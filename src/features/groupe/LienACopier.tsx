import { useState } from 'react'
import { Bouton } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'

/** Un lien et son bouton « Copier » ; si la copie échoue, le lien est donné à sélectionner. */
export function LienACopier({ lien }: { lien: string }) {
  const t = useTextes().groupe
  const [etat, setEtat] = useState<'rien' | 'copie' | 'echec'>('rien')
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien)
      setEtat('copie')
    } catch {
      setEtat('echec')
    }
  }
  return (
    <>
      <Bouton variante="secondaire" onClick={() => void copier()}>
        {t.copier}
      </Bouton>
      <p className="retour-copie" role="status">
        {etat === 'copie' ? t.copie : ''}
      </p>
      {etat === 'echec' && (
        <label className="retour-copie">
          {t.copieImpossible}
          <input readOnly value={lien} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
