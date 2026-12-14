import { useEffect, useRef, useState } from 'react'
import { useTextesGroupe } from '../groupe/textesGroupe'
import { Bouton } from './ui'
import { useVerificateur } from './contexteVerificateur'

/**
 * Le widget anti-robot d'un formulaire. `onJeton(jeton)` dès qu'il est valide, `onJeton(null)` quand
 * il expire ou échoue. Un jeton ne sert qu'une fois : le parent change `essai` après chaque envoi
 * pour qu'un widget neuf reparte. Le script Cloudflare n'est chargé qu'ici, à l'affichage du formulaire.
 */
export function Verification({
  onJeton,
  essai = 0,
}: {
  onJeton: (jeton: string | null) => void
  essai?: number
}) {
  const t = useTextesGroupe().groupe
  const verificateur = useVerificateur()
  const conteneur = useRef<HTMLDivElement>(null)
  const [relance, setRelance] = useState(0)
  const [expirations, setExpirations] = useState(0)
  // Le résultat est celui d'un widget précis : un widget neuf repart de « en cours ».
  const generation = `${essai}-${relance}-${expirations}`
  const [resultat, setResultat] = useState<{ generation: string; valeur: 'fait' | 'echec' } | null>(
    null,
  )
  const etat = resultat?.generation === generation ? resultat.valeur : 'attente'
  const surJeton = useRef(onJeton)
  useEffect(() => {
    surJeton.current = onJeton
  })

  useEffect(() => {
    const el = conteneur.current
    if (!el) return
    return verificateur.monter(el, {
      jeton: (valeur) => {
        setResultat({ generation, valeur: 'fait' })
        surJeton.current(valeur)
      },
      expire: () => {
        surJeton.current(null)
        setExpirations((n) => n + 1)
      },
      echec: () => {
        setResultat({ generation, valeur: 'echec' })
        surJeton.current(null)
      },
    })
  }, [verificateur, generation])

  return (
    <div className="verification">
      <div ref={conteneur} />
      {etat === 'attente' && <p className="aide">{t.verificationEnCours}</p>}
      {etat === 'fait' && <p className="aide">{t.verificationFaite}</p>}
      {etat === 'echec' && (
        <>
          <p className="message-erreur" role="alert">
            {t.verificationEchec}
          </p>
          <Bouton variante="discret" type="button" onClick={() => setRelance((n) => n + 1)}>
            {t.verificationReessayer}
          </Bouton>
        </>
      )}
    </div>
  )
}
