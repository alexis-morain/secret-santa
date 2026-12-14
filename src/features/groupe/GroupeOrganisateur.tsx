import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { chiffrerChamp, genererPaireMessagerie, importerCleGroupe } from '../../crypto/groupe'
import type { Exclusion } from '../../domain/tirage'
import { nettoyerDebut, nettoyerEnvie, LONGUEUR_ENVIE } from '../../domain/envies'
import { nettoyerNom } from '../../domain/noms'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { Bouton, Champ, Papier } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { InfosEvenement } from '../commun/InfosEvenement'
import { adresseLien } from '../commun/adresses'
import { Exclusions } from '../organisateur/Exclusions'
import { lienSms, lienWhatsApp } from '../organisateur/partage'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { fragmentInvitation, fragmentPerso, type IdentifiantsOrganisateur } from './liens'
import { LienACopier } from './LienACopier'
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
  const { vue, erreur: erreurVue, cleIllisible, recharger } = useVueGroupe(groupe, jeton, kgTexte)
  const [exclusionsIds, setExclusionsIds] = useState<Exclusion[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [prenom, setPrenom] = useState('')
  const [idee, setIdee] = useState('')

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

  const retirer = (id: string) => agir(() => api.retirer(groupe, jeton, id))
  const tirer = () => agir(() => api.tirer(groupe, jeton))

  const effacer = () => {
    if (!window.confirm(t.confirmerEffacer)) return
    void agir(async () => {
      await api.effacer(groupe, jeton)
      oublier(localStorage, groupe)
      window.location.hash = ''
    })
  }

  const inscrireMoi = async (e: FormEvent) => {
    e.preventDefault()
    const nom = nettoyerNom(prenom)
    if (nom === '') return
    await agir(async () => {
      const kg = await importerCleGroupe(kgTexte)
      if (!kg) throw new Error('clé')
      const paire = await genererPaireMessagerie()
      const envie = nettoyerEnvie(idee)
      const r = await api.rejoindre(groupe, {
        prenom: await chiffrerChamp(kg, 'prenom', nom),
        ...(envie && { idee: await chiffrerChamp(kg, 'idee', envie) }),
        clePublique: paire.publique,
      })
      memoriser(localStorage, groupe, {
        ...lireSauvegarde(localStorage)[groupe],
        kg: kgTexte,
        organisateur: jeton,
        moi: { id: r.participant, jeton: r.jeton, privee: paire.privee },
      })
      setPrenom('')
      setIdee('')
    })
  }

  const message = t.messageInvitation(lienInvitation)
  const partageNatif = typeof navigator.share === 'function'
  const partager = async () => {
    try {
      await navigator.share({ title: textes.partage.titre, text: message })
    } catch {
      // Partage annulé : rien n'est parti.
    }
  }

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

  if (!vue) {
    return (
      <>
        <div className="cadre vue">
          <p role={erreurVue ? 'alert' : 'status'} className={erreurVue ? 'message-erreur' : ''}>
            {erreurVue ? texteErreur(textes, erreurVue) : t.chargement}
          </p>
          <div className="pied-actions">
            <Bouton variante="discret" href={cheminLangue(textes.langue)}>
              {t.retourAccueil}
            </Bouton>
          </div>
        </div>
        <PiedDePage mode="inscription" />
      </>
    )
  }

  const tire = vue.tire
  const peutTirer = !tire && vue.inscrits.length >= 2

  return (
    <>
      <div className="cadre vue">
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
            {!tire && (
              <section className="bloc" aria-labelledby="titre-invitation">
                <h2 id="titre-invitation">{t.invitationTitre}</h2>
                <p className="aide">{t.invitationAide}</p>
                <Papier className="lien-invitation">
                  <code>{lienInvitation}</code>
                </Papier>
                <div className="actions-partage">
                  {partageNatif && (
                    <Bouton variante="secondaire" onClick={() => void partager()}>
                      {t.partager}
                    </Bouton>
                  )}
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
                  <LienACopier lien={lienInvitation} />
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
                            onClick={() => void retirer(i.id)}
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
                <Bouton variante="secondaire" type="submit" disabled={enCours}>
                  {t.jeMInscris}
                </Bouton>
              </form>
            )}
            {dejaMoi && lienPerso && (
              <section className="bloc" aria-labelledby="titre-participe">
                <h2 id="titre-participe">{t.participeTitre}</h2>
                <p>{t.participes(noms.get(dejaMoi.id) ?? t.illisible)}</p>
                <Bouton variante="secondaire" href={lienPerso}>
                  {t.ouvrirMaPage}
                </Bouton>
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
                  onClick={() => void tirer()}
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
      </div>
      <PiedDePage mode="inscription" />
    </>
  )
}
