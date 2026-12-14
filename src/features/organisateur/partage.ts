/** Le message envoyé à un participant avec son lien. */
export function messagePartage(destinataire: string, url: string): string {
  return `${destinataire}, ton papier du Secret Santa est arrivé. Il dit à qui tu offres un cadeau, ouvre-le seul :\n${url}`
}

export function lienWhatsApp(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

export function lienMail(message: string): string {
  return `mailto:?subject=${encodeURIComponent('Ton Secret Santa')}&body=${encodeURIComponent(message)}`
}

/** « sms:?&body= » : la forme que comprennent à la fois iOS et Android. */
export function lienSms(message: string): string {
  return `sms:?&body=${encodeURIComponent(message)}`
}
