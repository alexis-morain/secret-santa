import { useEffect, useState } from 'react'
import type { Mission } from '../../domain/evenement'
import { decoderBase64 } from '../../crypto/lienBase64'
import { dechiffrerMission } from '../../crypto/lienChiffre'
import { formaterDateFr } from '../../i18n/dates'
import { PiedDePage } from '../commun/PiedDePage'
import { adresseAccueil, type Lien } from '../commun/adresses'

type Chargement = Mission | 'illisible' | 'navigateur'

async function chargerMission(lien: Lien): Promise<Chargement> {
  if (lien.type === 'ancien') return decoderBase64(lien.code) ?? 'illisible'
  if (!crypto?.subtle) return 'navigateur'
  return (await dechiffrerMission(lien.fragment)) ?? 'illisible'
}

export function Revelation({ lien }: { lien: Lien }) {
  // undefined : déchiffrement en cours.
  const [chargement, setChargement] = useState<Chargement | undefined>(undefined)
  const [ouvert, setOuvert] = useState(false)

  useEffect(() => {
    let actif = true
    chargerMission(lien)
      .catch((): Chargement => 'illisible')
      .then((resultat) => {
        if (actif) setChargement(resultat)
      })
    return () => {
      actif = false
    }
  }, [lien])

  const allerAccueil = () => {
    window.location.href = adresseAccueil()
  }

  if (chargement === undefined) return <div className="card">Ouverture du lien…</div>
  if (chargement === 'illisible') return <div className="card">❌ Lien invalide ou cassé.</div>
  if (chargement === 'navigateur') {
    return (
      <div className="card">
        Ce navigateur ne sait pas ouvrir ce lien. Ouvre-le dans un navigateur récent (Safari,
        Chrome, Firefox).
      </div>
    )
  }
  const data = chargement

  // CADEAU FERMÉ
  if (!ouvert) {
    return (
      <div className="card reveal-card-closed">
        <h1>
          <span className="emoji">🎄</span> Tu as reçu une mission !
        </h1>
        <p style={{ fontSize: '1.2rem', marginBottom: '30px' }}>
          Quelqu'un t'a désigné pour le Secret Santa...
        </p>
        {data.de && (
          <p className="pour-qui">
            Ce lien est pour {data.de}. Si ce n’est pas toi, ne l’ouvre pas.
          </p>
        )}

        <button className="btn-cadeau" onClick={() => setOuvert(true)}>
          <span className="emoji">🎁</span> OUVRIR VITE ! <span className="emoji">🎁</span>
        </button>

        <PiedDePage />
      </div>
    )
  }

  // CADEAU OUVERT
  return (
    <div className="card reveal-card-open">
      <h3 className="reveal-subtitle">
        <span className="emoji">🎅</span> Ta cible est...
      </h3>

      <div className="nom-cible">{data.pour}</div>

      <div className="infos-event">
        <p>
          <strong>
            <span className="emoji">📅</span> Date :
          </strong>{' '}
          {formaterDateFr(data.date)}
        </p>
        <p>
          <strong>
            <span className="emoji">📍</span> Lieu :
          </strong>{' '}
          {data.lieu || 'Surprise'}
        </p>
        <p>
          <strong>
            <span className="emoji">💰</span> Budget :
          </strong>{' '}
          {data.budget || 'Libre'}
        </p>

        {data.notes && (
          <div style={{ marginTop: '20px', borderTop: '1px dashed #ccc', paddingTop: '10px' }}>
            <p>
              <strong>
                <span className="emoji">📝</span> Notes :
              </strong>
            </p>
            <p style={{ fontStyle: 'italic', whiteSpace: 'pre-line' }}>{data.notes}</p>
          </div>
        )}
      </div>

      <p className="footer-note">
        Chut... c'est un secret ! <span className="emoji">🤫</span>
      </p>

      {/* --- NOUVEAU BOUTON ICI --- */}
      <button className="btn-create-own" onClick={allerAccueil}>
        <span className="emoji">✨</span> Organiser mon Secret Santa
      </button>

      <PiedDePage />
    </div>
  )
}
