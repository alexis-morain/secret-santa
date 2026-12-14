import { useTextes } from '../../i18n/contexte'
import { credits, images } from './images'
import { Revele } from './ui'

/** Le dos de la carte : une photographie ancienne, le projet, les crédits des images. */
export function PiedDePage({
  photo: avecPhoto = false,
  mode = 'sans-serveur',
}: {
  photo?: boolean
  /** Ce que le serveur garde : rien, des données chiffrées, ou les deux modes présentés (accueil). */
  mode?: 'sans-serveur' | 'inscription' | 'accueil'
}) {
  const { pied } = useTextes()
  const photo = images.pereNoel
  return (
    <footer className={avecPhoto ? 'pied pied-avec-photo' : 'pied'}>
      {avecPhoto && (
        <Revele as="figure" className="pied-photo">
          <img
            src={photo.src}
            width={photo.width}
            height={photo.height}
            alt={pied.imageDe}
            loading="lazy"
            decoding="async"
          />
        </Revele>
      )}
      <Revele className="pied-texte" rang={1}>
        <p className="pied-marque">Secret Santa</p>
        <p>
          {pied.avant}
          <a
            href="https://www.linkedin.com/in/alexis-morain/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Alexis Morain
          </a>
          {mode === 'inscription'
            ? pied.apresInscription
            : mode === 'accueil'
              ? pied.apresAccueil
              : pied.apres}
          <a
            href="https://github.com/alexis-morain/secret-santa"
            target="_blank"
            rel="noopener noreferrer"
          >
            {pied.code}
          </a>
          {pied.fin}
        </p>
        <div>
          <h2 className="credits-titre">{pied.images}</h2>
          <p className="aide">{pied.imagesAide}</p>
          <ul className="credits">
            {credits.map((c) => (
              <li key={c.page}>
                <a href={c.page} target="_blank" rel="noopener noreferrer">
                  {c.titre}
                </a>
                {`, ${c.auteur === 'anonyme' ? pied.anonyme : c.auteur}, ${c.circa ? pied.vers : ''}${c.annee}, ${c.licence === 'CC0' ? 'CC0' : pied.domainePublic}, ${c.collection}.`}
              </li>
            ))}
          </ul>
        </div>
      </Revele>
    </footer>
  )
}
