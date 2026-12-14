/**
 * Se résout à la première interaction avec la page (clic, toucher, touche, focus). Le widget
 * anti-robot s'en sert pour ne rien demander au réseau ni ajouter au premier affichage du
 * formulaire : son script et la clé du widget arrivent dès que quelqu'un commence à remplir,
 * bien avant l'envoi. Une fois la page touchée, les formulaires suivants n'attendent plus.
 */
const EVENEMENTS = ['pointerdown', 'keydown', 'focusin', 'touchstart'] as const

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
