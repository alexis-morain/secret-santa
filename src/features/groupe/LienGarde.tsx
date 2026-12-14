import { useState } from 'react'
import { useTextesGroupe } from './textesGroupe'
import { Bouton, Papier } from '../commun/ui'
import { tronquer } from './tronquer'

/**
 * Un lien secret à garder : montré tronqué, copié ou partagé en entier. Si la copie
 * échoue, le lien complet est donné à sélectionner. `message` accompagne le partage.
 */
export function LienGarde({ lien, message }: { lien: string; message: string }) {
  const textes = useTextesGroupe()
  const t = textes.groupe
  const [etat, setEtat] = useState<'rien' | 'copie' | 'echec'>('rien')
  const partageNatif = typeof navigator.share === 'function'

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien)
      setEtat('copie')
    } catch {
      setEtat('echec')
    }
  }
  const partager = async () => {
    try {
      await navigator.share({ title: textes.partage.titre, text: `${message}\n${lien}` })
    } catch {
      // Partage annulé : rien n'est parti.
    }
  }

  return (
    <>
      <Papier className="lien-invitation">
        <code>{tronquer(lien)}</code>
      </Papier>
      <div className="actions-partage">
        {partageNatif && (
          <Bouton variante="secondaire" onClick={() => void partager()}>
            {t.partager}
          </Bouton>
        )}
        <Bouton variante="secondaire" onClick={() => void copier()}>
          {t.copier}
        </Bouton>
      </div>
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
