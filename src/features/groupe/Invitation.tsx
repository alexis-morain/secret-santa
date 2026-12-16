import { useEffect, useState, type FormEvent } from 'react'
import { LONGUEUR_ENVIE, nettoyerDebut } from '../../domain/envies'
import { nettoyerNom } from '../../domain/noms'
import { useTextes } from '../../i18n/contexte'
import { Bouton, Champ, Planche } from '../commun/ui'
import { images } from '../commun/images'
import { PiedDePage } from '../commun/PiedDePage'
import { cheminLangue } from '../../i18n/langue'
import { ErreurApi } from './api'
import { Verification } from '../commun/Verification'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { inscrireParticipant } from './inscrire'
import { ChampMail } from './ChampMail'
import { fragmentPerso } from './fragments'
import { type Invitation as LienInvitation } from './liens'
import { aller } from './navigation'
import { lireSauvegarde, purger } from './stockage'

type Etat =
  | { type: 'verification' }
  | { type: 'formulaire'; dateEvenement: string | null; tardif: boolean }
  | { type: 'ferme'; raison: 'tire' | 'complet' }
  | { type: 'erreur'; erreur: unknown }

/**
 * Le lien d'invitation : un prénom, une idée de cadeau, et son lien personnel en retour.
 * À l'ouverture on interroge le serveur : quelqu'un d'inscrit va sur sa page, un retardataire
 * apprend que le tirage est fait, et un participant retiré peut se réinscrire.
 */
export function Invitation({ groupe, kg: kgTexte }: LienInvitation) {
  const textes = useTextes()
  const t = textes.groupe
  const api = useApi()
  const [etat, setEtat] = useState<Etat>({ type: 'verification' })
  const [prenom, setPrenom] = useState('')
  const [idee, setIdee] = useState('')
  const [mail, setMail] = useState('')
  const [jetonVerif, setJetonVerif] = useState<string | null>(null)
  const [essaiVerif, setEssaiVerif] = useState(0)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    let actif = true
    const verifier = async () => {
      // Déjà inscrit depuis ce navigateur : sur sa page, mais seulement si le serveur le reconnaît encore.
      const entree = lireSauvegarde(localStorage)[groupe]
      if (entree?.moi) {
        try {
          await api.etat(groupe, entree.moi.jeton)
          if (actif) {
            aller(
              fragmentPerso({
                groupe,
                kg: entree.kg,
                participant: entree.moi.id,
                jeton: entree.moi.jeton,
                privee: entree.moi.privee,
              }),
            )
          }
          return
        } catch (e) {
          if (e instanceof ErreurApi && (e.code === 'jeton' || e.code === 'introuvable')) {
            // Retiré par l'organisateur, ou groupe effacé : ce navigateur oublie, on peut se réinscrire.
            purger(localStorage, groupe, e.code, 'participant')
          } else {
            if (actif) setEtat({ type: 'erreur', erreur: e })
            return
          }
        }
      }
      try {
        const o = await api.ouverture(groupe)
        if (actif) {
          setEtat(
            o.tire && !o.placeTardive
              ? { type: 'ferme', raison: 'tire' }
              : o.complet
                ? { type: 'ferme', raison: 'complet' }
                : { type: 'formulaire', dateEvenement: o.dateEvenement, tardif: o.tire },
          )
        }
      } catch (e) {
        if (actif) setEtat({ type: 'erreur', erreur: e })
      }
    }
    // Un tour d'horloge : pas de mise à jour d'état dans le corps de l'effet.
    const depart = setTimeout(() => void verifier(), 0)
    return () => {
      actif = false
      clearTimeout(depart)
    }
  }, [api, groupe])

  const inscrire = async (e: FormEvent) => {
    e.preventDefault()
    const nom = nettoyerNom(prenom)
    if (enCours || nom === '' || !jetonVerif) return
    setEnCours(true)
    setErreur(null)
    try {
      const r = await inscrireParticipant(api, groupe, kgTexte, {
        prenom: nom,
        idee,
        ...(mail.trim() && { mail: mail.trim(), langue: textes.langue }),
        turnstile: jetonVerif,
      })
      aller(fragmentPerso({ groupe, kg: kgTexte, ...r, participant: r.participant }))
    } catch (e) {
      if (e instanceof ErreurApi && (e.code === 'deja-tire' || e.code === 'complet')) {
        setEtat({ type: 'ferme', raison: e.code === 'complet' ? 'complet' : 'tire' })
      } else {
        setErreur(texteErreur(textes, e))
      }
      setEnCours(false)
      setJetonVerif(null)
      setEssaiVerif((n) => n + 1)
    }
  }

  return (
    <>
      <main className="cadre vue">
        <div className="lien">
          <div className="revelation">
            <h1 className="entree">{t.invitTitre}</h1>
            {etat.type === 'verification' && <p role="status">{t.invitVerification}</p>}
            {etat.type === 'erreur' && (
              <p className="message-erreur" role="alert">
                {texteErreur(textes, etat.erreur)}
              </p>
            )}
            {etat.type === 'ferme' && (
              <>
                <p className="chapo" role="status">
                  {etat.raison === 'tire' ? t.invitDejaTire : t.invitComplet}
                </p>
                <Bouton variante="discret" href={cheminLangue(textes.langue)}>
                  {t.retourAccueil}
                </Bouton>
              </>
            )}
            {etat.type === 'formulaire' && (
              <>
                <p className="chapo entree">{t.invitChapo}</p>
                {etat.tardif && (
                  <p className="aide" role="status">
                    {t.invitTardif}
                  </p>
                )}
                <form className="bloc" onSubmit={(e) => void inscrire(e)}>
                  <Champ etiquette={t.prenomEtiquette}>
                    {(props) => (
                      <input
                        {...props}
                        type="text"
                        autoComplete="given-name"
                        maxLength={40}
                        required
                        value={prenom}
                        onChange={(e) => setPrenom(e.target.value)}
                      />
                    )}
                  </Champ>
                  <Champ etiquette={t.ideeEtiquette} aide={t.ideeAide}>
                    {(props) => (
                      <input
                        {...props}
                        type="text"
                        maxLength={LONGUEUR_ENVIE}
                        placeholder={t.ideeExemple}
                        value={idee}
                        onChange={(e) => setIdee(nettoyerDebut(e.target.value))}
                      />
                    )}
                  </Champ>
                  <ChampMail valeur={mail} onChange={setMail} dateEvenement={etat.dateEvenement} />
                  {erreur && (
                    <p className="message-erreur" role="alert">
                      {erreur}
                    </p>
                  )}
                  <Verification onJeton={setJetonVerif} essai={essaiVerif} />
                  <Bouton variante="principal" type="submit" disabled={enCours || !jetonVerif}>
                    {enCours ? t.inscription : t.jeMInscris}
                  </Bouton>
                </form>
                <p className="aide">{t.confidentialite}</p>
              </>
            )}
          </div>
          <Planche className="entree" image={images.carteAnge} alt={textes.accueil.imageAnge} />
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
