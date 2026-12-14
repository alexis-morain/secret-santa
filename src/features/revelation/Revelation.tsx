import { useEffect, useState } from 'react'
import type { Mission } from '../../domain/evenement'
import { decoderBase64 } from '../../crypto/lienBase64'
import { dechiffrerMission } from '../../crypto/lienChiffre'
import { InfosEvenement } from '../commun/InfosEvenement'
import { adresseAccueil, type Lien } from '../commun/adresses'
import { Bouton, Papier } from '../commun/ui'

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

  if (chargement === undefined) {
    return (
      <div className="revelation">
        <p>Ouverture du lien…</p>
      </div>
    )
  }
  if (chargement === 'illisible') {
    return (
      <div className="revelation">
        <h1>Ce lien est illisible</h1>
        <p className="chapo">
          Il a sans doute été coupé en le copiant. Demande-le à nouveau à la personne qui organise.
        </p>
      </div>
    )
  }
  if (chargement === 'navigateur') {
    return (
      <div className="revelation">
        <h1>Ce navigateur ne sait pas ouvrir ce lien</h1>
        <p className="chapo">Ouvre-le dans un navigateur récent (Safari, Chrome, Firefox).</p>
      </div>
    )
  }
  const data = chargement

  if (!ouvert) {
    return (
      <div className="revelation">
        <h1>Ton papier est arrivé</h1>
        <p className="chapo">Le tirage est fait. Ce papier dit à qui tu offres un cadeau.</p>
        {data.de && (
          <p className="pour-qui">
            Ce lien est pour {data.de}. Si ce n’est pas toi, ne l’ouvre pas.
          </p>
        )}
        <Papier className="papier-plie" aria-hidden="true">
          <span className="prenom">{data.de ? `Pour ${data.de}` : 'Secret Santa'}</span>
        </Papier>
        <Bouton variante="principal" onClick={() => setOuvert(true)}>
          Déplier le papier
        </Bouton>
      </div>
    )
  }

  return (
    <div className="revelation">
      <h1>Tu offres un cadeau à</h1>
      <Papier className="papier-revele">
        <div className="nom-cible">{data.pour}</div>
      </Papier>
      <InfosEvenement evenement={data} />
      <p className="secret">Garde-le pour toi jusqu’au jour J.</p>
      <Bouton variante="discret" href={adresseAccueil()}>
        Organiser mon propre tirage
      </Bouton>
    </div>
  )
}
