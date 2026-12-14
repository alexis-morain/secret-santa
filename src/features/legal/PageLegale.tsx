import { useEffect, useRef } from 'react'
import { cheminLangue } from '../../i18n/langue'
import { useTextes } from '../../i18n/contexte'
import { legalEn, legalFr } from '../../i18n/legal'
import type { PageLegale as Page } from '../commun/adresses'
import { AvecLiens } from '../commun/AvecLiens'
import { PiedDePage } from '../commun/PiedDePage'

/** Mentions légales ou confidentialité : un texte à lire, sans décor. */
export function PageLegale({ page }: { page: Page }) {
  const { langue } = useTextes()
  // Les textes légaux ne sont chargés qu'avec cette page, pas avec l'accueil.
  const legal = langue === 'en' ? legalEn : legalFr
  const contenu = page === 'mentions-legales' ? legal.mentions : legal.confidentialite
  const titre = useRef<HTMLHeadingElement>(null)

  // Le texte s'ouvre en haut, et un lecteur d'écran en entend le titre.
  useEffect(() => {
    titre.current?.focus()
    document.title = `${contenu.titre} · Secret Santa`
  }, [page, contenu.titre])

  return (
    <>
      <main className="cadre vue">
        <article className="legal" aria-labelledby="titre-legal">
          <a className="legal-retour" href={cheminLangue(langue)}>
            {legal.retour}
          </a>
          <h1 id="titre-legal" ref={titre} tabIndex={-1}>
            {contenu.titre}
          </h1>
          {contenu.maj && <p className="aide">{contenu.maj}</p>}
          {contenu.sections.map((section) => (
            <section key={section.titre} className="legal-section">
              <h2>{section.titre}</h2>
              {section.blocs.map((bloc, i) =>
                typeof bloc === 'string' ? (
                  <p key={i}>
                    <AvecLiens texte={bloc} />
                  </p>
                ) : (
                  <ul key={i}>
                    {bloc.map((ligne) => (
                      <li key={ligne}>
                        <AvecLiens texte={ligne} />
                      </li>
                    ))}
                  </ul>
                ),
              )}
            </section>
          ))}
        </article>
      </main>
      <PiedDePage />
    </>
  )
}
