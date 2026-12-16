import { describe, expect, it } from 'vitest'
import { insererRetardataire } from './ajoutTardif'

const paires = [
  { de: 'Alice', pour: 'Bob' },
  { de: 'Bob', pour: 'Chloé' },
  { de: 'Chloé', pour: 'Alice' },
]

describe('insérer un retardataire', () => {
  it('coupe la flèche de celui qui cède : A → Nouveau → B, le reste ne bouge pas', () => {
    const r = insererRetardataire(paires, 'Zoé', 'Alice')
    expect(r).toEqual({
      ok: true,
      nom: 'Zoé',
      rang: 0,
      nouvelle: { de: 'Zoé', pour: 'Bob' },
      paires: [
        { de: 'Alice', pour: 'Zoé' },
        { de: 'Bob', pour: 'Chloé' },
        { de: 'Chloé', pour: 'Alice' },
        { de: 'Zoé', pour: 'Bob' },
      ],
    })
  })

  it('ne touche pas au tableau reçu', () => {
    insererRetardataire(paires, 'Zoé', 'Bob')
    expect(paires).toHaveLength(3)
    expect(paires[1]).toEqual({ de: 'Bob', pour: 'Chloé' })
  })

  it('nettoie le prénom', () => {
    const r = insererRetardataire(paires, '  Zoé ​ ', 'Alice')
    expect(r.ok && r.nom).toBe('Zoé')
  })

  it('refuse un prénom vide', () => {
    expect(insererRetardataire(paires, '   ', 'Alice')).toEqual({ ok: false, raison: 'vide' })
  })

  it('refuse un doublon, quelle que soit la casse, et le nomme', () => {
    expect(insererRetardataire(paires, 'bob', 'Alice')).toEqual({
      ok: false,
      raison: 'doublon',
      existant: 'Bob',
    })
  })

  it('refuse un donneur inconnu', () => {
    expect(insererRetardataire(paires, 'Zoé', 'Yann')).toEqual({ ok: false, raison: 'inconnu' })
  })

  it('reconnaît le donneur sans tenir compte de la casse', () => {
    const r = insererRetardataire(paires, 'Zoé', 'alice')
    expect(r.ok && r.paires[0]).toEqual({ de: 'Alice', pour: 'Zoé' })
  })

  it('marche avec deux participants seulement', () => {
    const r = insererRetardataire(
      [
        { de: 'A', pour: 'B' },
        { de: 'B', pour: 'A' },
      ],
      'C',
      'A',
    )
    expect(r.ok && r.paires).toEqual([
      { de: 'A', pour: 'C' },
      { de: 'B', pour: 'A' },
      { de: 'C', pour: 'B' },
    ])
  })
})
