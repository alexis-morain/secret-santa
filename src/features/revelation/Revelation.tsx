import { useEffect, useState } from 'react'
import type { Mission } from '../../domain/evenement'
import { decoderBase64 } from '../../crypto/lienBase64'
import { dechiffrerMission } from '../../crypto/lienChiffre'
import { InfosEvenement } from '../commun/InfosEvenement'
import { Envie } from '../commun/Envie'
import type { Lien } from '../commun/adresses'
import { cheminLangue } from '../../i18n/langue'
import { Bouton, Papier } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'

type Chargement = Mission | 'illisible' | 'navigateur'

async function chargerMission(lien: Lien): Promise<Chargement> {
  if (lien.type === 'ancien') return decoderBase64(lien.code) ?? 'illisible'
  if (!crypto?.subtle) return 'navigateur'
  return (await dechiffrerMission(lien.fragment)) ?? 'illisible'
}

export function Revelation({ lien }: { lien: Lien }) {
  const { revelation: t, langue } = useTextes()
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
        <p>{t.ouverture}</p>
      </div>
    )
  }
  if (chargement === 'illisible') {
    return (
      <div className="revelation">
        <h1>{t.illisibleTitre}</h1>
        <p className="chapo">{t.illisible}</p>
      </div>
    )
  }
  if (chargement === 'navigateur') {
    return (
      <div className="revelation">
        <h1>{t.navigateurTitre}</h1>
        <p className="chapo">{t.navigateur}</p>
      </div>
    )
  }
  const data = chargement

  if (!ouvert) {
    return (
      <div className="revelation">
        <h1>{t.titre}</h1>
        <p className="chapo">{t.chapo}</p>
        {data.de && <p className="pour-qui">{t.pourQui(data.de)}</p>}
        <Papier className="papier-plie" aria-hidden="true">
          <span className="prenom">{data.de ? t.surLePapier(data.de) : 'Secret Santa'}</span>
        </Papier>
        <Bouton variante="principal" onClick={() => setOuvert(true)}>
          {t.deplier}
        </Bouton>
      </div>
    )
  }

  return (
    <div className="revelation">
      <h1>{t.tuOffres}</h1>
      <Papier className="papier-revele">
        <div className="nom-cible">{data.pour}</div>
      </Papier>
      <Envie texte={data.envie} />
      <InfosEvenement evenement={data} />
      <p className="secret">{t.secret}</p>
      <Bouton variante="discret" href={cheminLangue(langue)}>
        {t.organiser}
      </Bouton>
    </div>
  )
}
