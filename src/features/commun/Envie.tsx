import { adresseSure, nettoyerEnvie } from '../../domain/envies'
import { useTextes } from '../../i18n/contexte'

/**
 * L'idée de cadeau pour la cible. Un lien n'est cliquable que s'il est web
 * (http/https), et son domaine est affiché : on sait où l'on va.
 */
export function Envie({ texte }: { texte: string | undefined }) {
  const { revelation: t } = useTextes()
  const propre = nettoyerEnvie(texte ?? '')
  if (!propre) return null
  const adresse = adresseSure(propre)
  return (
    <div className="envie">
      <p className="envie-titre">{t.envie}</p>
      {adresse ? (
        <p>
          <a href={adresse} target="_blank" rel="noopener noreferrer nofollow">
            {t.voirListe}
          </a>{' '}
          <span className="envie-domaine">({new URL(adresse).hostname})</span>
        </p>
      ) : (
        <p className="envie-texte">{propre}</p>
      )}
    </div>
  )
}
