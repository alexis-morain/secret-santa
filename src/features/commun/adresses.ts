/** Accueil de l'appli : elle vit sous un sous-chemin (base Vite), jamais à la racine du site. */
export function adresseAccueil(): string {
  return import.meta.env.BASE_URL
}
