import { fr, type TextesBase } from '../../i18n/textes'

/** Le message envoyé à un participant avec son lien. */
export function messagePartage(destinataire: string, url: string, t: TextesBase = fr): string {
  return t.partage.message(destinataire, url)
}

export function lienWhatsApp(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

export function lienMail(message: string, t: TextesBase = fr): string {
  return `mailto:?subject=${encodeURIComponent(t.partage.sujetMail)}&body=${encodeURIComponent(message)}`
}

/** « sms:?&body= » : la forme que comprennent à la fois iOS et Android. */
export function lienSms(message: string): string {
  return `sms:?&body=${encodeURIComponent(message)}`
}
