/**
 * Égalité de deux textes en temps constant (`crypto.subtle.timingSafeEqual` de workerd).
 * Les longueurs différentes sont refusées d'emblée : elles ne dépendent pas du contenu.
 */
export async function egalEnTempsConstant(a: string, b: string): Promise<boolean> {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  if (x.length !== y.length) return false
  return crypto.subtle.timingSafeEqual(x, y)
}
