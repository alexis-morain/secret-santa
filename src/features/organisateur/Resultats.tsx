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
    <>
      <h1>Tirage prêt</h1>
      <p className="chapo">
        Envoie à chacun son lien : il ne montre que sa cible à lui. Coche « Envoyé » une fois le
        message parti. Sur ordinateur, « Copier le lien » marche partout.
      </p>
      <p className="compteur" aria-live="polite">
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
              className={envoye ? 'papier carte-partage envoye' : 'papier carte-partage'}
            >
              <div className="carte-partage-tete">
                <span className="prenom carte-partage-nom">{paire.de}</span>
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
                    className="bouton-secondaire premier"
                    onClick={() => void partager(paire)}
                  >
                    Partager
                  </button>
                )}
                {canaux.map((canal) => (
                  <a
                    key={canal.nom}
                    className="bouton bouton-secondaire"
                    href={canal.href}
                    {...(canal.nouvelOnglet && { target: '_blank', rel: 'noopener noreferrer' })}
                  >
                    {canal.nom}
                  </a>
                ))}
                <button className="bouton-secondaire" onClick={() => void copier(paire)}>
                  Copier le lien
                </button>
              </div>
              <p className="retour-copie" role="status">
                {copie?.de === paire.de && copie.ok ? 'Lien copié' : ''}
              </p>
              {copie?.de === paire.de && !copie.ok && (
                <label className="retour-copie">
                  Copie impossible, sélectionne le lien :
                  <input readOnly value={paire.lien} onFocus={(e) => e.target.select()} />
                </label>
              )}
            </div>
          )
        })}
      </div>

      <div className="bloc-soiree">
        <h2>Tout le monde est dans la même pièce ?</h2>
        <p className="aide">Pas besoin d’envoyer de liens : le téléphone passe de main en main.</p>
        <button className="bouton-principal" onClick={onSoiree}>
          Mode soirée
        </button>
      </div>

      <div className="pied-actions">
        <button className="bouton-discret" onClick={onRefaire}>
          Refaire le tirage
        </button>
      </div>
    </>
  )
}
