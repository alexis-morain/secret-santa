import type { Hasard } from './tirage'

const DEUX_32 = 2 ** 32

/** Entier uniforme dans [0, borne) tiré par crypto.getRandomValues, sans biais de modulo. */
export const hasardCrypto: Hasard = (borne) => {
  if (!Number.isInteger(borne) || borne < 1 || borne > DEUX_32) {
    throw new RangeError(`Borne invalide : ${borne}`)
  }
  const limite = DEUX_32 - (DEUX_32 % borne)
  const tampon = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(tampon)
    const valeur = tampon[0] ?? 0
    if (valeur < limite) return valeur % borne
  }
}

/** Une copie de la liste dans un ordre aléatoire (Fisher-Yates, sans biais de modulo). */
export function melanger<T>(liste: readonly T[], hasard: Hasard = hasardCrypto): T[] {
  const copie = [...liste]
  for (let i = copie.length - 1; i > 0; i--) {
    const j = hasard(i + 1)
    const tmp = copie[i] as T
    copie[i] = copie[j] as T
    copie[j] = tmp
  }
  return copie
}
