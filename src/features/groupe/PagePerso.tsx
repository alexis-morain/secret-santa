import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { chiffrerChamp, importerCleGroupe } from '../../crypto/groupe'
import { LONGUEUR_ENVIE, nettoyerDebut, nettoyerEnvie } from '../../domain/envies'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { Bouton, Champ, Papier, Planche } from '../commun/ui'
import { Envie } from '../commun/Envie'
import { InfosEvenement } from '../commun/InfosEvenement'
import { PapierRevele } from '../commun/PapierRevele'
import { PiedDePage } from '../commun/PiedDePage'
import { adresseLien } from '../commun/adresses'
import { images } from '../commun/images'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { fragmentOrganisateur, fragmentPerso } from './fragments'
import { type IdentifiantsParticipant } from './liens'
import { LienGarde } from './LienGarde'
import { aller } from './navigation'
import { EtatChargement } from './EtatChargement'
import { Messagerie } from './Messagerie'
import { RappelsMail } from './RappelsMail'
import { lireSauvegarde, memoriser, oublier } from './stockage'
import { useVueGroupe } from './useVueGroupe'

/**
 * La page d'un participant : en attente du tirage, puis sa cible (le papier se déplie),
 * son idée à jour, et la messagerie anonyme. Tout vient de son lien personnel.
 */
export function PagePerso(creds: IdentifiantsParticipant) {
  const { groupe, participant, jeton, kg: kgTexte, privee } = creds
  const textes = useTextes()
  const t = textes.groupe
  const r = textes.revelation
  const api = useApi()
  const {
    vue,
    erreur: erreurVue,
    cleIllisible,
    recharger,
  } = useVueGroupe(groupe, jeton, kgTexte, 'participant')
  const [cibleId, setCibleId] = useState<string | null>(null)
  const [ouvert, setOuvert] = useState(false)
  const [idee, setIdee] = useState<string | null>(null)
  const [message, setMessage] = useState<{ erreur: boolean; texte: string } | null>(null)

  // Ce navigateur retient le lien : on y revient sans le rouvrir.
  useEffect(() => {
    const existante = lireSauvegarde(localStorage)[groupe]
    memoriser(localStorage, groupe, {
      ...existante,
      kg: kgTexte,
      moi: { id: participant, jeton, privee },
    })
  }, [groupe, participant, jeton, kgTexte, privee])

  const tire = vue?.tire ?? false
  useEffect(() => {
    if (!tire) return
    let actif = true
    api
      .maCible(groupe, jeton)
      .then((c) => actif && setCibleId(c.cible))
      .catch(() => undefined)
    return () => {
      actif = false
    }
  }, [api, groupe, jeton, tire])

  const moi = vue?.inscrits.find((i) => i.id === participant)
  const cible = vue?.inscrits.find((i) => i.id === cibleId)
  const ideeAffichee = idee ?? moi?.idee ?? ''
  const entree = lireSauvegarde(localStorage)[groupe]
  const lien = adresseLien(fragmentPerso(creds), textes.langue)

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setMessage(null)
    try {
      const kg = await importerCleGroupe(kgTexte)
      if (!kg) throw new Error('clé')
      const propre = nettoyerEnvie(ideeAffichee)
      await api.modifierIdee(groupe, jeton, propre ? await chiffrerChamp(kg, 'idee', propre) : null)
      setMessage({ erreur: false, texte: t.ideeEnregistree })
      await recharger()
    } catch (e) {
      setMessage({ erreur: true, texte: texteErreur(textes, e) })
    }
  }

  const seDesinscrire = async () => {
    if (!window.confirm(t.confirmerDesinscrire)) return
    try {
      await api.seDesinscrire(groupe, jeton)
      // L'organisateur garde son groupe ; un simple inscrit l'oublie.
      if (entree?.organisateur) {
        memoriser(localStorage, groupe, { kg: kgTexte, organisateur: entree.organisateur })
        aller(
          fragmentOrganisateur({
            groupe,
            jeton: entree.organisateur,
            kg: kgTexte,
          }),
        )
      } else {
        oublier(localStorage, groupe)
        aller('')
      }
    } catch (e) {
      setMessage({ erreur: true, texte: texteErreur(textes, e) })
    }
  }

  if (!vue) return <EtatChargement erreur={erreurVue} />

  const retourOrga = entree?.organisateur
    ? `#${fragmentOrganisateur({ groupe, jeton: entree.organisateur, kg: kgTexte })}`
    : null
  const cadeau = (
    <div className="revelation">
      <h1>{r.tuOffres}</h1>
      <div className="glissiere">
        <PapierRevele>
          <div className="nom-cible">{cible?.prenom ?? t.illisible}</div>
        </PapierRevele>
      </div>
      <Envie texte={cible?.idee ?? undefined} />
      {vue.evenement && <InfosEvenement evenement={vue.evenement} />}
      <p className="secret">{r.secret}</p>
    </div>
  )

  return (
    <>
      <main className="cadre vue">
        {cleIllisible && (
          <p className="message-erreur" role="alert">
            {t.illisibleGroupe}
          </p>
        )}

        {tire && vue.moi.changee && (
          <p className="aide revelation-change" role="status">
            {r.changee}
          </p>
        )}

        {!tire && (
          <div className="revelation">
            <h1>{t.persoTitre}</h1>
            <p className="chapo">{t.persoAttente}</p>
            <p className="compteur" aria-live="polite">
              {t.persoInscrits(vue.inscrits.length)}
            </p>
            {vue.evenement && <InfosEvenement evenement={vue.evenement} />}
          </div>
        )}

        {tire && !ouvert && (
          <div className="lien">
            <div className="revelation">
              <h1 className="entree">{r.titre}</h1>
              <p className="chapo entree" style={{ '--rang': 1 } as CSSProperties}>
                {r.chapo}
              </p>
              <Papier
                className="papier-plie entree"
                style={{ '--rang': 2 } as CSSProperties}
                aria-hidden="true"
              >
                <span className="prenom">
                  {moi?.prenom ? r.surLePapier(moi.prenom) : 'Secret Santa'}
                </span>
              </Papier>
              <Bouton variante="principal" onClick={() => setOuvert(true)} disabled={!cibleId}>
                {r.deplier}
              </Bouton>
            </div>
            <Planche className="entree" image={images.carteAnge} alt={textes.accueil.imageAnge} />
          </div>
        )}

        {tire && ouvert && cadeau}

        {tire && ouvert && vue.reglages.messagerie && cibleId && (
          <Messagerie
            groupe={groupe}
            jeton={jeton}
            privee={privee}
            cibleId={cibleId}
            cleCible={cible?.clePublique ?? null}
            derniers={vue.moi.derniers}
          />
        )}

        <div className="organisateur page-perso">
          <form className="bloc" onSubmit={(e) => void enregistrer(e)}>
            <Champ etiquette={t.ideeEtiquette} aide={t.ideeAide}>
              {(props) => (
                <input
                  {...props}
                  type="text"
                  maxLength={LONGUEUR_ENVIE}
                  placeholder={t.ideeExemple}
                  value={ideeAffichee}
                  onChange={(e) => setIdee(nettoyerDebut(e.target.value))}
                />
              )}
            </Champ>
            <Bouton variante="secondaire" type="submit">
              {t.enregistrer}
            </Bouton>
            {message && (
              <p
                className={message.erreur ? 'message-erreur' : 'message-succes'}
                role={message.erreur ? 'alert' : 'status'}
              >
                {message.texte}
              </p>
            )}
          </form>

          <RappelsMail
            groupe={groupe}
            jeton={jeton}
            actif={vue.moi.rappel}
            enAttente={vue.moi.rappelEnAttente}
            dateEvenement={vue.dateEvenement}
            prenom={moi?.prenom ?? null}
            onChange={() => void recharger()}
          />

          <section className="bloc" aria-labelledby="titre-lien-perso">
            <h2 id="titre-lien-perso">{t.lienPersoTitre}</h2>
            <p className="aide">{t.lienPersoAide}</p>
            <LienGarde lien={lien} message={t.persoLienMessage} />
          </section>
        </div>

        <div className="pied-actions">
          {retourOrga && (
            <Bouton variante="discret" href={retourOrga}>
              {t.retourOrga}
            </Bouton>
          )}
          {!tire && (
            <Bouton variante="danger" onClick={() => void seDesinscrire()}>
              {t.seDesinscrire}
            </Bouton>
          )}
          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retourAccueil}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
