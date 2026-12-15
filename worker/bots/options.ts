/**
 * Les options de `/secretsanta` : un budget (texte libre, court) et une date. En Telegram elles
 * arrivent dans une seule ligne (« 20 € 2026-12-24 »), en Discord dans deux champs.
 */

const JOUR = 86_400_000
const BUDGET_MAX = 40

export interface OptionsPartie {
  /** Langue demandée au lancement (`fr`, `en`, `langue=en`) ; null : celle de celui qui lance. */
  langue: 'fr' | 'en' | null
  budget: string | null
  date: string | null
  /** Une date a été donnée mais elle est refusée (passée ou absurde). */
  dateRefusee: boolean
  aide: boolean
}

const dateValide = (jour: string, maintenant: number): boolean => {
  const debut = Date.parse(`${jour}T00:00:00Z`)
  if (Number.isNaN(debut) || new Date(debut).toISOString().slice(0, 10) !== jour) return false
  return debut + JOUR > maintenant - JOUR && debut <= maintenant + 790 * JOUR
}

/** « 24/12/2026 » ou « 2026-12-24 » → AAAA-MM-JJ, sinon null. */
export function lireDate(texte: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte)
  if (iso) return texte
  const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texte)
  if (fr) return `${fr[3]}-${(fr[2] ?? '').padStart(2, '0')}-${(fr[1] ?? '').padStart(2, '0')}`
  return null
}

const propre = (t: string) =>
  t
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function lireOptions(
  ligne: string,
  maintenant: number,
  dateSeparee?: string,
  langueSeparee?: string,
): OptionsPartie {
  const mots = propre(ligne).split(' ').filter(Boolean)
  if (mots.length === 1 && /^(aide|help)$/i.test(mots[0] ?? '')) {
    return { langue: null, budget: null, date: null, dateRefusee: false, aide: true }
  }
  let date: string | null = null
  let dateDonnee = false
  const reste: string[] = []
  let langue: 'fr' | 'en' | null = /^(fr|en)$/.test(langueSeparee ?? '')
    ? (langueSeparee as 'fr' | 'en')
    : null
  const candidats = dateSeparee ? [propre(dateSeparee)] : []
  for (const m of mots) {
    const l = /^(?:langue=|lang=)?(fr|en)$/i.exec(m)
    if (l && !langue) langue = (l[1] ?? '').toLowerCase() as 'fr' | 'en'
    else if (lireDate(m) !== null) candidats.push(m)
    else reste.push(m)
  }
  for (const c of candidats) {
    const d = lireDate(c)
    dateDonnee = true
    if (d !== null && dateValide(d, maintenant)) {
      date = d
      break
    }
  }
  const budget = reste.join(' ').slice(0, BUDGET_MAX).trim()
  return {
    langue,
    budget: budget === '' ? null : budget,
    date,
    dateRefusee: dateDonnee && date === null,
    aide: false,
  }
}
