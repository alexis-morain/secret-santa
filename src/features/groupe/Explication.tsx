import { useTextesGroupe } from './textesGroupe'
import { Revele } from '../commun/ui'

/** « Comment ça marche » du mode inscription, avec ce que le serveur garde, dit sans détour. */
export function Explication() {
  const t = useTextesGroupe().groupe
  return (
    <section className="bloc explication" aria-labelledby="titre-explication">
      <h2 id="titre-explication">{t.commentTitre}</h2>
      <Revele as="ol" className="explication-liste">
        {t.commentLignes.map((ligne) => (
          <li key={ligne}>{ligne}</li>
        ))}
      </Revele>
      <p className="aide">{t.confidentialite}</p>
    </section>
  )
}
