import { useState } from 'react'
import type { PaireLien, TirageFait } from './groupe'
import { lienMail, lienSms, lienWhatsApp, messagePartage } from './partage'

interface Props {
  tirage: TirageFait
  onChange: (tirage: TirageFait) => void
  onRefaire: () => void
  onSoiree: () => void
}

function compteur(envoyes: number, total: number): string {
  const pluriel = envoyes > 1 ? 's' : ''
  return `${envoyes} lien${pluriel} envoyé${pluriel} sur ${total}`
}

export function Resultats({ tirage, onChange, onRefaire, onSoiree }: Props) {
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
    } catch {
      setCopie({ de: paire.de, ok: false })
    }
  }

  return (
    <div className="resultats-section">
      <h2>
        <span className="emoji" aria-hidden="true">
          🎁
        </span>{' '}
        Tirage prêt !
      </h2>
      <p className="aide">
        Envoie à chacun son lien : il ne montre que sa cible à lui. Coche « Envoyé » une fois le
        message parti. Sur ordinateur, « Copier le lien » marche partout. Le tirage reste dans ce
        navigateur jusqu’à ce que tu l’effaces.
      </p>
      <p className="compteur-envois" aria-live="polite">
        {compteur(tirage.envoyes.length, tirage.paires.length)}
      </p>

      <div className="liste-partages">
        {tirage.paires.map((paire) => {
          const message = messagePartage(paire.de, paire.lien)
          const envoye = tirage.envoyes.includes(paire.de)
          const canaux = [
            { nom: 'WhatsApp', href: lienWhatsApp(message), nouvelOnglet: true },
            { nom: 'SMS', href: lienSms(message), nouvelOnglet: false },
            { nom: 'Mail', href: lienMail(message), nouvelOnglet: false },
          ]
          return (
            <div
              key={paire.de}
              role="group"
              aria-label={paire.de}
              className={envoye ? 'carte-partage envoye' : 'carte-partage'}
            >
              <div className="carte-partage-tete">
                <span className="carte-partage-nom">{paire.de}</span>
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
                {canaux.map((canal) => (
                  <a
                    key={canal.nom}
                    className="btn-mini"
                    href={canal.href}
                    {...(canal.nouvelOnglet && { target: '_blank', rel: 'noopener noreferrer' })}
                  >
                    {canal.nom}
                  </a>
                ))}
                <button className="btn-mini" onClick={() => void copier(paire)}>
                  Copier le lien
                </button>
              </div>
              <p className="retour-copie" role="status">
                {copie?.de === paire.de && copie.ok ? 'Lien copié' : ''}
              </p>
              {copie?.de === paire.de && !copie.ok && (
                <label className="retour-copie">
                  Copie impossible, sélectionne le lien :
                  <input
                    className="input-field"
                    readOnly
                    value={paire.lien}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
            </div>
          )
        })}
      </div>

      <div className="bloc-soiree">
        <p className="aide">
          Tout le monde est dans la même pièce ? Pas besoin d’envoyer de liens.
        </p>
        <button className="btn-lancer" onClick={onSoiree}>
          <span className="emoji" aria-hidden="true">
            🎉
          </span>{' '}
          Mode soirée (un seul téléphone)
        </button>
      </div>

      <button className="btn-reset" onClick={onRefaire}>
        🔄 Refaire le tirage
      </button>
    </div>
  )
}
