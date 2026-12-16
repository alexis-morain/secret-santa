import { useEffect, useRef } from 'react'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { AvecLiens } from '../commun/AvecLiens'
import { RetourCopie } from '../commun/RetourCopie'
import { useCopie } from '../commun/useCopie'
import { PiedDePage } from '../commun/PiedDePage'
import { Bouton, Papier } from '../commun/ui'
import { assistantDe } from './textesAssistant'

/** Un texte à copier tel quel (adresse, commande) : montré en entier, copié d'un bouton. */
function Copiable({
  valeur,
  textes,
}: {
  valeur: string
  textes: { copier: string; copie: string; impossible: string }
}) {
  const { etat, copier } = useCopie(valeur)
  return (
    <>
      <Papier className="lien-invitation">
        <code>{valeur}</code>
      </Papier>
      <div className="actions-partage">
        <Bouton variante="secondaire" onClick={() => void copier()}>
          {textes.copier}
        </Bouton>
      </div>
      <RetourCopie etat={etat} valeur={valeur} textes={textes} />
    </>
  )
}

/** La page « Avec un assistant IA » : l'adresse du MCP, comment le brancher, ce qu'il voit. */
export function AssistantIA() {
  const textes = useTextes()
  const t = assistantDe(textes.langue)
  // L'adresse du site où tourne la page : en ligne, https://alexis.morain.fr/secretsanta/mcp.
  const adresse = `${window.location.origin}${import.meta.env.BASE_URL}mcp`
  const commande = `claude mcp add --transport http secret-santa ${adresse}`
  const titre = useRef<HTMLHeadingElement>(null)

  // Ouverte depuis le pied de page : la page s'ouvre en haut, et un lecteur d'écran en entend le titre.
  useEffect(() => {
    titre.current?.focus()
    document.title = `${t.titre} · Secret Santa`
  }, [t.titre])

  return (
    <>
      <main className="cadre vue">
        <div className="bots assistant-ia">
          <h1 ref={titre} tabIndex={-1}>
            {t.titre}
          </h1>
          <p className="chapo">{t.chapo}</p>

          <section className="bloc" aria-labelledby="titre-ia-adresse">
            <h2 id="titre-ia-adresse">{t.adresseTitre}</h2>
            <p>{t.adresseAide}</p>
            <Copiable
              valeur={adresse}
              textes={{
                copier: t.copierAdresse,
                copie: t.adresseCopiee,
                impossible: t.copieImpossible,
              }}
            />
          </section>

          <section className="bloc" aria-labelledby="titre-ia-brancher">
            <h2 id="titre-ia-brancher">{t.brancherTitre}</h2>
            <section aria-labelledby="titre-ia-claude">
              <h3 id="titre-ia-claude">{t.claudeTitre}</h3>
              <p>
                <AvecLiens texte={t.claude} />
              </p>
            </section>
            <section aria-labelledby="titre-ia-claude-code">
              <h3 id="titre-ia-claude-code">{t.claudeCodeTitre}</h3>
              <p>{t.claudeCode}</p>
              <Copiable
                valeur={commande}
                textes={{
                  copier: t.copierCommande,
                  copie: t.commandeCopiee,
                  impossible: t.copieImpossible,
                }}
              />
            </section>
            <section aria-labelledby="titre-ia-chatgpt">
              <h3 id="titre-ia-chatgpt">{t.chatgptTitre}</h3>
              <p>
                <AvecLiens texte={t.chatgpt} />
              </p>
            </section>
          </section>

          <section className="bloc" aria-labelledby="titre-ia-demander">
            <h2 id="titre-ia-demander">{t.demanderTitre}</h2>
            <p>{t.demander}</p>
          </section>

          <section className="bloc" aria-labelledby="titre-ia-voit">
            <h2 id="titre-ia-voit">{t.voitTitre}</h2>
            <p>{t.serveur}</p>
            <p>{t.assistant}</p>
            <p>{t.inscription}</p>
            <p>{t.effacement}</p>
            <p className="aide">
              <a href="#confidentialite">{t.confidentialite}</a>
            </p>
          </section>

          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retour}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="accueil" />
    </>
  )
}
