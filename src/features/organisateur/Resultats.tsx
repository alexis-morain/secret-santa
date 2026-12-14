import { useState } from 'react'
import type { PaireLien, TirageFait } from './groupe'
import { lienMail, lienSms, lienWhatsApp, messagePartage } from './partage'

interface Props {
  tirage: TirageFait
  onChange: (tirage: TirageFait) => void
  onRefaire: () => void
}

function compteur(envoyes: number, total: number): string {
  const pluriel = envoyes > 1 ? 's' : ''
  return `${envoyes} lien${pluriel} envoyé${pluriel} sur ${total}`
}

export function Resultats({ tirage, onChange, onRefaire }: Props) {
  // Retour du bouton « Copier » : copié, ou lien à copier à la main.
  const [copie, setCopie] = useState<{ de: string; ok: boolean } | null>(null)
  const partageNatif = typeof navigator.share === 'function'

  const marquer = (de: string, envoye: boolean) => {
    const autres = tirage.envoyes.filter((nom) => nom !== de)
    onChange({ ...tirage, envoyes: envoye ? [...autres, de] : autres })
  }

  const partager = async (paire: PaireLien) => {
    try {
      await navigator.share({ title: 'Secret Santa', text: messagePartage(paire.de, paire.lien) })
      marquer(paire.de, true)
    } catch {
      // Partage annulé : rien n'est parti.
    }
  }

  const copier = async (paire: PaireLien) => {
    try {
      await navigator.clipboard.writeText(paire.lien)
      setCopie({ de: paire.de, ok: true })
      marquer(paire.de, true)
    } catch {
      setCopie({ de: paire.de, ok: false })
    }
  }

  return (
    <div className="resultats-section">
      <h2>
        <span className="emoji">🎁</span> Tirage prêt !
      </h2>
      <p className="aide">
        Envoie à chacun son lien : il ne montre que sa cible à lui. Le tirage reste dans ce
        navigateur jusqu’à ce que tu l’effaces.
      </p>
      <p className="compteur-envois" aria-live="polite">
        {compteur(tirage.envoyes.length, tirage.paires.length)}
      </p>

      <div className="liste-partages">
        {tirage.paires.map((paire) => {
          const message = messagePartage(paire.de, paire.lien)
          const envoye = tirage.envoyes.includes(paire.de)
          const idTitre = `partage-${paire.de}`
          return (
            <div
              key={paire.de}
              role="group"
              aria-labelledby={idTitre}
              className={envoye ? 'carte-partage envoye' : 'carte-partage'}
            >
              <div className="carte-partage-tete">
                <span id={idTitre} className="carte-partage-nom">
                  {paire.de}
                </span>
                <label className="coche-envoye">
                  <input
                    type="checkbox"
                    checked={envoye}
                    onChange={(e) => marquer(paire.de, e.target.checked)}
                  />
                  Envoyé
                </label>
              </div>
              <div className="actions-partage">
                {partageNatif && (
                  <button
                    className="btn-mini btn-mini-principal"
                    onClick={() => void partager(paire)}
                  >
                    Partager
                  </button>
                )}
                <a
                  className="btn-mini"
                  href={lienWhatsApp(message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => marquer(paire.de, true)}
                >
                  WhatsApp
                </a>
                <a
                  className="btn-mini"
                  href={lienSms(message)}
                  onClick={() => marquer(paire.de, true)}
                >
                  SMS
                </a>
                <a
                  className="btn-mini"
                  href={lienMail(message)}
                  onClick={() => marquer(paire.de, true)}
                >
                  Mail
                </a>
                <button className="btn-mini" onClick={() => void copier(paire)}>
                  Copier le lien
                </button>
              </div>
              {copie?.de === paire.de &&
                (copie.ok ? (
                  <p className="retour-copie" role="status">
                    Lien copié
                  </p>
                ) : (
                  <label className="retour-copie">
                    Copie impossible, sélectionne le lien :
                    <input className="input-field" readOnly value={paire.lien} />
                  </label>
                ))}
            </div>
          )
        })}
      </div>

      <button className="btn-reset" onClick={onRefaire}>
        🔄 Refaire le tirage
      </button>
    </div>
  )
}
