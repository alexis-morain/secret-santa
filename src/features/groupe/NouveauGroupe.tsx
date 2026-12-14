import { useState, type FormEvent } from 'react'
import { exporterCleGroupe, genererCleGroupe } from '../../crypto/groupe'
import { useTextesGroupe } from './textesGroupe'
import { cheminLangue } from '../../i18n/langue'
import { Bouton, Champ } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { Verification } from '../commun/Verification'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { Explication } from './Explication'
import { fragmentOrganisateur, fragmentPerso } from './liens'
import { aller } from './navigation'
import { echeanceLocale, lireSauvegarde, memoriser } from './stockage'
import { chiffrerEvenement } from './vue'

const MAX_PAR_DEFAUT = 20

/** Création d'un groupe : l'événement est chiffré ici, avec une clé que le serveur ne voit pas. */
export function NouveauGroupe() {
  const textes = useTextesGroupe()
  const t = textes.groupe
  const api = useApi()
  const [date, setDate] = useState('')
  const [lieu, setLieu] = useState('')
  const [budget, setBudget] = useState('')
  const [notes, setNotes] = useState('')
  const [maximum, setMaximum] = useState(MAX_PAR_DEFAUT)
  const [messagerie, setMessagerie] = useState(true)
  const [jetonVerif, setJetonVerif] = useState<string | null>(null)
  const [essaiVerif, setEssaiVerif] = useState(0)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const sauvegarde = Object.entries(lireSauvegarde(localStorage))

  const creer = async (e: FormEvent) => {
    e.preventDefault()
    if (enCours || !jetonVerif) return
    setEnCours(true)
    setErreur(null)
    try {
      const kg = await genererCleGroupe()
      const evenement = await chiffrerEvenement(kg, { date, lieu, budget, notes })
      const r = await api.creer(
        {
          evenement,
          ...(date && { dateEvenement: date }),
          reglages: { messagerie, maxParticipants: maximum },
        },
        jetonVerif,
      )
      const cle = await exporterCleGroupe(kg)
      memoriser(localStorage, r.id, {
        kg: cle,
        organisateur: r.jetonOrganisateur,
        expire: echeanceLocale(date || null, Date.now()),
      })
      aller(fragmentOrganisateur({ groupe: r.id, jeton: r.jetonOrganisateur, kg: cle }))
    } catch (e) {
      setErreur(texteErreur(textes, e))
      setEnCours(false)
      // Un jeton ne sert qu'une fois : un widget neuf pour la prochaine tentative.
      setJetonVerif(null)
      setEssaiVerif((n) => n + 1)
    }
  }

  return (
    <>
      <main className="cadre vue">
        <div className="organisateur groupe-creation">
          <div>
            <h1>{t.creerTitre}</h1>
            <p className="chapo">{t.creerChapo}</p>
            <p className="aide garde">{t.creerGarde}</p>
            <Explication />
          </div>
          <form className="bloc" onSubmit={(e) => void creer(e)}>
            <Champ etiquette={textes.evenement.date}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              )}
            </Champ>
            <Champ etiquette={textes.evenement.lieu}>
              {(props) => (
                <input
                  {...props}
                  type="text"
                  maxLength={80}
                  placeholder={textes.organisateur.lieuExemple}
                  value={lieu}
                  onChange={(e) => setLieu(e.target.value)}
                />
              )}
            </Champ>
            <Champ etiquette={textes.evenement.budget}>
              {(props) => (
                <input
                  {...props}
                  type="text"
                  maxLength={40}
                  placeholder={textes.organisateur.budgetExemple}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              )}
            </Champ>
            <Champ etiquette={textes.organisateur.notesEtiquette}>
              {(props) => (
                <textarea
                  {...props}
                  maxLength={600}
                  placeholder={textes.organisateur.notesExemple}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              )}
            </Champ>
            <Champ etiquette={t.maxEtiquette}>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min={2}
                  max={50}
                  value={maximum}
                  onChange={(e) =>
                    setMaximum(Math.min(50, Math.max(2, Number(e.target.value) || 2)))
                  }
                />
              )}
            </Champ>
            <label className="exclusion-couple">
              <input
                type="checkbox"
                checked={messagerie}
                onChange={(e) => setMessagerie(e.target.checked)}
              />
              {t.messagerie}
            </label>
            {erreur && (
              <p className="message-erreur" role="alert">
                {erreur}
              </p>
            )}
            <Verification onJeton={setJetonVerif} essai={essaiVerif} />
            <Bouton variante="principal" type="submit" disabled={enCours || !jetonVerif}>
              {enCours ? t.creation : t.creer}
            </Bouton>
          </form>
        </div>

        {sauvegarde.length > 0 && (
          <section className="bloc" aria-labelledby="titre-reprendre">
            <h2 id="titre-reprendre">{t.reprendreTitre}</h2>
            <ul className="liste-reprise">
              {sauvegarde.map(([groupe, e], rang) => {
                const n = String(rang + 1)
                const fragment = e.organisateur
                  ? fragmentOrganisateur({ groupe, jeton: e.organisateur, kg: e.kg })
                  : e.moi
                    ? fragmentPerso({
                        groupe,
                        kg: e.kg,
                        participant: e.moi.id,
                        jeton: e.moi.jeton,
                        privee: e.moi.privee,
                      })
                    : null
                if (!fragment) return null
                return (
                  <li key={groupe}>
                    <Bouton variante="discret" href={`#${fragment}`}>
                      {e.organisateur ? t.reprendreOrga(n) : t.reprendrePerso(n)}
                    </Bouton>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="pied-actions">
          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retourAccueil}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
