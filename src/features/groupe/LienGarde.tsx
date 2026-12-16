import { useTextes } from '../../i18n/contexte'
import { RetourCopie } from '../commun/RetourCopie'
import { useCopie } from '../commun/useCopie'
import { Bouton, Papier } from '../commun/ui'
import { tronquer } from './tronquer'

/**
 * Un lien secret à garder : montré tronqué, copié ou partagé en entier. Si la copie
 * échoue, le lien complet est donné à sélectionner. `message` accompagne le partage.
 */
export function LienGarde({ lien, message }: { lien: string; message: string }) {
  const textes = useTextes()
  const t = textes.groupe
  const { etat, copier } = useCopie(lien)
  const partageNatif = typeof navigator.share === 'function'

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
      <RetourCopie
        etat={etat}
        valeur={lien}
        textes={{ copie: t.copie, impossible: t.copieImpossible }}
      />
    </>
  )
}
