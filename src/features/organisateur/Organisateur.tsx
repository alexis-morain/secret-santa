import { useEffect, useState } from 'react'
import type { Evenement } from '../../domain/evenement'
import { tirer, verifierFaisable, type Exclusion } from '../../domain/tirage'
import { exclusionsDepuisEmpreintes } from '../../crypto/empreintes'
import { creerFichier, lireFichier } from './fichierGroupe'
import { retirerExclusionsDe } from '../../domain/exclusions'
import { ajouterParticipant } from '../../domain/noms'
import { Exclusions } from './Exclusions'
import { Resultats } from './Resultats'
import { Bouton, Champ, Papier } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'
import { ModeSoiree } from '../soiree/ModeSoiree'
import { hasardCrypto } from '../../domain/hasard'
import { messageEchec } from './messages'
import { chiffrerMission } from '../../crypto/lienChiffre'
import { adresseLien } from '../commun/adresses'
import {
  chargerGroupe,
  CLE_GROUPE,
  effacerGroupe,
  estVide,
  GROUPE_VIDE,
  sauverGroupe,
  type Groupe,
} from './groupe'

export function Organisateur() {
  const textes = useTextes()
  const t = textes.organisateur
  const [groupe, setGroupe] = useState<Groupe>(() => chargerGroupe(localStorage))
  const { evenement, participants, exclusions, tirage, passes, eviterPasses } = groupe
  const [nom, setNom] = useState('')
  const [doublon, setDoublon] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreurChiffrement, setErreurChiffrement] = useState(false)
  const [erreurFichier, setErreurFichier] = useState<string | null>(null)
  const [exclusionsPassees, setExclusionsPassees] = useState<Exclusion[]>([])

  const [stockageRefuse, setStockageRefuse] = useState(false)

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

  // Paires des années passées à éviter, recalculées quand le groupe change.
  useEffect(() => {
    let actif = true
    const calcul = eviterPasses
      ? exclusionsDepuisEmpreintes(participants, passes)
      : Promise.resolve<Exclusion[]>([])
    void calcul.then((liste) => {
      if (actif) setExclusionsPassees(liste)
    })
    return () => {
      actif = false
    }
  }, [participants, passes, eviterPasses])

  const exclusionsDuTirage = eviterPasses ? [...exclusions, ...exclusionsPassees] : exclusions

  // Vérifié à chaque changement : on sait que le tirage est impossible avant de cliquer.
  const echec = participants.length >= 2 ? verifierFaisable(participants, exclusionsDuTirage) : null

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
    })
  }

  const lancerTirage = async () => {
    if (enCours) return
    // Recalculées ici : le tirage ne dépend pas d'un calcul encore en cours.
    const passees = eviterPasses ? await exclusionsDepuisEmpreintes(participants, passes) : []
    const resultat = tirer(participants, [...exclusions, ...passees], hasardCrypto)
    if (!resultat.ok) return
    setEnCours(true)
    setErreurChiffrement(false)
    try {
      // Liens chiffrés tout de suite : le partage au clic reste synchrone (exigé par Safari).
      const paires = await Promise.all(
        resultat.paires.map(async (paire) => ({
          ...paire,
          lien: adresseLien(await chiffrerMission({ ...paire, ...evenement }), textes.langue),
        })),
      )
      modifier({ tirage: { paires, envoyes: [], vus: [], soiree: false } })
    } catch {
      setErreurChiffrement(true)
    } finally {
      setEnCours(false)
    }
  }

  const refaireTirage = () => {
    const ok = window.confirm(t.confirmerRefaire)
    if (ok) modifier({ tirage: null })
  }

  const garder = async () => {
    const texte = await creerFichier(groupe, new Date())
    const adresse = URL.createObjectURL(new Blob([texte], { type: 'application/json' }))
    const lien = document.createElement('a')
    lien.href = adresse
    lien.download = `secret-santa-${new Date().getFullYear()}.json`
    lien.click()
    setTimeout(() => URL.revokeObjectURL(adresse), 1000)
  }

  const reprendre = async (fichier: File) => {
    const lecture = lireFichier(await fichier.text())
    if (!lecture.ok) {
      setErreurFichier(lecture.raison === 'version' ? t.fichierVersion : t.fichierIllisible)
      return
    }
    if (!estVide(groupe) && !window.confirm(t.confirmerRemplacer)) return
    setErreurFichier(null)
    setGroupe(lecture.groupe)
  }

  const effacer = () => {
    const ok = window.confirm(t.confirmerEffacer)
    if (!ok) return
    effacerGroupe(localStorage)
    setGroupe(GROUPE_VIDE)
    setNom('')
    setDoublon(null)
    setErreurChiffrement(false)
  }

  if (tirage?.soiree) {
    return (
      <ModeSoiree
        tirage={tirage}
        evenement={evenement}
        onChange={(suite) => modifier({ tirage: suite })}
        onQuitter={() => modifier({ tirage: { ...tirage, soiree: false } })}
      />
    )
  }

  const piedDeGroupe = (
    <>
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
        <Resultats
          tirage={tirage}
          onChange={(suite) => modifier({ tirage: suite })}
          onRefaire={refaireTirage}
          onSoiree={() => modifier({ tirage: { ...tirage, soiree: true } })}
          onGarder={() => void garder()}
        />
        {piedDeGroupe}
      </>
    )
  }

  return (
    <>
      <h1>{t.titre}</h1>
      <p className="chapo">{t.chapo}</p>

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
              {eviterPasses && (
                <p className="aide">
                  {t.eviterAide(
                    exclusionsPassees.length,
                    passes.map((p) => p.date.slice(0, 4)),
                  )}
                </p>
              )}
            </div>
          )}

          {participants.length > 1 && (
            <div className="zone-tirage">
              {erreurChiffrement && (
                <p className="message-erreur" role="alert">
                  {t.navigateurSansChiffrement}
                </p>
              )}
              {echec && (
                <p className="message-erreur" role="alert">
                  {messageEchec(echec, textes)}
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

      {piedDeGroupe}
    </>
  )
}
