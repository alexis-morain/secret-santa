import { useTextes } from '../../i18n/contexte'
import { credits, images } from './images'
import { Revele } from './ui'

/** Le dos de la carte : une photographie ancienne, le projet, les crédits des images. */
export function PiedDePage({
  photo: avecPhoto = false,
  mode = 'liens',
}: {
  photo?: boolean
  /**
   * Ce que le serveur garde : textes chiffrés des liens courts (`liens`), rien de plus (`soiree`),
   * données chiffrées des groupes (`inscription`), ou tous les cas présentés (`accueil`).
   */
  mode?: 'liens' | 'soiree' | 'inscription' | 'accueil'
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
          <a href={pied.siteAuteur} target="_blank" rel="noopener noreferrer">
            Alexis Morain
          </a>
          {
            {
              liens: pied.apres,
              soiree: pied.apresSoiree,
              inscription: pied.apresInscription,
              accueil: pied.apresAccueil,
            }[mode]
          }
          <a
            href="https://github.com/alexis-morain/secret-santa"
            target="_blank"
            rel="noopener noreferrer"
          >
            {pied.code}
          </a>
          {pied.fin}
        </p>
        <p id="titre-pied-projets" className="pied-projets-titre">
          {pied.menuProjets}
        </p>
        <nav className="pied-legal pied-projets" aria-labelledby="titre-pied-projets">
          {pied.projets.map((p) => (
            <a key={p.adresse + p.nom} href={p.adresse} target="_blank" rel="noopener noreferrer">
              {p.nom}
            </a>
          ))}
        </nav>
        <nav className="pied-legal" aria-label={pied.menuAutres}>
          <a href="#assistant-ia">{pied.assistant}</a>
          <a href="#bots">{pied.bots}</a>
        </nav>
        <nav className="pied-legal" aria-label={pied.menuSoutien}>
          <a href={pied.soutienAdresse}>{pied.soutien}</a>
        </nav>
        <nav className="pied-legal" aria-label={pied.menuLegal}>
          <a href="#mentions-legales">{pied.mentions}</a>
          <a href="#confidentialite">{pied.confidentialite}</a>
        </nav>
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
