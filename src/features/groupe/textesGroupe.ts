import { useMemo } from 'react'
import { groupeDe } from '../../i18n/groupe'
import { useTextes } from '../../i18n/contexte'
import type { Textes } from '../../i18n/textes'

/**
 * Les textes de la langue en cours, avec ceux du mode inscription. Ces derniers vivent dans leur
 * propre module : seuls les écrans chargés à la demande l'importent, pas le paquet principal.
 */
export function useTextesGroupe(): Textes {
  const base = useTextes()
  return useMemo(() => ({ ...base, groupe: groupeDe(base.langue) }), [base])
}
