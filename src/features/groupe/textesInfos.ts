/**
 * Les textes de « Modifier les infos » (page de l'organisateur) : seul cet écran, chargé à la
 * demande, les importe. Ils restent hors du paquet principal.
 */
export const infosFr = {
  titre: 'Modifier les infos',
  aide: 'Date, lieu, budget et notes sont chiffrés comme à la création ; seule la date reste lisible par le serveur. Les rappels par mail suivent la nouvelle date ; sans date, il n’y en a plus et les adresses sont effacées.',
  enregistrer: 'Enregistrer',
  enregistrement: 'Enregistrement…',
  enregistre: 'Infos enregistrées.',
}

export const infosEn: typeof infosFr = {
  titre: 'Edit details',
  aide: 'Date, place, budget and notes are encrypted as at creation; only the date stays readable by the server. Email reminders follow the new date; without a date there are none and the addresses are deleted.',
  enregistrer: 'Save',
  enregistrement: 'Saving…',
  enregistre: 'Details saved.',
}

export const infosDe = (langue: string) => (langue === 'en' ? infosEn : infosFr)
