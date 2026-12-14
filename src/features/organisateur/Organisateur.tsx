import { useEffect, useState } from 'react'
import type { Evenement } from '../../domain/evenement'
import { tirer, verifierFaisable } from '../../domain/tirage'
import { retirerExclusionsDe } from '../../domain/exclusions'
import { ajouterParticipant } from '../../domain/noms'
import { Exclusions } from './Exclusions'
import { Resultats } from './Resultats'
import { Bouton, Champ, Papier } from '../commun/ui'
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
          Ce navigateur ne garde pas ce groupe (navigation privée ?) : garde la page ouverte jusqu’à
          ce que tous les liens soient envoyés.
        </p>
      )}
      {(!estVide(groupe) || nom !== '') && (
        <div className="pied-actions">
          <Bouton variante="danger" onClick={effacer}>
            Effacer ce groupe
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
        />
        {piedDeGroupe}
      </>
    )
  }

  return (
    <>
      <h1>Prépare le tirage</h1>
      <p className="chapo">
        Écris les prénoms, ajoute les couples qui ne doivent pas se tirer, puis lance le tirage.
        Chacun reçoit un lien qui ne montre que sa cible.
      </p>

      <div className="organisateur">
        <section className="bloc" aria-labelledby="titre-echange">
          <h2 id="titre-echange">L’échange</h2>
          <Champ etiquette="Date">
            {(props) => (
              <input
                {...props}
                type="date"
                value={evenement.date}
                onChange={(e) => modifierEvenement('date', e.target.value)}
              />
            )}
          </Champ>
          <Champ etiquette="Lieu">
            {(props) => (
              <input
                {...props}
                type="text"
                placeholder="chez Maman"
                value={evenement.lieu}
                onChange={(e) => modifierEvenement('lieu', e.target.value)}
              />
            )}
          </Champ>
          <Champ etiquette="Budget">
            {(props) => (
              <input
                {...props}
                type="text"
                placeholder="20 €"
                value={evenement.budget}
                onChange={(e) => modifierEvenement('budget', e.target.value)}
              />
            )}
          </Champ>
          <Champ etiquette="Notes pour tout le monde">
            {(props) => (
              <textarea
                {...props}
                placeholder="Pas de chocolat, on ouvre les cadeaux après le dessert."
                value={evenement.notes}
                onChange={(e) => modifierEvenement('notes', e.target.value)}
              />
            )}
          </Champ>
        </section>

        <div>
          <section className="bloc" aria-labelledby="titre-participants">
            <h2 id="titre-participants">Participants ({participants.length})</h2>
            <Champ
              etiquette="Nom du participant"
              erreur={doublon && <>«&nbsp;{doublon}&nbsp;» est déjà dans la liste.</>}
            >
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
                    Ajouter
                  </Bouton>
                </div>
              )}
            </Champ>

            {participants.length === 0 ? (
              <p className="chapeau-vide">Le chapeau est vide. Ajoute au moins deux prénoms.</p>
            ) : (
              <ul className="chapeau">
                {participants.map((p) => (
                  <Papier as="li" key={p}>
                    <span className="prenom">{p}</span>
                    <button
                      className="retirer"
                      aria-label={`Retirer ${p}`}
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

          {participants.length > 1 && (
            <div className="zone-tirage">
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
              <Bouton
                variante="principal"
                onClick={() => void lancerTirage()}
                disabled={echec !== null || enCours}
              >
                Lancer le tirage
              </Bouton>
            </div>
          )}
        </div>
      </div>

      {piedDeGroupe}
    </>
  )
}
