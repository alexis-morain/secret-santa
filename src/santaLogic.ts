export interface Paire {
  de: string
  pour: string
}

export function melanger(noms: string[]): Paire[] {
  const donneurs = [...noms]
  const receveurs = [...noms]
  let estValide = false

  while (!estValide) {
    receveurs.sort(() => Math.random() - 0.5)
    const conflit = donneurs.some((donneur, index) => donneur === receveurs[index])
    if (!conflit) estValide = true
  }

  return donneurs.map((donneur, index) => ({ de: donneur, pour: receveurs[index] ?? '' }))
}
