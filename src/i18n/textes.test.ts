import { describe, expect, it } from 'vitest'
import { courrielEn, courrielFr } from '../features/groupe/textesCourriel'
import { en, fr } from './textes'

/** Chaque texte, valeur ou résultat de fonction appelée avec des valeurs d'exemple. */
function aplatir(objet: object, prefixe = ''): Map<string, string> {
  const sortie = new Map<string, string>()
  for (const [cle, valeur] of Object.entries(objet)) {
    const chemin = prefixe ? `${prefixe}.${cle}` : cle
    if (typeof valeur === 'function') {
      // Arguments d'exemple selon la fonction ; par défaut, des prénoms.
      const exemples: Record<string, unknown[]> = {
        blocage: [['Alice', 'Bob'], ['Chloé']],
        compteur: [2, 6],
        formaterDate: ['2026-12-24'],
        eviterAide: [2, '2025'],
        repris: [6, '2025'],
      }
      const args = exemples[cle] ?? ['Alice', 'Bob']
      sortie.set(chemin, String((valeur as (...a: unknown[]) => unknown)(...args)))
    } else if (typeof valeur === 'object' && valeur !== null) {
      for (const [k, v] of aplatir(valeur, chemin)) sortie.set(k, v)
    } else sortie.set(chemin, String(valeur))
  }
  return sortie
}

describe('textes', () => {
  // Les pages des mails ont leurs textes à part (chargés avec elles) : même contrôle.
  const textesFr = aplatir({ ...fr, courriel: courrielFr })
  const textesEn = aplatir({ ...en, courriel: courrielEn })

  it('ont les mêmes clés dans les deux langues', () => {
    expect([...textesEn.keys()]).toEqual([...textesFr.keys()])
  })

  it('n’ont aucun texte vide ni tiret cadratin', () => {
    for (const [cle, texte] of [...textesFr, ...textesEn]) {
      expect(texte.trim(), cle).not.toBe('')
      expect(texte, cle).not.toContain('—')
    }
  })

  it('n’oublient pas de traduire : l’anglais diffère du français hors noms propres', () => {
    const identiques = [...textesFr].filter(([cle, t]) => textesEn.get(cle) === t).map(([c]) => c)
    expect(identiques.sort()).toEqual(
      [
        'evenement.budget',
        'evenement.date',
        'evenement.lieuVide',
        'evenement.notes',
        'exclusions.titre',
        'organisateur.participants',
        'partage.titre',
        'pied.fin',
        // Noms propres (SaaS Radar, Malt, LinkedIn) et adresses sans version anglaise.
        'pied.projets.2.adresse',
        'pied.projets.3.nom',
        'pied.projets.4.adresse',
        'pied.projets.4.nom',
        'pied.projets.5.adresse',
        'pied.projets.5.nom',
      ].sort(),
    )
  })

  it('disent où s’arrête la garde de l’adresse mail : après le rappel de la veille, jamais « avec le groupe »', () => {
    for (const [cle, texte] of [...textesFr, ...textesEn]) {
      if (!/adresse mail|email address/i.test(texte)) continue
      expect(texte, cle).not.toMatch(/jusqu’à l’effacement du groupe|until the group is deleted/)
    }
    const accueil = [textesFr.get('accueil.fonctionnement.donnees') ?? '', ...textesFr.values()]
    expect(accueil.some((t) => /adresse mail.*rappel de la veille/.test(t))).toBe(true)
    expect(
      [...textesEn.values()].some((t) => /email address.*day-before reminder|day before/.test(t)),
    ).toBe(true)
  })
})
