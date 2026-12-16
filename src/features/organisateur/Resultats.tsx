import { useState, type CSSProperties } from 'react'
import type { PaireLien, TirageFait } from './groupe'
import { Retardataire, type Ajouter } from './FormulaireRetardataire'
import { lienMail, lienSms, lienWhatsApp, messagePartage } from './partage'
import { Bouton, Papier, Planche, Revele } from '../commun/ui'
import { images } from '../commun/images'
import { useTextes } from '../../i18n/contexte'

interface Props {
  tirage: TirageFait
  onChange: (tirage: TirageFait) => void
  onRefaire: () => void
  onSoiree: () => void
  onGarder: () => void
  /** Quelqu'un arrive après le tirage : à l'appelant de changer le groupe, ou de dire pourquoi pas. */
  onAjouter: Ajouter
}

export function Resultats({ tirage, onChange, onRefaire, onSoiree, onGarder, onAjouter }: Props) {
  const textes = useTextes()
  const t = textes.resultats
  // Retour du bouton « Copier » : copié, ou lien à copier à la main.
  const [copie, setCopie] = useState<{ de: string; ok: boolean } | null>(null)
  const partageNatif = typeof navigator.share === 'function'
  const changes = tirage.changes ?? []
  // Le message d'une cible changée dit de rouvrir le lien, pas de l'ouvrir pour la première fois.
  const messageDe = (paire: PaireLien) =>
    changes.includes(paire.de)
      ? textes.partage.messageChange(paire.de, paire.lien)
      : messagePartage(paire.de, paire.lien, textes)

  const marquer = (de: string, envoye: boolean) => {
    const autres = tirage.envoyes.filter((nom) => nom !== de)
    onChange({ ...tirage, envoyes: envoye ? [...autres, de] : autres })
  }

  const partager = async (paire: PaireLien) => {
    try {
      await navigator.share({
        title: textes.partage.titre,
        text: messageDe(paire),
      })
      marquer(paire.de, true)
    } catch {
      // Partage annulé : rien n'est parti.
    }
  }

  const copier = async (paire: PaireLien) => {
    try {
      await navigator.clipboard.writeText(paire.lien)
      setCopie({ de: paire.de, ok: true })
    } catch {
      setCopie({ de: paire.de, ok: false })
    }
  }

  return (
    <>
      <h1>{t.titre}</h1>
      <p className="chapo">{t.chapo}</p>
      {tirage.repli && (
        <p className="aide" role="status">
          {tirage.repli === 'refuse' ? t.repliRefuse : t.repliInjoignable}
        </p>
      )}
      <p className="compteur" aria-live="polite">
        {t.compteur(tirage.envoyes.length, tirage.paires.length)}
      </p>

      <div className="liste-partages">
        {tirage.paires.map((paire, rang) => {
          const message = messageDe(paire)
          const envoye = tirage.envoyes.includes(paire.de)
          const aPrevenir = changes.includes(paire.de) && !envoye
          const canaux = [
            { nom: 'WhatsApp', href: lienWhatsApp(message), nouvelOnglet: true },
            { nom: 'SMS', href: lienSms(message), nouvelOnglet: false },
            { nom: t.mail, href: lienMail(message, textes), nouvelOnglet: false },
          ]
          return (
            <Papier
              key={paire.de}
              role="group"
              aria-label={paire.de}
              className={envoye ? 'carte-partage envoye' : 'carte-partage'}
              style={{ '--rang': Math.min(rang, 7) } as CSSProperties}
            >
              <div className="carte-partage-tete">
                <span className="prenom carte-partage-nom">{paire.de}</span>
                {aPrevenir && <span className="badge-change">{t.changeeBadge}</span>}
                <label className="coche-envoye">
                  <input
                    type="checkbox"
                    checked={envoye}
                    onChange={(e) => marquer(paire.de, e.target.checked)}
                  />
                  {t.envoye}
                </label>
              </div>
              <div className="actions-partage">
                {partageNatif && (
                  <Bouton
                    variante="secondaire"
                    className="premier"
                    onClick={() => void partager(paire)}
                  >
                    {t.partager}
                  </Bouton>
                )}
                {canaux.map((canal) => (
                  <Bouton
                    key={canal.nom}
                    variante="secondaire"
                    href={canal.href}
                    {...(canal.nouvelOnglet && { target: '_blank', rel: 'noopener noreferrer' })}
                  >
                    {canal.nom}
                  </Bouton>
                ))}
                <Bouton variante="secondaire" onClick={() => void copier(paire)}>
                  {t.copier}
                </Bouton>
              </div>
              <p className="retour-copie" role="status">
                {copie?.de === paire.de && copie.ok ? t.copie : ''}
              </p>
              {copie?.de === paire.de && !copie.ok && (
                <label className="retour-copie">
                  {t.copieImpossible}
                  <input readOnly value={paire.lien} onFocus={(e) => e.target.select()} />
                </label>
              )}
            </Papier>
          )
        })}
      </div>

      <Retardataire tirage={tirage} onAjouter={onAjouter} />

      <div className="soiree-bloc">
        <div className="bloc-soiree">
          <h2>{t.memePiece}</h2>
          <p className="aide">{t.memePieceAide}</p>
          <Bouton variante="principal" onClick={onSoiree}>
            {t.soiree}
          </Bouton>
        </div>
        <Revele className="soiree-visuel" rang={1}>
          <Planche image={images.lithographieLautrec} alt={textes.accueil.imageLautrec} />
        </Revele>
      </div>

      <div className="bloc-soiree">
        <h2>{t.anProchain}</h2>
        <p className="aide">{t.garderAide}</p>
        <Bouton variante="secondaire" onClick={onGarder}>
          {t.garder}
        </Bouton>
      </div>

      <div className="pied-actions">
        <Bouton variante="discret" onClick={onRefaire}>
          {t.refaire}
        </Bouton>
      </div>
    </>
  )
}
