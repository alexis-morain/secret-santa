import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { tirer, verifierFaisable, type Exclusion, type Hasard, type Paire } from './tirage'
import { cleNom } from './noms'

/** Générateur pseudo-aléatoire à graine (mulberry32) : tests reproductibles. */
function hasardAGraine(graine: number): Hasard {
  let a = graine >>> 0
  return (borne) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296
    return Math.floor(r * borne)
  }
}

function estInterdit(de: string, pour: string, exclusions: readonly Exclusion[]): boolean {
  return de === pour || exclusions.some((e) => e.de === de && e.pour === pour)
}

/** Toutes les attributions valides, par force brute (petits groupes seulement). */
function attributionsValides(noms: string[], exclusions: Exclusion[]): string[][] {
  const resultats: string[][] = []
  const permuter = (reste: string[], courant: string[]) => {
    const i = courant.length
    if (i === noms.length) {
      resultats.push([...courant])
      return
    }
    for (const cible of reste) {
      if (estInterdit(noms[i] ?? '', cible, exclusions)) continue
      permuter(
        reste.filter((r) => r !== cible),
        [...courant, cible],
      )
    }
  }
  permuter(noms, [])
  return resultats
}

function verifierInvariants(noms: string[], exclusions: Exclusion[], paires: Paire[]) {
  expect(paires.map((p) => p.de)).toEqual(noms)
  expect(paires.map((p) => p.pour).sort()).toEqual([...noms].sort())
  for (const p of paires) expect(estInterdit(p.de, p.pour, exclusions)).toBe(false)
}

const arbGroupe = (max: number) =>
  fc
    .uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), {
      minLength: 2,
      maxLength: max,
      selector: cleNom,
    })
    .chain((noms) =>
      fc.record({
        noms: fc.constant(noms),
        exclusions: fc.uniqueArray(
          fc
            .tuple(fc.constantFrom(...noms), fc.constantFrom(...noms))
            .filter(([de, pour]) => de !== pour)
            .map(([de, pour]) => ({ de, pour })),
          { maxLength: noms.length * 2, selector: (e) => `${e.de}\u0000${e.pour}` },
        ),
        graine: fc.integer(),
      }),
    )

/** Valeur critique du khi-deux (approximation de Wilson-Hilferty). */
function khiDeuxCritique(degres: number, z = 3.29): number {
  const a = 2 / (9 * degres)
  return degres * (1 - a + z * Math.sqrt(a)) ** 3
}

describe('tirer', () => {
  it('respecte toujours les règles sur des milliers de groupes au hasard', () => {
    fc.assert(
      fc.property(arbGroupe(10), ({ noms, exclusions, graine }) => {
        const resultat = tirer(noms, exclusions, hasardAGraine(graine))
        if (resultat.ok) verifierInvariants(noms, exclusions, resultat.paires)
      }),
      { numRuns: 2000 },
    )
  })

  it('ne refuse un tirage que s’il est vraiment impossible', () => {
    fc.assert(
      fc.property(arbGroupe(6), ({ noms, exclusions, graine }) => {
        const possible = attributionsValides(noms, exclusions).length > 0
        expect(tirer(noms, exclusions, hasardAGraine(graine)).ok).toBe(possible)
      }),
      { numRuns: 1000 },
    )
  })

  it('reste valide même quand le tirage par rejet abandonne (repli par appariement)', () => {
    fc.assert(
      fc.property(arbGroupe(10), ({ noms, exclusions, graine }) => {
        const resultat = tirer(noms, exclusions, hasardAGraine(graine), { essaisMax: 0 })
        const attendu = verifierFaisable(noms, exclusions) === null
        expect(resultat.ok).toBe(attendu)
        if (resultat.ok) verifierInvariants(noms, exclusions, resultat.paires)
      }),
      { numRuns: 1000 },
    )
  })

  it.each([
    { cas: '4 personnes sans exclusion', noms: ['A', 'B', 'C', 'D'], exclusions: [] },
    {
      cas: '6 personnes et deux couples',
      noms: ['A', 'B', 'C', 'D', 'E', 'F'],
      exclusions: [
        { de: 'A', pour: 'B' },
        { de: 'B', pour: 'A' },
        { de: 'C', pour: 'D' },
        { de: 'D', pour: 'C' },
      ],
    },
  ])('tire chaque attribution valide avec la même probabilité ($cas)', ({ noms, exclusions }) => {
    const valides = attributionsValides(noms, exclusions).map((a) => a.join(','))
    const comptes = new Map(valides.map((v) => [v, 0]))
    const hasard = hasardAGraine(20261221)
    const tirages = 60 * valides.length * 10
    for (let i = 0; i < tirages; i++) {
      const resultat = tirer(noms, exclusions, hasard)
      if (!resultat.ok) throw new Error('tirage impossible inattendu')
      const cle = resultat.paires.map((p) => p.pour).join(',')
      comptes.set(cle, (comptes.get(cle) ?? Number.NaN) + 1)
    }
    const attendu = tirages / valides.length
    let khiDeux = 0
    for (const n of comptes.values()) khiDeux += (n - attendu) ** 2 / attendu
    expect(comptes.size).toBe(valides.length)
    expect(khiDeux).toBeLessThan(khiDeuxCritique(valides.length - 1))
  })

  it('est une fonction pure : mêmes entrées, même hasard, même résultat, entrées intactes', () => {
    const noms = ['Alice', 'Bob', 'Chloé', 'David']
    const exclusions = [{ de: 'Alice', pour: 'Bob' }]
    const copie = structuredClone({ noms, exclusions })
    expect(tirer(noms, exclusions, hasardAGraine(7))).toEqual(
      tirer(noms, exclusions, hasardAGraine(7)),
    )
    expect({ noms, exclusions }).toEqual(copie)
  })

  it('ignore les exclusions qui visent quelqu’un hors du groupe', () => {
    const resultat = tirer(['A', 'B'], [{ de: 'A', pour: 'Zoé' }], hasardAGraine(1))
    expect(resultat.ok).toBe(true)
  })
})

describe('verifierFaisable', () => {
  it('demande au moins deux personnes', () => {
    expect(verifierFaisable([], [])).toEqual({ type: 'trop-peu' })
    expect(verifierFaisable(['Alice'], [])).toEqual({ type: 'trop-peu' })
  })

  it('refuse deux fois le même nom, sans tenir compte de la casse ni des espaces', () => {
    expect(verifierFaisable(['Alice', 'Bob', ' alice '], [])).toEqual({
      type: 'doublon',
      nom: ' alice ',
    })
  })

  it('nomme la personne qui ne peut tirer personne', () => {
    const exclusions = [
      { de: 'A', pour: 'B' },
      { de: 'A', pour: 'C' },
    ]
    expect(verifierFaisable(['A', 'B', 'C'], exclusions)).toEqual({ type: 'sans-cible', nom: 'A' })
  })

  it('nomme le groupe bloqué quand plusieurs se partagent trop peu de cibles', () => {
    // A, B et C ne peuvent tirer que D : impossible.
    const exclusions = [
      { de: 'A', pour: 'B' },
      { de: 'A', pour: 'C' },
      { de: 'B', pour: 'A' },
      { de: 'B', pour: 'C' },
      { de: 'C', pour: 'A' },
      { de: 'C', pour: 'B' },
    ]
    const echec = verifierFaisable(['A', 'B', 'C', 'D'], exclusions)
    expect(echec).toEqual({ type: 'blocage', donneurs: ['A', 'B'], cibles: ['D'] })
  })

  it('décrit toujours un blocage réel : moins de cibles que de donneurs', () => {
    fc.assert(
      fc.property(arbGroupe(8), ({ noms, exclusions }) => {
        const echec = verifierFaisable(noms, exclusions)
        if (echec?.type !== 'blocage') return
        expect(echec.cibles.length).toBeLessThan(echec.donneurs.length)
        for (const de of echec.donneurs) {
          for (const pour of noms) {
            if (!estInterdit(de, pour, exclusions)) expect(echec.cibles).toContain(pour)
          }
        }
      }),
      { numRuns: 2000 },
    )
  })
})
