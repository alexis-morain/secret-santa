import { typographie } from '../../i18n/typographie'

/**
 * Les textes de la page de soutien : chargés avec elle, hors du paquet principal.
 * Les liens s'écrivent [texte](adresse). Aucun montant : seuls les postes de dépense sont nommés.
 */
const typographier = <T extends Record<string, string>>(textes: T): T =>
  Object.fromEntries(Object.entries(textes).map(([cle, texte]) => [cle, typographie(texte)])) as T

export const soutienFr = typographier({
  titre: 'Soutenir Secret Santa',
  chapo:
    'Secret Santa est gratuit, libre, sans publicité et sans traqueur. Je l’ai fait et je le maintiens seul, sur mon temps libre. Si l’appli t’a servi et que tu veux m’aider à la garder en ligne, voici comment.',
  liensTitre: 'Soutenir',
  sponsors: 'GitHub Sponsors',
  sponsorsAide: 'Mensuel ou ponctuel, sans frais.',
  kofi: 'Ko-fi',
  bmc: 'Buy Me a Coffee',
  paypal: 'PayPal',
  argentTitre: 'Où va l’argent',
  argent:
    'Le soutien couvre les frais du projet : le nom de domaine, l’hébergement sur Cloudflare, l’envoi des mails de rappel et la vérification anti-robots. Le reste finance le temps que je passe dessus.',
  aiderTitre: 'Aider sans payer',
  etoile: 'Mettre une étoile au dépôt sur GitHub',
  bug: 'Signaler un bug ou proposer une idée',
  autour: 'En parler autour de toi, à ta famille, à tes collègues',
  contribuer: 'Contribuer au code, il est ouvert',
  fin: 'Soutien volontaire, sans contrepartie. Pas de reçu fiscal.',
  retour: 'Retour à l’accueil',
})

export const soutienEn: typeof soutienFr = {
  titre: 'Support Secret Santa',
  chapo:
    'Secret Santa is free, open source, with no ads and no trackers. I built it and I maintain it alone, in my spare time. If it was useful to you and you want to help keep it online, here is how.',
  liensTitre: 'Support',
  sponsors: 'GitHub Sponsors',
  sponsorsAide: 'Monthly or one-time, no fees.',
  kofi: 'Ko-fi',
  bmc: 'Buy Me a Coffee',
  paypal: 'PayPal',
  argentTitre: 'Where the money goes',
  argent:
    'Support covers the running costs: the domain name, hosting on Cloudflare, the reminder emails and the anti-bot check. The rest pays for the time I spend on it.',
  aiderTitre: 'Help without paying',
  etoile: 'Star the repository on GitHub',
  bug: 'Report a bug or suggest an idea',
  autour: 'Tell your family, friends and colleagues',
  contribuer: 'Contribute to the code, it is open',
  fin: 'Voluntary support, nothing in return. No tax receipt.',
  retour: 'Back to the home page',
}

export const soutienDe = (langue: 'fr' | 'en') => (langue === 'en' ? soutienEn : soutienFr)

export const LIENS_SOUTIEN = {
  sponsors: 'https://github.com/sponsors/alexis-morain',
  kofi: 'https://ko-fi.com/alexismorain',
  bmc: 'https://buymeacoffee.com/alexismorain',
  paypal: 'https://paypal.me/alexmorain2612',
} as const

export const DEPOT = 'https://github.com/alexis-morain/secret-santa'
