import { describe, expect, it } from 'vitest'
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
  const textesFr = aplatir(fr)
  const textesEn = aplatir(en)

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
        // Durées et totaux : mêmes chiffres dans les deux langues.
        'accueil.fonctionnement.lignes.deplier.1',
        'accueil.fonctionnement.lignes.ecrire.1',
        'accueil.fonctionnement.lignes.envoyer.1',
        'accueil.fonctionnement.lignes.ouvrir.1',
        'accueil.fonctionnement.lignes.tirer.1',
        'accueil.fonctionnement.total',
        'evenement.budget',
        'evenement.date',
        'evenement.lieuVide',
        'evenement.notes',
        'exclusions.titre',
        'organisateur.participants',
        'partage.titre',
        'pied.fin',
      ].sort(),
    )
  })
})
