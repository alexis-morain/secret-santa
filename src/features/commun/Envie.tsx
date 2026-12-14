import { adresseSure } from '../../domain/envies'
import { useTextes } from '../../i18n/contexte'

/** L'idée de cadeau pour la cible : un lien cliquable seulement s'il est web (http/https). */
export function Envie({ texte }: { texte: string | undefined }) {
  const { revelation: t } = useTextes()
  if (!texte) return null
  const adresse = adresseSure(texte)
  return (
    <div className="envie">
      <p className="envie-titre">{t.envie}</p>
      {adresse ? (
        <a href={adresse} target="_blank" rel="noopener noreferrer nofollow">
          {t.voirListe}
        </a>
      ) : (
        <p className="envie-texte">{texte}</p>
      )}
    </div>
  )
}
