/**
 * Passe à un autre écran du mode inscription en remplaçant l'entrée d'historique :
 * « retour » ne ramène pas sur l'écran qu'on vient de quitter (formulaire d'invitation
 * qui renverrait aussitôt vers la page personnelle, par exemple).
 * Un fragment vide revient à l'accueil.
 */
export function aller(fragment: string): void {
  const { pathname, search } = window.location
  window.location.replace(`${pathname}${search}#${fragment}`)
  // Un autre écran s'ouvre en haut (les liens d'ancre de la page, eux, gardent leur défilement).
  window.scrollTo(0, 0)
}
