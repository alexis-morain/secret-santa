/**
 * Se résout à la première interaction avec la page (souris, toucher, touche, focus, défilement). Le widget
 * anti-robot s'en sert pour ne rien demander au réseau ni ajouter au premier affichage du
 * formulaire : son script et la clé du widget arrivent dès que quelqu'un commence à remplir,
 * bien avant l'envoi. Une fois la page touchée, les formulaires suivants n'attendent plus.
 */
// Un déplacement de souris ou un défilement comptent : taper sur un bouton encore inactif, sans rien
// remplir d'abord, ne doit pas laisser le formulaire sans vérification.
const EVENEMENTS = [
  'pointerdown',
  'pointermove',
  'keydown',
  'focusin',
  'touchstart',
  'scroll',
] as const

let touchee: Promise<void> | null = null

export function apresInteraction(): Promise<void> {
  touchee ??= new Promise<void>((resoudre) => {
    const fin = () => {
      for (const e of EVENEMENTS) document.removeEventListener(e, fin, true)
      resoudre()
    }
    for (const e of EVENEMENTS) document.addEventListener(e, fin, { capture: true })
  })
  return touchee
}
