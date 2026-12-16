import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { Mission } from '../../domain/evenement'
import { decoderBase64 } from '../../crypto/lienBase64'
import { dechiffrerMission, dechiffrerMissionCourte } from '../../crypto/lienChiffre'
import { useTirages } from '../commun/contexteTirages'
import { ErreurTirages, type ClientTirages } from '../commun/tirages'
import { InfosEvenement } from '../commun/InfosEvenement'
import { Envie } from '../commun/Envie'
import type { Lien } from '../commun/adresses'
import { cheminLangue } from '../../i18n/langue'
import { Bouton, Papier, Planche } from '../commun/ui'
import { images } from '../commun/images'
import { PapierRevele } from '../commun/PapierRevele'
import { PiedDePage } from '../commun/PiedDePage'
import { useTextes } from '../../i18n/contexte'

type Chargement = Mission | 'illisible' | 'navigateur' | 'injoignable' | 'expire'

async function chargerMission(lien: Lien, tirages: ClientTirages): Promise<Chargement> {
  if (lien.type === 'ancien') return decoderBase64(lien.code) ?? 'illisible'
  if (!crypto?.subtle) return 'navigateur'
  if (lien.type === 'court') {
    // Le serveur ne reçoit que l'id et le rang : la clé reste ici, déchiffrement dans le navigateur.
    let donnees: string
    try {
      donnees = await tirages.lire(lien.id, lien.rang)
    } catch (e) {
      return e instanceof ErreurTirages && e.code === 'introuvable' ? 'expire' : 'injoignable'
    }
    return (await dechiffrerMissionCourte(lien.cle, donnees)) ?? 'illisible'
  }
  return (await dechiffrerMission(lien.fragment)) ?? 'illisible'
}

export function Revelation({ lien }: { lien: Lien }) {
  const { revelation: t, langue, accueil } = useTextes()
  const tirages = useTirages()
  // Nouvel essai quand le serveur n'a pas répondu.
  const [essai, setEssai] = useState(0)
  // undefined : déchiffrement en cours.
  const [chargement, setChargement] = useState<Chargement | undefined>(undefined)
  const [ouvert, setOuvert] = useState(false)

  useEffect(() => {
    let actif = true
    chargerMission(lien, tirages)
      .catch((): Chargement => 'illisible')
      .then((resultat) => {
        if (actif) setChargement(resultat)
      })
    return () => {
      actif = false
    }
  }, [lien, tirages, essai])

  const cadre = (contenu: ReactNode, avecImage = false) => (
    <>
      <main className="cadre vue">
        <div className={avecImage ? 'lien' : undefined}>
          {contenu}
          {avecImage && (
            <Planche className="entree" image={images.carteAnge} alt={accueil.imageAnge} />
          )}
        </div>
      </main>
      <PiedDePage />
    </>
  )

  if (chargement === undefined) {
    return cadre(
      <div className="revelation">
        <h1>{t.ouverture}</h1>
      </div>,
    )
  }
  if (chargement === 'illisible') {
    return cadre(
      <div className="revelation">
        <h1>{t.illisibleTitre}</h1>
        <p className="chapo">{t.illisible}</p>
      </div>,
    )
  }
  if (chargement === 'injoignable') {
    return cadre(
      <div className="revelation">
        <h1>{t.injoignableTitre}</h1>
        <p className="chapo">{t.injoignable}</p>
        <Bouton
          variante="principal"
          onClick={() => {
            setChargement(undefined)
            setEssai((n) => n + 1)
          }}
        >
          {t.reessayer}
        </Bouton>
      </div>,
    )
  }
  if (chargement === 'expire') {
    return cadre(
      <div className="revelation">
        <h1>{t.expireTitre}</h1>
        <p className="chapo">{t.expire}</p>
      </div>,
    )
  }
  if (chargement === 'navigateur') {
    return cadre(
      <div className="revelation">
        <h1>{t.navigateurTitre}</h1>
        <p className="chapo">{t.navigateur}</p>
      </div>,
    )
  }
  const data = chargement

  if (!ouvert) {
    return cadre(
      <div className="revelation">
        <h1 className="entree">{t.titre}</h1>
        <p className="chapo entree" style={{ '--rang': 1 } as CSSProperties}>
          {t.chapo}
        </p>
        {data.de && (
          <p className="pour-qui entree" style={{ '--rang': 2 } as CSSProperties}>
            {t.pourQui(data.de)}
          </p>
        )}
        <Papier
          className="papier-plie entree"
          style={{ '--rang': 3 } as CSSProperties}
          aria-hidden="true"
        >
          <span className="prenom">{data.de ? t.surLePapier(data.de) : 'Secret Santa'}</span>
        </Papier>
        <Bouton variante="principal" onClick={() => setOuvert(true)}>
          {t.deplier}
        </Bouton>
      </div>,
      true,
    )
  }

  return cadre(
    <div className="revelation">
      <h1>{t.tuOffres}</h1>
      {data.changee && <p className="aide revelation-change">{t.changee}</p>}
      <PapierRevele>
        <div className="nom-cible">{data.pour}</div>
      </PapierRevele>
      <Envie texte={data.envie} />
      <InfosEvenement evenement={data} />
      <p className="secret">{t.secret}</p>
      <Bouton variante="discret" href={cheminLangue(langue)}>
        {t.organiser}
      </Bouton>
    </div>,
    true,
  )
}
