import { useEffect, useRef } from 'react'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { PiedDePage } from '../commun/PiedDePage'
import { Bouton } from '../commun/ui'
import { DEPOT, LIENS_SOUTIEN, soutienDe } from './textesSoutien'

const EXTERNE = { target: '_blank', rel: 'noopener noreferrer' } as const

/** La page de soutien : quatre liens simples, où va l'argent, comment aider sans payer. */
export function Soutien() {
  const textes = useTextes()
  const t = soutienDe(textes.langue)
  const titre = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titre.current?.focus()
    document.title = `${t.titre} · Secret Santa`
  }, [t.titre])

  return (
    <>
      <main className="cadre vue">
        <div className="bots soutien">
          <h1 ref={titre} tabIndex={-1}>
            {t.titre}
          </h1>
          <p className="chapo">{t.chapo}</p>

          <section className="bloc" aria-labelledby="titre-soutien-liens">
            <h2 id="titre-soutien-liens">{t.liensTitre}</h2>
            <div className="actions-partage">
              <Bouton variante="principal" href={LIENS_SOUTIEN.sponsors} {...EXTERNE}>
                {t.sponsors}
              </Bouton>
              <Bouton variante="secondaire" href={LIENS_SOUTIEN.kofi} {...EXTERNE}>
                {t.kofi}
              </Bouton>
              <Bouton variante="secondaire" href={LIENS_SOUTIEN.bmc} {...EXTERNE}>
                {t.bmc}
              </Bouton>
              <Bouton variante="secondaire" href={LIENS_SOUTIEN.paypal} {...EXTERNE}>
                {t.paypal}
              </Bouton>
            </div>
            <p className="aide">{t.sponsorsAide}</p>
          </section>

          <section className="bloc" aria-labelledby="titre-soutien-argent">
            <h2 id="titre-soutien-argent">{t.argentTitre}</h2>
            <p>{t.argent}</p>
          </section>

          <section className="bloc" aria-labelledby="titre-soutien-aider">
            <h2 id="titre-soutien-aider">{t.aiderTitre}</h2>
            <ul>
              <li>
                <a href={DEPOT} {...EXTERNE}>
                  {t.etoile}
                </a>
              </li>
              <li>
                <a href={`${DEPOT}/issues`} {...EXTERNE}>
                  {t.bug}
                </a>
              </li>
              <li>{t.autour}</li>
              <li>
                <a href={DEPOT} {...EXTERNE}>
                  {t.contribuer}
                </a>
              </li>
            </ul>
          </section>

          <p className="aide">{t.fin}</p>

          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retour}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="accueil" />
    </>
  )
}
