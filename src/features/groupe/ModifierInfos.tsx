import { useState, type FormEvent } from 'react'
import { importerCleGroupe } from '../../crypto/groupe'
import type { Evenement } from '../../domain/evenement'
import { useTextes } from '../../i18n/contexte'
import { Bouton, Champ } from '../commun/ui'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { infosDe } from './textesInfos'
import { chiffrerEvenement } from './vue'

/**
 * « Modifier les infos » : date, lieu, budget et notes de l'événement, avant comme après le
 * tirage. Chiffrés avec Kg comme à la création, la date en clair en plus (le serveur en tire les
 * rappels et l'effacement). Replié par défaut.
 */
export function ModifierInfos({
  groupe,
  jeton,
  kg,
  evenement,
  dateEvenement,
  onEnregistre,
}: {
  groupe: string
  jeton: string
  kg: string
  evenement: Evenement | null
  dateEvenement: string | null
  onEnregistre: () => Promise<void> | void
}) {
  const textes = useTextes()
  const c = infosDe(textes.langue)
  const api = useApi()
  const [date, setDate] = useState(dateEvenement ?? evenement?.date ?? '')
  const [lieu, setLieu] = useState(evenement?.lieu ?? '')
  const [budget, setBudget] = useState(evenement?.budget ?? '')
  const [notes, setNotes] = useState(evenement?.notes ?? '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fait, setFait] = useState(false)

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    setFait(false)
    try {
      const cle = await importerCleGroupe(kg)
      if (!cle) throw new Error('clé de groupe illisible')
      const chiffre = await chiffrerEvenement(cle, { date, lieu, budget, notes })
      await api.modifierEvenement(groupe, jeton, {
        evenement: chiffre,
        ...(date && { dateEvenement: date }),
      })
      await onEnregistre()
      setFait(true)
    } catch (e) {
      setErreur(texteErreur(textes, e))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <details className="bloc modifier-infos">
      <summary>{c.titre}</summary>
      <form aria-label={c.titre} onSubmit={(e) => void enregistrer(e)}>
        <p className="aide">{c.aide}</p>
        <Champ etiquette={textes.evenement.date}>
          {(props) => (
            <input {...props} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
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
        {erreur && (
          <p className="message-erreur" role="alert">
            {erreur}
          </p>
        )}
        {fait && (
          <p className="message-succes" role="status">
            {c.enregistre}
          </p>
        )}
        <Bouton variante="secondaire" type="submit" disabled={enCours}>
          {enCours ? c.enregistrement : c.enregistrer}
        </Bouton>
      </form>
    </details>
  )
}
