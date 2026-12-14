/**
 * Les textes des deux pages ouvertes depuis un mail (confirmation, désinscription) : seuls ces
 * écrans, chargés à la demande, les importent. Ils restent hors du paquet principal.
 */
export const courrielFr = {
  rappelsDesinscription: 'Tu ne recevras plus de mails de rappel pour ce Secret Santa.',
  rappelsDesinscrit: 'Tu ne recevras plus de rappels. Ton adresse est effacée.',
  rappelsLienInvalide:
    'Ce lien n’est plus valable : tu t’es peut-être déjà désinscrit·e, ou le groupe est effacé.',
  rappelsConfirmationTitre: 'Confirmer les rappels',
  rappelsConfirmationTexte: 'Tu veux recevoir les rappels par mail de ce Secret Santa ?',
  rappelsConfirmer: 'Oui, je confirme',
  rappelsConfirme: 'Confirmé : tu recevras les rappels 7 jours avant et la veille.',
  rappelsConfirmationInvalide:
    'Ce lien a déjà servi ou a expiré. Si tu reçois déjà les rappels, rien à faire.',
  rappelsDejaConfirme: 'Ton adresse est déjà confirmée.',
}

export const courrielEn: typeof courrielFr = {
  rappelsDesinscription: 'You will stop getting reminder emails for this Secret Santa.',
  rappelsDesinscrit: 'You won’t get any more reminders. Your address is deleted.',
  rappelsLienInvalide:
    'This link is no longer valid: you may have already unsubscribed, or the group was deleted.',
  rappelsConfirmationTitre: 'Confirm reminders',
  rappelsConfirmationTexte: 'Do you want to get email reminders for this Secret Santa?',
  rappelsConfirmer: 'Yes, I confirm',
  rappelsConfirme: 'Confirmed: you’ll get reminders 7 days before and the day before.',
  rappelsConfirmationInvalide:
    'This link has already been used or has expired. If you already get the reminders, there is nothing to do.',
  rappelsDejaConfirme: 'Your address is already confirmed.',
}

export const courrielDe = (langue: string) => (langue === 'en' ? courrielEn : courrielFr)
