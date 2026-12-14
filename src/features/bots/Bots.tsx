import { useEffect, useState } from 'react'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { Bouton } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { lireBots, type ConfigBots } from './config'
import { botsDe } from './textesBots'

/** La page « Avec Telegram ou Discord » : comment ça marche, ce que le bot voit, et les liens d'ajout. */
export function Bots() {
  const textes = useTextes()
  const t = botsDe(textes.langue)
  const [bots, setBots] = useState<ConfigBots | null>(null)

  useEffect(() => {
    let actif = true
    void lireBots().then((b) => actif && setBots(b))
    return () => {
      actif = false
    }
  }, [])

  const aucun = bots !== null && bots.telegram === null && bots.discord === null
  return (
    <>
      <main className="cadre vue">
        <div className="bots">
          <h1>{t.titre}</h1>
          <p className="chapo">{t.chapo}</p>

          <section className="bloc" aria-labelledby="titre-bots-etapes">
            <h2 id="titre-bots-etapes">{t.etapesTitre}</h2>
            <ol className="explication-liste">
              {t.etapes.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ol>
          </section>

          <section className="bloc" aria-labelledby="titre-bots-ajouter">
            <h2 id="titre-bots-ajouter">{t.ajouter}</h2>
            {bots === null && <p className="aide" role="status" />}
            {aucun && <p className="aide">{t.indisponible}</p>}
            {bots && (bots.telegram || bots.discord) && (
              <div className="actions-partage">
                {bots.telegram && (
                  <Bouton
                    variante="principal"
                    href={bots.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.telegram}
                  </Bouton>
                )}
                {bots.discord && (
                  <Bouton
                    variante="principal"
                    href={bots.discord}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.discord}
                  </Bouton>
                )}
              </div>
            )}
          </section>

          <section className="bloc" aria-labelledby="titre-bots-limites">
            <h2 id="titre-bots-limites">{t.limitesTitre}</h2>
            <p>{t.voit}</p>
            <p>{t.tiers}</p>
            <p>{t.limites}</p>
            <p className="aide">
              <a href="#confidentialite">{t.confidentialite}</a>
            </p>
          </section>

          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retour}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
