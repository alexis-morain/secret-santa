import { useEffect, useState } from 'react'
import type { Evenement } from '../../domain/evenement'
import { tirer, verifierFaisable } from '../../domain/tirage'
import { retirerExclusionsDe } from '../../domain/exclusions'
import { ajouterParticipant } from '../../domain/noms'
import { Exclusions } from './Exclusions'
import { Resultats } from './Resultats'
import { ModeSoiree } from '../soiree/ModeSoiree'
import { hasardCrypto } from '../../domain/hasard'
import { messageEchec } from './messages'
import { chiffrerMission } from '../../crypto/lienChiffre'
import { adresseLien } from '../commun/adresses'
import { PiedDePage } from '../commun/PiedDePage'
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
  const [groupe, setGroupe] = useState<Groupe>(() => chargerGroupe(localStorage))
  const { evenement, participants, exclusions, tirage } = groupe
  const [nom, setNom] = useState('')
  const [doublon, setDoublon] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreurChiffrement, setErreurChiffrement] = useState(false)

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

  // Vérifié à chaque changement : on sait que le tirage est impossible avant de cliquer.
  const echec = participants.length >= 2 ? verifierFaisable(participants, exclusions) : null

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
    const resultat = tirer(participants, exclusions, hasardCrypto)
    if (!resultat.ok) return
    setEnCours(true)
    setErreurChiffrement(false)
    try {
      // Liens chiffrés tout de suite : le partage au clic reste synchrone (exigé par Safari).
      const paires = await Promise.all(
        resultat.paires.map(async (paire) => ({
          ...paire,
          lien: adresseLien(await chiffrerMission({ ...paire, ...evenement })),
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
    const ok = window.confirm(
      'Refaire le tirage ? Les liens déjà envoyés montreront encore l’ancienne cible : il faudra renvoyer les nouveaux à tout le monde, et le suivi des envois repart à zéro.',
    )
    if (ok) modifier({ tirage: null })
  }

  const effacer = () => {
    const ok = window.confirm(
      'Effacer ce groupe de ce navigateur ? Participants, exclusions, tirage et liens seront supprimés.',
    )
    if (!ok) return
    effacerGroupe(localStorage)
    setGroupe(GROUPE_VIDE)
    setNom('')
    setDoublon(null)
    setErreurChiffrement(false)
  }

  if (tirage?.soiree) {
    return (
      <div className="card">
        <ModeSoiree
          tirage={tirage}
          evenement={evenement}
          onChange={(suite) => modifier({ tirage: suite })}
          onQuitter={() => modifier({ tirage: { ...tirage, soiree: false } })}
        />
      </div>
    )
  }

  return (
    <div className="card">
      <h1>
        <span className="emoji" aria-hidden="true">
          🎅
        </span>{' '}
        Organise ton Secret Santa
      </h1>

      {!tirage ? (
        <>
          {/* BLOC 1 : Détails de l’événement */}
          <div className="section-block">
            <h2>
              <span className="emoji" aria-hidden="true">
                📅
              </span>{' '}
              Détails de l’événement
            </h2>

            {/* CHAMP DATE STABLE (Input natif) */}
            <div style={{ width: '100%', marginBottom: '20px', textAlign: 'left' }}>
              <label
                htmlFor="date-evenement"
                style={{
                  color: '#636e72',
                  fontSize: '0.9rem',
                  fontWeight: '600',
                  marginLeft: '15px',
                  marginBottom: '5px',
                  display: 'block',
                }}
              >
                Date de l’événement&nbsp;:
              </label>
              <input
                id="date-evenement"
                type="date"
                lang="fr-FR"
                value={evenement.date}
                onChange={(e) => modifierEvenement('date', e.target.value)}
                className="input-field"
                style={{ marginBottom: '0' }}
              />
            </div>

            <input
              type="text"
              placeholder="Lieu (ex. : chez Maman)"
              aria-label="Lieu"
              value={evenement.lieu}
              onChange={(e) => modifierEvenement('lieu', e.target.value)}
              className="input-field"
            />
            <input
              type="text"
              placeholder="Budget (ex. : 10 €)"
              aria-label="Budget"
              value={evenement.budget}
              onChange={(e) => modifierEvenement('budget', e.target.value)}
              className="input-field"
            />

            <textarea
              placeholder="Notes supplémentaires"
              aria-label="Notes"
              value={evenement.notes}
              onChange={(e) => modifierEvenement('notes', e.target.value)}
              className="input-field"
            />
          </div>

          {/* BLOC 2 : Participants */}
          <div className="section-block participants-section">
            <h2>
              <span className="emoji" aria-hidden="true">
                👥
              </span>{' '}
              Participants ({participants.length})
            </h2>

            <div className="input-group">
              <input
                type="text"
                placeholder="Nom du participant"
                aria-label="Nom du participant"
                value={nom}
                maxLength={40}
                onChange={(e) => {
                  setNom(e.target.value)
                  setDoublon(null)
                }}
                onKeyDown={(e) => e.key === 'Enter' && ajouterSaisie()}
              />
              <button onClick={ajouterSaisie}>Ajouter</button>
            </div>
            {doublon && (
              <p className="message-erreur" role="alert">
                «&nbsp;{doublon}&nbsp;» est déjà dans la liste.
              </p>
            )}

            <ul>
              {participants.map((p) => (
                <li key={p}>
                  {p}
                  <button
                    className="btn-remove"
                    aria-label={`Retirer ${p}`}
                    onClick={() => supprimerParticipant(p)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <Exclusions
            participants={participants}
            exclusions={exclusions}
            onChange={(liste) => modifier({ exclusions: liste })}
          />

          {/* BLOC 3 : Bouton Lancer */}
          <div className="section-block" style={{ border: 'none' }}>
            {erreurChiffrement && (
              <p className="message-erreur" role="alert">
                Ce navigateur ne sait pas chiffrer les liens. Ouvre la page dans un navigateur
                récent (Safari, Chrome, Firefox).
              </p>
            )}
            {echec && (
              <p className="message-erreur" role="alert">
                {messageEchec(echec)}
              </p>
            )}
            {participants.length > 1 && (
              <button
                className="btn-lancer"
                onClick={() => void lancerTirage()}
                disabled={echec !== null || enCours}
              >
                <span className="emoji" aria-hidden="true">
                  🎲
                </span>{' '}
                Lancer le tirage !
              </button>
            )}
          </div>
        </>
      ) : (
        <Resultats
          tirage={tirage}
          onChange={(suite) => modifier({ tirage: suite })}
          onRefaire={refaireTirage}
          onSoiree={() => modifier({ tirage: { ...tirage, soiree: true } })}
        />
      )}

      {stockageRefuse && (
        <p className="message-erreur" role="status">
          Ce navigateur ne garde pas ce groupe (navigation privée ?) : garde la page ouverte jusqu’à
          ce que tous les liens soient envoyés.
        </p>
      )}

      {(!estVide(groupe) || nom !== '') && (
        <button className="btn-reset btn-effacer" onClick={effacer}>
          Effacer ce groupe
        </button>
      )}

      <PiedDePage />
    </div>
  )
}
