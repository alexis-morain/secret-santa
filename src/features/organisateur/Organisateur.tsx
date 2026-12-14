import { useState } from 'react'
import { tirer, verifierFaisable, type Exclusion, type Paire } from '../../domain/tirage'
import { retirerExclusionsDe } from '../../domain/exclusions'
import { Exclusions } from './Exclusions'
import { hasardCrypto } from '../../domain/hasard'
import { messageEchec } from './messages'
import { chiffrerMission } from '../../crypto/lienChiffre'
import { adresseLien } from '../commun/adresses'
import { PiedDePage } from '../commun/PiedDePage'

export function Organisateur() {
  const [date, setDate] = useState('')
  const [budget, setBudget] = useState('')
  const [lieu, setLieu] = useState('')
  const [notes, setNotes] = useState('')

  const [nom, setNom] = useState('')
  const [participants, setParticipants] = useState<string[]>([])
  const [exclusions, setExclusions] = useState<Exclusion[]>([])
  /** Chaque paire avec le lien chiffré de son donneur, prêt à partager. */
  const [resultats, setResultats] = useState<(Paire & { lien: string })[] | null>(null)

  const [enCours, setEnCours] = useState(false)
  const [erreurChiffrement, setErreurChiffrement] = useState(false)

  // Vérifié à chaque changement : on sait que le tirage est impossible avant de cliquer.
  const echec = participants.length >= 2 ? verifierFaisable(participants, exclusions) : null

  const ajouterParticipant = () => {
    if (nom !== '' && !participants.includes(nom)) {
      setParticipants([...participants, nom])
      setNom('')
    }
  }

  const supprimerParticipant = (indexToDelete: number) => {
    const nomRetire = participants[indexToDelete]
    setParticipants(participants.filter((_, index) => index !== indexToDelete))
    if (nomRetire !== undefined) setExclusions(retirerExclusionsDe(exclusions, nomRetire))
  }

  const lancerTirage = async () => {
    if (enCours) return
    const resultat = tirer(participants, exclusions, hasardCrypto)
    if (!resultat.ok) return
    setEnCours(true)
    setErreurChiffrement(false)
    try {
      // Liens chiffrés tout de suite : le partage au clic reste synchrone (exigé par Safari).
      const avecLiens = await Promise.all(
        resultat.paires.map(async (paire) => ({
          ...paire,
          lien: adresseLien(await chiffrerMission({ ...paire, date, lieu, budget, notes })),
        })),
      )
      setResultats(avecLiens)
    } catch {
      setErreurChiffrement(true)
    } finally {
      setEnCours(false)
    }
  }

  const partager = async (paire: Paire & { lien: string }) => {
    const url = paire.lien
    const message = `🎅 Ho ho ho ${paire.de} !\n\nTa mission Secret Santa t'attend ici :\n${url}`

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Secret Santa', text: message })
      } catch {
        console.log('Partage annulé')
      }
    } else {
      try {
        await navigator.clipboard.writeText(url)
        alert('Lien copié ! Tu peux le coller à ' + paire.de)
      } catch {
        window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank')
      }
    }
  }

  return (
    <div className="card">
      <h1>
        <span className="emoji">🎅</span> Organise ton Secret Santa
      </h1>

      {!resultats ? (
        <>
          {/* BLOC 1 : Détails de l'événement */}
          <div className="section-block">
            <h3>
              <span className="emoji">📅</span> Détails de l'événement
            </h3>

            {/* CHAMP DATE STABLE (Input natif) */}
            <div style={{ width: '100%', marginBottom: '20px', textAlign: 'left' }}>
              <label
                style={{
                  color: '#636e72',
                  fontSize: '0.9rem',
                  fontWeight: '600',
                  marginLeft: '15px',
                  marginBottom: '5px',
                  display: 'block',
                }}
              >
                Date de l'événement :
              </label>
              <input
                type="date"
                lang="fr-FR"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-field"
                style={{ marginBottom: '0' }}
              />
            </div>

            <input
              type="text"
              placeholder="Lieu (ex: Chez Maman)"
              value={lieu}
              onChange={(e) => setLieu(e.target.value)}
              className="input-field"
            />
            <input
              type="text"
              placeholder="Budget (ex: 10€)"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="input-field"
            />

            <textarea
              placeholder="Notes supplémentaires"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
            />
          </div>

          {/* BLOC 2 : Participants */}
          <div className="section-block participants-section">
            <h3>
              <span className="emoji">👥</span> Participants ({participants.length})
            </h3>

            <div className="input-group">
              <input
                type="text"
                placeholder="Nom du participant"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && ajouterParticipant()}
              />
              <button onClick={ajouterParticipant}>Ajouter</button>
            </div>

            <ul>
              {participants.map((p, i) => (
                <li key={p}>
                  {p}
                  {/* Bouton croix rouge */}
                  <button className="btn-remove" onClick={() => supprimerParticipant(i)}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <Exclusions
            participants={participants}
            exclusions={exclusions}
            onChange={setExclusions}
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
                <span className="emoji">🎲</span> Lancer le tirage !
              </button>
            )}
          </div>
        </>
      ) : (
        /* BLOC 4 : Résultats et Partage */
        <div className="resultats-section">
          <h2>
            <span className="emoji">🎁</span> Tirage prêt !
          </h2>
          <div className="liste-boutons">
            {resultats.map((paire, index) => (
              <button key={index} className="btn-share" onClick={() => partager(paire)}>
                <span className="emoji">📤</span> {paire.de} : lui partager son lien secret
              </button>
            ))}
          </div>
          <button className="btn-reset" onClick={() => setResultats(null)}>
            🔄 Recommencer
          </button>
        </div>
      )}

      <PiedDePage />
    </div>
  )
}
