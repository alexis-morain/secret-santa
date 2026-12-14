import carteForet from '../../assets/carte-foret.webp'
import carteAnge from '../../assets/carte-ange.webp'
import gravureHarpers from '../../assets/gravure-harpers.webp'
import pereNoel from '../../assets/pere-noel-1895.webp'
import lithographieLautrec from '../../assets/lithographie-lautrec.webp'

/** Dimensions réelles des fichiers : le navigateur réserve la place avant le chargement. */
export const images = {
  carteForet: { src: carteForet, width: 560, height: 711 },
  carteAnge: { src: carteAnge, width: 520, height: 396 },
  gravureHarpers: { src: gravureHarpers, width: 800, height: 576 },
  pereNoel: { src: pereNoel, width: 640, height: 796 },
  lithographieLautrec: { src: lithographieLautrec, width: 800, height: 1047 },
}

export interface Credit {
  titre: string
  /** Nom propre, ou 'anonyme' (traduit à l'affichage). */
  auteur: string
  annee: string
  /** Date approximative : « vers 1895 ». */
  circa?: true
  licence: 'CC0' | 'domaine-public'
  collection: string
  page: string
}

/** Toutes libres de droits (domaine public ou CC0), vérifiées sur la page source. */
export const credits: readonly Credit[] = [
  {
    titre: 'Merry Christmas! (Frohe Weihnachten!)',
    auteur: 'Moriz Jung, Wiener Werkstätte',
    annee: '1907',
    licence: 'CC0',
    collection: 'The Metropolitan Museum of Art',
    page: 'https://commons.wikimedia.org/wiki/File:Merry_Christmas!_(Frohe_Weihnachten!)_MET_DP843826.jpg',
  },
  {
    titre: 'Merry Christmas (Fröhliche Weihnachten)',
    auteur: 'Fritz Zeymer, Wiener Werkstätte',
    annee: '1910',
    licence: 'CC0',
    collection: 'The Metropolitan Museum of Art',
    page: 'https://commons.wikimedia.org/wiki/File:Merry_Christmas_(Fr%C3%B6hliche_Weihnachten)_MET_DP844709.jpg',
  },
  {
    titre: 'A Merry Christmas and a Happy New Year',
    auteur: 'Winslow Homer, Harper’s Weekly',
    annee: '1859',
    licence: 'CC0',
    collection: 'Art Institute of Chicago',
    page: 'https://www.artic.edu/artworks/158368',
  },
  {
    titre: 'A Merry Christmas',
    auteur: 'Henri de Toulouse-Lautrec',
    annee: '1896',
    licence: 'CC0',
    collection: 'Art Institute of Chicago',
    page: 'https://www.artic.edu/artworks/84458',
  },
  {
    titre: 'Santa Claus',
    auteur: 'anonyme',
    annee: '1895',
    circa: true,
    licence: 'domaine-public',
    collection: 'Library of Congress',
    page: 'https://commons.wikimedia.org/wiki/File:Santa_Claus_LCCN95504975.jpg',
  },
]
