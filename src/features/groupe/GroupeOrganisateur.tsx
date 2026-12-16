import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Exclusion } from '../../domain/tirage'
import { LONGUEUR_ENVIE, nettoyerDebut } from '../../domain/envies'
import { nettoyerNom } from '../../domain/noms'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { Bouton, Champ, Papier } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { InfosEvenement } from '../commun/InfosEvenement'
import { adresseLien } from '../commun/adresses'
import { Exclusions } from '../organisateur/Exclusions'
import { lienSms, lienWhatsApp } from '../organisateur/partage'
import { Verification } from '../commun/Verification'
import { useApi } from './contexteApi'
import { EtatChargement } from './EtatChargement'
import { texteErreur } from './erreurs'
import { ChampMail } from './ChampMail'
import { ModifierInfos } from './ModifierInfos'
import { inscrireParticipant } from './inscrire'
import { fragmentInvitation, fragmentOrganisateur, fragmentPerso } from './fragments'
import { type IdentifiantsOrganisateur } from './liens'
import { LienGarde } from './LienGarde'
import { aller } from './navigation'
import { lireSauvegarde, memoriser, oublier } from './stockage'
import { useVueGroupe } from './useVueGroupe'
import { etiquettes } from './vue'

/**
 * Le tableau de bord de l'organisateur. Il a la clé de groupe (donc les prénoms) mais
 * jamais les paires : aucune route du serveur ne les lui donne.
 */
export function GroupeOrganisateur({ groupe, jeton, kg: kgTexte }: IdentifiantsOrganisateur) {
  const textes = useTextes()
  const t = textes.groupe
  const api = useApi()
  const {
    vue,
    erreur: erreurVue,
    cleIllisible,
    recharger,
  } = useVueGroupe(groupe, jeton, kgTexte, 'organisateur')
  const [exclusionsIds, setExclusionsIds] = useState<Exclusion[]>([])
  const [jetonVerif, setJetonVerif] = useState<string | null>(null)
  const [essaiVerif, setEssaiVerif] = useState(0)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [prenom, setPrenom] = useState('')
  const [idee, setIdee] = useState('')
  const [mail, setMail] = useState('')
  const [cede, setCede] = useState<'' | 'moi' | 'hasard'>('')

  // Un lien d'organisateur ouvert dans un autre navigateur est aussi gardé ici.
  useEffect(() => {
    const existante = lireSauvegarde(localStorage)[groupe]
    if (existante?.organisateur !== jeton) {
      memoriser(localStorage, groupe, { ...existante, kg: kgTexte, organisateur: jeton })
    }
  }, [groupe, jeton, kgTexte])

  const entree = lireSauvegarde(localStorage)[groupe]
  const moi = entree?.moi
  const lienInvitation = adresseLien(fragmentInvitation({ groupe, kg: kgTexte }), textes.langue)
  const lienOrganisateur = adresseLien(
    fragmentOrganisateur({ groupe, jeton, kg: kgTexte }),
    textes.langue,
  )

  const noms = useMemo(
    () => etiquettes(vue?.inscrits ?? [], t.illisible),
    [vue?.inscrits, t.illisible],
  )
  const idDe = useMemo(() => new Map([...noms].map(([id, nom]) => [nom, id])), [noms])

  const chargerExclusions = useCallback(async () => {
    try {
      setExclusionsIds((await api.lireExclusions(groupe, jeton)).exclusions)
    } catch {
      // Elles se rechargeront au prochain passage.
    }
  }, [api, groupe, jeton])
  const nombreInscrits = vue?.inscrits.length
  useEffect(() => {
    void chargerExclusions()
  }, [chargerExclusions, nombreInscrits])

  const agir = async (action: () => Promise<unknown>) => {
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      await action()
      await recharger()
    } catch (e) {
      setErreur(texteErreur(textes, e))
    } finally {
      setEnCours(false)
    }
  }

  const exclusionsNoms: Exclusion[] = exclusionsIds.flatMap((e) => {
    const de = noms.get(e.de)
    const pour = noms.get(e.pour)
    return de && pour ? [{ de, pour }] : []
  })
  const changerExclusions = (liste: Exclusion[]) =>
    agir(async () => {
      const ids = liste.flatMap((e) => {
        const de = idDe.get(e.de)
        const pour = idDe.get(e.pour)
        return de && pour ? [{ de, pour }] : []
      })
      await api.definirExclusions(groupe, jeton, ids)
      setExclusionsIds(ids)
    })

  const effacer = () => {
    if (!window.confirm(t.confirmerEffacer)) return
    void agir(async () => {
      await api.effacer(groupe, jeton)
      oublier(localStorage, groupe)
      aller('')
    })
  }

  const inscrireMoi = async (e: FormEvent) => {
    e.preventDefault()
    const nom = nettoyerNom(prenom)
    if (nom === '' || !jetonVerif) return
    const verif = jetonVerif
    // Un jeton ne sert qu'une fois : un widget neuf pour la prochaine inscription.
    setJetonVerif(null)
    setEssaiVerif((n) => n + 1)
    await agir(async () => {
      await inscrireParticipant(api, groupe, kgTexte, {
        prenom: nom,
        idee,
        ...(mail.trim() && { mail: mail.trim(), langue: textes.langue }),
        turnstile: verif,
      })
      setPrenom('')
      setIdee('')
      setMail('')
    })
  }

  const ouvrirPlace = (e: FormEvent) => {
    e.preventDefault()
    if (cede === '') return
    void agir(async () => {
      // « Moi » se prouve avec le jeton de mon propre participant, jamais avec un nom.
      await api.placeTardive(groupe, jeton, cede, cede === 'moi' ? moi?.jeton : undefined)
      setCede('')
    })
  }

  const message = t.messageInvitation(lienInvitation)
  const lienPerso = moi
    ? `#${fragmentPerso({
        groupe,
        kg: kgTexte,
        participant: moi.id,
        jeton: moi.jeton,
        privee: moi.privee,
      })}`
    : null
  const dejaMoi = vue?.inscrits.find((i) => i.id === moi?.id)

  if (!vue) return <EtatChargement erreur={erreurVue} />

  const tire = vue.tire
  const peutTirer = !tire && vue.inscrits.length >= 2
  const complet = vue.inscrits.length >= vue.reglages.maxParticipants
  const messageTardif = t.tardifMessage(lienInvitation)

  return (
    <>
      <main className="cadre vue">
        <h1>{t.orgaTitre}</h1>
        <p className="chapo">{t.orgaChapo}</p>
        {cleIllisible && (
          <p className="message-erreur" role="alert">
            {t.illisibleGroupe}
          </p>
        )}
        {vue.evenement && <InfosEvenement evenement={vue.evenement} />}
        {erreur && (
          <p className="message-erreur" role="alert">
            {erreur}
          </p>
        )}

        <div className="organisateur">
          <div>
            <ModifierInfos
              groupe={groupe}
              jeton={jeton}
              kg={kgTexte}
              evenement={vue.evenement}
              dateEvenement={vue.dateEvenement}
              onEnregistre={recharger}
            />
            <section className="bloc" aria-labelledby="titre-lien-orga">
              <h2 id="titre-lien-orga">{t.orgaLienTitre}</h2>
              <p className="aide">{t.orgaLienAide}</p>
              <LienGarde lien={lienOrganisateur} message={t.orgaLienMessage} />
            </section>

            {!tire && (
              <section className="bloc" aria-labelledby="titre-invitation">
                <h2 id="titre-invitation">{t.invitationTitre}</h2>
                <p className="aide">{t.invitationAide}</p>
                <LienGarde lien={lienInvitation} message={t.invitationPartage} />
                <div className="actions-partage">
                  <Bouton
                    variante="secondaire"
                    href={lienWhatsApp(message)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp
                  </Bouton>
                  <Bouton variante="secondaire" href={lienSms(message)}>
                    SMS
                  </Bouton>
                  <Bouton
                    variante="secondaire"
                    href={`mailto:?subject=${encodeURIComponent(t.sujetInvitation)}&body=${encodeURIComponent(message)}`}
                  >
                    {t.mail}
                  </Bouton>
                </div>
              </section>
            )}

            <section className="bloc" aria-labelledby="titre-inscrits">
              <h2 id="titre-inscrits">
                {t.inscritsTitre(vue.inscrits.length, vue.reglages.maxParticipants)}
              </h2>
              {vue.inscrits.length === 0 ? (
                <p className="chapeau-vide">{t.aucunInscrit}</p>
              ) : (
                <ul className="chapeau">
                  {vue.inscrits.map((i) => {
                    const nom = noms.get(i.id) ?? t.illisible
                    return (
                      <Papier as="li" key={i.id}>
                        <span className="prenom">
                          {nom}
                          {i.id === moi?.id && <span className="toi"> ({t.toi})</span>}
                        </span>
                        {!tire && (
                          <button
                            className="retirer"
                            aria-label={t.retirerInscrit(nom)}
                            onClick={() => void agir(() => api.retirer(groupe, jeton, i.id))}
                          >
                            ×
                          </button>
                        )}
                      </Papier>
                    )
                  })}
                </ul>
              )}
              {!tire && vue.inscrits.length > 0 && <p className="aide">{t.retirerAide}</p>}
            </section>
          </div>

          <div>
            {!tire && !dejaMoi && (
              <form
                className="bloc"
                aria-labelledby="titre-participe"
                onSubmit={(e) => void inscrireMoi(e)}
              >
                <h2 id="titre-participe">{t.participeTitre}</h2>
                <p className="aide">{t.participeAide}</p>
                <Champ etiquette={t.prenomEtiquette}>
                  {(props) => (
                    <input
                      {...props}
                      type="text"
                      maxLength={40}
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
                <ChampMail valeur={mail} onChange={setMail} dateEvenement={vue.dateEvenement} />
                <Verification onJeton={setJetonVerif} essai={essaiVerif} />
                <Bouton variante="secondaire" type="submit" disabled={enCours || !jetonVerif}>
                  {t.jeMInscris}
                </Bouton>
              </form>
            )}
            {dejaMoi && lienPerso && (
              <section className="bloc" aria-labelledby="titre-participe">
                <h2 id="titre-participe">{t.participeTitre}</h2>
                <p>{t.participes(noms.get(dejaMoi.id) ?? t.illisible)}</p>
                <p className="aide">{t.participeDistinct}</p>
                <Bouton variante="secondaire" href={lienPerso}>
                  {t.ouvrirMaPage}
                </Bouton>
              </section>
            )}

            {tire && (vue.placeTardive || !complet) && (
              <section className="bloc bloc-tardif" aria-labelledby="titre-tardif">
                <h2 id="titre-tardif">{t.tardifTitre}</h2>
                {vue.placeTardive ? (
                  <>
                    <p className="aide">{t.tardifOuverte}</p>
                    <LienGarde lien={lienInvitation} message={messageTardif} />
                    <div className="actions-partage">
                      <Bouton
                        variante="secondaire"
                        href={lienWhatsApp(messageTardif)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp
                      </Bouton>
                      <Bouton variante="secondaire" href={lienSms(messageTardif)}>
                        SMS
                      </Bouton>
                    </div>
                    <Bouton
                      variante="discret"
                      onClick={() => void agir(() => api.placeTardive(groupe, jeton, null))}
                      disabled={enCours}
                    >
                      {t.tardifAnnuler}
                    </Bouton>
                  </>
                ) : (
                  <form onSubmit={ouvrirPlace}>
                    <p className="aide">{t.tardifAide}</p>
                    <Champ etiquette={t.tardifCede} aide={t.tardifCedeAide}>
                      {(props) => (
                        <select
                          {...props}
                          value={cede}
                          onChange={(e) => setCede(e.target.value as '' | 'moi' | 'hasard')}
                        >
                          <option value="">{t.tardifCedeChoix}</option>
                          {dejaMoi && <option value="moi">{t.tardifCedeMoi}</option>}
                          <option value="hasard">{t.tardifCedeHasard}</option>
                        </select>
                      )}
                    </Champ>
                    <Bouton variante="secondaire" type="submit" disabled={enCours || cede === ''}>
                      {t.tardifOuvrir}
                    </Bouton>
                  </form>
                )}
              </section>
            )}

            {!tire && (
              <Exclusions
                participants={[...noms.values()]}
                exclusions={exclusionsNoms}
                onChange={(liste) => void changerExclusions(liste)}
              />
            )}

            <section className="bloc zone-tirage" aria-labelledby="titre-tirage">
              <h2 id="titre-tirage">{tire ? t.tirageFait : t.tirageTitre}</h2>
              <p className="aide">{tire ? t.tirageFaitAide : t.tirageAide}</p>
              {!tire && (
                <Bouton
                  variante="principal"
                  onClick={() => void agir(() => api.tirer(groupe, jeton))}
                  disabled={!peutTirer || enCours}
                >
                  {enCours ? t.tirageEnCours : textes.organisateur.lancer}
                </Bouton>
              )}
            </section>
          </div>
        </div>

        <div className="pied-actions">
          <Bouton variante="danger" onClick={effacer}>
            {t.effacerGroupe}
          </Bouton>
          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retourAccueil}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
