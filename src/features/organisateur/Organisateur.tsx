import { useEffect, useState, type CSSProperties } from 'react'
import type { Evenement } from '../../domain/evenement'
import { tirer, verifierFaisable, type Exclusion } from '../../domain/tirage'
import { exclusionsDepuisEmpreintes } from '../../crypto/empreintes'
import { creerFichier, lireFichier, TAILLE_MAX } from './fichierGroupe'
import { retirerExclusionsDe } from '../../domain/exclusions'
import { ajouterParticipant } from '../../domain/noms'
import { LONGUEUR_ENVIE, nettoyerDebut, nettoyerEnvie } from '../../domain/envies'
import { Exclusions } from './Exclusions'
import { Resultats } from './Resultats'
import { ajouterRetardataire } from './retardataire'
import { Bouton, Champ, Papier, Planche, Revele } from '../commun/ui'
import { AvecLiens } from '../commun/AvecLiens'
import { PiedDePage } from '../commun/PiedDePage'
import { images } from '../commun/images'
import { useTextes } from '../../i18n/contexte'
import { ModeSoiree } from '../soiree/ModeSoiree'
import { hasardCrypto, melanger } from '../../domain/hasard'
import { messageEchec } from './messages'
import { chiffrerMission, chiffrerMissionCourte } from '../../crypto/lienChiffre'
import { useTirages } from '../commun/contexteTirages'
import { dateAcceptee, echeanceServeur, fragmentCourt } from '../commun/liensCourts'
import { ErreurTirages } from '../commun/tirages'
import { useVerificateurImpose } from '../commun/contexteVerificateur'
import { adresseLien } from '../commun/adresses'
import {
  chargerGroupe,
  CLE_GROUPE,
  effacerGroupe,
  estVide,
  GROUPE_VIDE,
  avecEnvie,
  envieDe,
  sauverGroupe,
  type Groupe,
  type TirageFait,
} from './groupe'

export function Organisateur() {
  const textes = useTextes()
  const t = textes.organisateur
  const tirages = useTirages()
  const verificateur = useVerificateurImpose()
  const [groupe, setGroupe] = useState<Groupe>(() => chargerGroupe(localStorage))
  const { evenement, participants, exclusions, tirage, passes, eviterPasses, envies } = groupe
  const [nom, setNom] = useState('')
  const [doublon, setDoublon] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreurChiffrement, setErreurChiffrement] = useState(false)
  const [erreurFichier, setErreurFichier] = useState<string | null>(null)
  const [messageReprise, setMessageReprise] = useState<string | null>(null)
  const [exclusionsPassees, setExclusionsPassees] = useState<Exclusion[]>([])

  const [stockageRefuse, setStockageRefuse] = useState(false)
  // La suppression côté serveur n'a pas abouti : on le dit, avec la date d'effacement automatique.
  const [avertissement, setAvertissement] = useState<string | null>(null)

  // Chaque changement est gardé dans le navigateur : un rechargement ne perd rien.
  useEffect(() => {
    setStockageRefuse(!sauverGroupe(localStorage, groupe))
  }, [groupe])

  // Un autre onglet a changé le groupe : on le suit au lieu de l'écraser.
  useEffect(() => {
    const suivre = (e: StorageEvent) => {
      if (e.key === CLE_GROUPE || e.key === null) setGroupe(chargerGroupe(localStorage))
    }
    window.addEventListener('storage', suivre)
    return () => window.removeEventListener('storage', suivre)
  }, [])

  const modifier = (changement: Partial<Groupe>) => setGroupe((g) => ({ ...g, ...changement }))
  const modifierEvenement = (champ: keyof Evenement, valeur: string) =>
    setGroupe((g) => ({ ...g, evenement: { ...g.evenement, [champ]: valeur } }))

  // Seul le dernier tirage est évité (« l'an dernier ») : cumuler les années
  // rendrait vite le tirage impossible dans un petit groupe.
  const dernier = [...passes].sort((a, b) => a.date.localeCompare(b.date)).at(-1)

  // Paires de l'an dernier à éviter, recalculées quand le groupe change.
  useEffect(() => {
    let actif = true
    const calcul =
      eviterPasses && dernier
        ? exclusionsDepuisEmpreintes(participants, dernier)
        : Promise.resolve<Exclusion[]>([])
    void calcul.then((liste) => {
      if (actif) setExclusionsPassees(liste)
    })
    return () => {
      actif = false
    }
  }, [participants, dernier, eviterPasses])

  const exclusionsDuTirage = eviterPasses ? [...exclusions, ...exclusionsPassees] : exclusions

  // Vérifié à chaque changement : on sait que le tirage est impossible avant de cliquer.
  const echec = participants.length >= 2 ? verifierFaisable(participants, exclusionsDuTirage) : null
  const bloqueParAnDernier =
    echec !== null && eviterPasses && verifierFaisable(participants, exclusions) === null

  const ajouterSaisie = () => {
    const ajout = ajouterParticipant(participants, nom)
    if (ajout.ok) {
      modifier({ participants: ajout.participants })
      setNom('')
      setDoublon(null)
    } else if (ajout.raison === 'doublon') {
      setDoublon(ajout.existant)
    }
  }

  const supprimerParticipant = (nomRetire: string) => {
    modifier({
      participants: participants.filter((p) => p !== nomRetire),
      exclusions: retirerExclusionsDe(exclusions, nomRetire),
      envies: avecEnvie(envies, nomRetire, ''),
    })
  }

  const lancerTirage = async () => {
    if (enCours) return
    setEnCours(true)
    setErreurChiffrement(false)
    setAvertissement(null)
    try {
      // Recalculées ici : le tirage ne dépend pas d'un calcul encore en cours.
      const passees =
        eviterPasses && dernier ? await exclusionsDepuisEmpreintes(participants, dernier) : []
      const resultat = tirer(participants, [...exclusions, ...passees], hasardCrypto)
      if (!resultat.ok) return
      // Liens chiffrés tout de suite : le partage au clic reste synchrone (exigé par Safari).
      // L'idée est figée au tirage : le lien et le mode soirée montrent la même.
      const missions = resultat.paires.map((paire) => {
        const envie = nettoyerEnvie(envieDe(envies, paire.pour))
        return { paire, envie, mission: { ...paire, ...evenement, ...(envie && { envie }) } }
      })
      const lien = (fragment: string) => adresseLien(fragment, textes.langue)
      let serveur: TirageFait['serveur']
      let repli: TirageFait['repli']
      let liens: string[]
      // Chaque mission est chiffrée ici avec sa propre clé ; le serveur ne garde que les textes.
      // Un échec ici est une erreur de chiffrement (navigateur), pas une panne du serveur.
      const courtes = await Promise.all(missions.map((m) => chiffrerMissionCourte(m.mission)))
      try {
        // Le rang ne suit pas l'ordre de la liste : il ne dit rien de la place de chacun.
        const ordre = melanger(courtes.map((_, i) => i))
        const date = dateAcceptee(evenement.date, Date.now())
        // Anti-robot : Turnstile ne se charge qu'ici. S'il échoue, le tirage ne s'arrête jamais : liens longs.
        const jetonVerif = await (verificateur
          ? verificateur.jetonDiscret()
          : import('../commun/alaDemande').then((m) => m.alaDemande.jetonDiscret()))
        if (jetonVerif === null) throw new ErreurTirages('injoignable')
        const publie = await tirages.publier(
          ordre.map((i) => courtes[i]?.donnees ?? ''),
          date,
          jetonVerif,
        )
        serveur = {
          id: publie.id,
          jeton: publie.jetonSuppression,
          expire: echeanceServeur(date, Date.now()),
        }
        liens = courtes.map((c, i) =>
          lien(fragmentCourt({ id: publie.id, rang: ordre.indexOf(i), cle: c.cle })),
        )
      } catch (e) {
        // Repli sans perte : les liens longs « #1. » marchent sans serveur.
        repli = e instanceof ErreurTirages && e.code === 'refuse' ? 'refuse' : 'injoignable'
        liens = await Promise.all(missions.map(async (m) => lien(await chiffrerMission(m.mission))))
      }
      const paires = missions.map(({ paire, envie }, i) => ({
        ...paire,
        ...(envie && { envie }),
        lien: liens[i] ?? '',
      }))
      modifier({
        tirage: {
          paires,
          envoyes: [],
          vus: [],
          soiree: false,
          ...(serveur && { serveur }),
          ...(repli && { repli }),
        },
      })
    } catch {
      setErreurChiffrement(true)
    } finally {
      setEnCours(false)
    }
  }

  /**
   * L'ancien tirage quitte le serveur, sans faire attendre l'écran. Si le serveur n'est pas
   * joint, l'alarme du serveur l'effacera : on dit quand.
   */
  const supprimerSurServeur = () => {
    const serveur = tirage?.serveur
    if (!serveur) return
    void tirages.supprimer(serveur.id, serveur.jeton).then((fait) => {
      if (fait) return
      const jour = new Date(serveur.expire).toISOString().slice(0, 10)
      setAvertissement(t.suppressionEchouee(textes.evenement.formaterDate(jour)))
    })
  }

  const refaireTirage = () => {
    const ok = window.confirm(tirage?.serveur ? t.confirmerRefaireServeur : t.confirmerRefaire)
    if (!ok) return
    supprimerSurServeur()
    modifier({ tirage: null })
  }

  const garder = async () => {
    const texte = await creerFichier(groupe, new Date())
    const adresse = URL.createObjectURL(new Blob([texte], { type: 'application/json' }))
    const lien = document.createElement('a')
    lien.href = adresse
    lien.download = `secret-santa-${(groupe.evenement.date || new Date().toISOString()).slice(0, 4)}.json`
    // Dans la page le temps du clic : Safari sur iPhone ne télécharge pas sinon.
    document.body.append(lien)
    lien.click()
    lien.remove()
    setTimeout(() => URL.revokeObjectURL(adresse), 30_000)
  }

  const reprendre = async (fichier: File) => {
    setMessageReprise(null)
    if (fichier.size > TAILLE_MAX) {
      setErreurFichier(t.fichierTropGros)
      return
    }
    const lecture = lireFichier(await fichier.text())
    if (!lecture.ok) {
      setErreurFichier(lecture.raison === 'version' ? t.fichierVersion : t.fichierIllisible)
      return
    }
    if (!estVide(groupe) && !window.confirm(t.confirmerRemplacer)) return
    supprimerSurServeur()
    setErreurFichier(null)
    setGroupe(lecture.groupe)
    const annee = [...lecture.groupe.passes].sort((a, b) => a.date.localeCompare(b.date)).at(-1)
    setMessageReprise(t.repris(lecture.groupe.participants.length, annee?.date.slice(0, 4) ?? null))
  }

  const effacer = () => {
    const ok = window.confirm(tirage?.serveur ? t.confirmerEffacerServeur : t.confirmerEffacer)
    if (!ok) return
    supprimerSurServeur()
    effacerGroupe(localStorage)
    setGroupe(GROUPE_VIDE)
    setNom('')
    setDoublon(null)
    setErreurChiffrement(false)
  }

  if (tirage?.soiree) {
    return (
      <>
        <main className="cadre vue">
          <ModeSoiree
            tirage={tirage}
            evenement={evenement}
            onChange={(suite) => modifier({ tirage: suite })}
            onQuitter={() => modifier({ tirage: { ...tirage, soiree: false } })}
          />
        </main>
        <PiedDePage mode="soiree" />
      </>
    )
  }

  const piedDeGroupe = (
    <>
      {avertissement && (
        <p className="message-erreur" role="status">
          {avertissement}
        </p>
      )}
      {stockageRefuse && (
        <p className="message-erreur" role="status">
          {t.stockageRefuse}
        </p>
      )}
      {(!estVide(groupe) || nom !== '') && (
        <div className="pied-actions">
          <Bouton variante="danger" onClick={effacer}>
            {t.effacer}
          </Bouton>
        </div>
      )}
    </>
  )

  if (tirage) {
    return (
      <>
        <main className="cadre vue">
          <Resultats
            tirage={tirage}
            onChange={(suite) => modifier({ tirage: suite })}
            onRefaire={refaireTirage}
            onSoiree={() => modifier({ tirage: { ...tirage, soiree: true } })}
            onGarder={() => void garder()}
            onAjouter={async (demande) => {
              // Rien n'est écrit tant que le serveur n'a pas répondu : en cas d'échec, le groupe reste tel quel.
              const r = await ajouterRetardataire({
                groupe,
                ...demande,
                tirages,
                langue: textes.langue,
              })
              if (r.ok) setGroupe(r.groupe)
              return r
            }}
          />
          {piedDeGroupe}
        </main>
        <PiedDePage />
      </>
    )
  }

  const f = textes.accueil.fonctionnement
  const l = f.lignes
  return (
    <>
      <main>
        <div className="accueil-hero cadre">
          <div>
            <h1 className="entree">{t.titre}</h1>
            <p className="chapo entree" style={{ '--rang': 2 } as CSSProperties}>
              {t.chapo}
            </p>
            <div className="choix-mode entree" style={{ '--rang': 3 } as CSSProperties}>
              <Bouton variante="principal" href="#atelier">
                {textes.accueil.commencer}
              </Bouton>
              <Bouton variante="secondaire" href="#inscription">
                {textes.accueil.inscription}
              </Bouton>
            </div>
            <p className="aide entree" style={{ '--rang': 4 } as CSSProperties}>
              {textes.groupe.choixAide}
            </p>
          </div>
          <div className="planches entree" style={{ '--rang': 2 } as CSSProperties}>
            <Planche
              className="planche-grande"
              image={images.carteForet}
              alt={textes.accueil.imageForet}
              prioritaire
            />
            <Planche
              className="planche-petite"
              image={images.carteAnge}
              alt={textes.accueil.imageAnge}
            />
          </div>
        </div>

        <div className="atelier" id="atelier">
          <div className="cadre">
            <div className="organisateur">
              <section className="bloc" aria-labelledby="titre-echange">
                <h2 id="titre-echange">{t.echange}</h2>
                <Champ etiquette={textes.evenement.date}>
                  {(props) => (
                    <input
                      {...props}
                      type="date"
                      value={evenement.date}
                      onChange={(e) => modifierEvenement('date', e.target.value)}
                    />
                  )}
                </Champ>
                <Champ etiquette={textes.evenement.lieu}>
                  {(props) => (
                    <input
                      {...props}
                      type="text"
                      placeholder={t.lieuExemple}
                      value={evenement.lieu}
                      onChange={(e) => modifierEvenement('lieu', e.target.value)}
                    />
                  )}
                </Champ>
                <Champ etiquette={textes.evenement.budget}>
                  {(props) => (
                    <input
                      {...props}
                      type="text"
                      placeholder={t.budgetExemple}
                      value={evenement.budget}
                      onChange={(e) => modifierEvenement('budget', e.target.value)}
                    />
                  )}
                </Champ>
                <Champ etiquette={t.notesEtiquette}>
                  {(props) => (
                    <textarea
                      {...props}
                      placeholder={t.notesExemple}
                      value={evenement.notes}
                      onChange={(e) => modifierEvenement('notes', e.target.value)}
                    />
                  )}
                </Champ>

                <Champ etiquette={t.reprendre} aide={t.reprendreAide} erreur={erreurFichier}>
                  {(props) => (
                    <input
                      {...props}
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => {
                        const fichier = e.target.files?.[0]
                        if (fichier) void reprendre(fichier)
                        e.target.value = ''
                      }}
                    />
                  )}
                </Champ>
                {messageReprise && (
                  <p className="message-succes" role="status">
                    {messageReprise}
                  </p>
                )}
              </section>

              <div>
                <section className="bloc" aria-labelledby="titre-participants">
                  <h2 id="titre-participants">{t.participants(participants.length)}</h2>
                  <Champ etiquette={t.nomParticipant} erreur={doublon && t.doublon(doublon)}>
                    {(props) => (
                      <div className="saisie-nom">
                        <input
                          {...props}
                          type="text"
                          autoComplete="off"
                          value={nom}
                          maxLength={40}
                          onChange={(e) => {
                            setNom(e.target.value)
                            setDoublon(null)
                          }}
                          onKeyDown={(e) => e.key === 'Enter' && ajouterSaisie()}
                        />
                        <Bouton variante="secondaire" onClick={ajouterSaisie}>
                          {t.ajouter}
                        </Bouton>
                      </div>
                    )}
                  </Champ>

                  {participants.length === 0 ? (
                    <p className="chapeau-vide">{t.chapeauVide}</p>
                  ) : (
                    <ul className="chapeau">
                      {participants.map((p) => (
                        <Papier as="li" key={p}>
                          <span className="prenom">{p}</span>
                          <button
                            className="retirer"
                            aria-label={t.retirer(p)}
                            onClick={() => supprimerParticipant(p)}
                          >
                            ×
                          </button>
                        </Papier>
                      ))}
                    </ul>
                  )}
                </section>

                <Exclusions
                  participants={participants}
                  exclusions={exclusions}
                  onChange={(liste) => modifier({ exclusions: liste })}
                />

                {participants.length > 0 && (
                  <details className="bloc idees">
                    <summary>{t.idees}</summary>
                    <p className="aide">{t.ideesAide}</p>
                    {participants.map((p) => (
                      <Champ key={p} etiquette={t.ideePour(p)}>
                        {(props) => (
                          <input
                            {...props}
                            type="text"
                            maxLength={LONGUEUR_ENVIE}
                            placeholder={t.ideeExemple}
                            value={envieDe(envies, p)}
                            onChange={(e) =>
                              modifier({
                                envies: avecEnvie(envies, p, nettoyerDebut(e.target.value)),
                              })
                            }
                          />
                        )}
                      </Champ>
                    ))}
                  </details>
                )}

                {passes.length > 0 && (
                  <div className="bloc">
                    <label className="exclusion-couple">
                      <input
                        type="checkbox"
                        checked={eviterPasses}
                        onChange={(e) => modifier({ eviterPasses: e.target.checked })}
                      />
                      {t.eviter}
                    </label>
                    {eviterPasses && dernier && (
                      <p className="aide">
                        {t.eviterAide(exclusionsPassees.length, dernier.date.slice(0, 4))}
                      </p>
                    )}
                  </div>
                )}

                {participants.length > 1 && (
                  <div className="zone-tirage">
                    <p className="aide">{t.tirageServeur}</p>
                    {erreurChiffrement && (
                      <p className="message-erreur" role="alert">
                        {t.navigateurSansChiffrement}
                      </p>
                    )}
                    {echec && (
                      <p className="message-erreur" role="alert">
                        {messageEchec(echec, textes)} {bloqueParAnDernier && t.eviterBloque}
                      </p>
                    )}
                    <Bouton
                      variante="principal"
                      onClick={() => void lancerTirage()}
                      disabled={echec !== null || enCours}
                    >
                      {t.lancer}
                    </Bouton>
                  </div>
                )}
              </div>
            </div>

            {participants.length > 0 && (
              <div className="pied-actions">
                <Bouton variante="discret" onClick={() => void garder()}>
                  {t.telecharger}
                </Bouton>
              </div>
            )}
            {piedDeGroupe}
          </div>
        </div>

        <section className="fonctionnement" aria-labelledby="titre-fonctionnement">
          <div className="cadre fonctionnement-grille">
            <div>
              <Revele>
                <h2 id="titre-fonctionnement">{f.titre}</h2>
              </Revele>
              <Revele rang={1}>
                <p className="chapo">{f.chapo}</p>
              </Revele>
              <Revele rang={2}>
                <p className="nuance">
                  {f.nuance} <AvecLiens texte={f.nuanceSuite} />
                </p>
              </Revele>
              <Revele rang={3}>
                <Planche image={images.gravureHarpers} alt={textes.accueil.imageGravure} />
              </Revele>
            </div>
            <Revele className="ticket">
              <h3>{f.avant}</h3>
              <ul>
                {[l.ecrire, l.tirer, l.envoyer].map((texte, i) => (
                  <li key={texte} style={{ '--ligne': i } as CSSProperties}>
                    <span>{texte}</span>
                  </li>
                ))}
              </ul>
              <h3>{f.chacun}</h3>
              <ul>
                {[l.ouvrir, l.deplier].map((texte, i) => (
                  <li key={texte} style={{ '--ligne': i + 3 } as CSSProperties}>
                    <span>{texte}</span>
                  </li>
                ))}
              </ul>
              <p className="total">{f.fin}</p>
            </Revele>
          </div>
        </section>
      </main>
      <PiedDePage photo mode="accueil" />
    </>
  )
}
