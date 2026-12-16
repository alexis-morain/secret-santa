const N = ' '

/** Espaces insécables du français : avant « : ; ? ! » et après « « ». */
export const typographie = (texte: string): string =>
  texte.replace(/ ([:;?!»])/g, `${N}$1`).replace(/« /g, `«${N}`)
