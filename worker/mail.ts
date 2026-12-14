/**
 * Envoi des rappels. Le client Resend est injecté : en local et en test, jamais d'envoi réel
 * (sans clé `RESEND_API_KEY`, ou avec un faux client posé par les tests). La clé est un secret
 * Wrangler (`wrangler secret put RESEND_API_KEY`) : elle ne vit que dans l'environnement du Worker.
 */

export interface MailSortant {
  de: string
  a: string
  sujet: string
  texte: string
  entetes?: Record<string, string>
}

export interface ClientMail {
  /** Lève une erreur si le mail n'est pas parti : l'appelant réessaie plus tard. */
  envoyer(mail: MailSortant): Promise<void>
}

type Appel = (url: string, init: RequestInit) => Promise<Response>

/** Resend : POST https://api.resend.com/emails. Les erreurs ne portent ni la clé ni l'adresse. */
export function clientResend(cle: string, appel: Appel = (u, i) => fetch(u, i)): ClientMail {
  return {
    async envoyer(mail) {
      let reponse: Response
      try {
        reponse = await appel('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: mail.de,
            to: [mail.a],
            subject: mail.sujet,
            text: mail.texte,
            ...(mail.entetes && { headers: mail.entetes }),
          }),
        })
      } catch {
        throw new Error('resend-injoignable')
      }
      if (!reponse.ok) throw new Error(`resend-refus-${reponse.status}`)
    },
  }
}

/** Ne part nulle part. Journalise seulement qu'un envoi aurait eu lieu : ni adresse, ni texte. */
export function clientSansEnvoi(journaliser: (ligne: string) => void = console.log): ClientMail {
  return {
    async envoyer() {
      journaliser(JSON.stringify({ message: 'rappel-non-envoye', raison: 'pas-de-cle-resend' }))
    },
  }
}

let fabriqueInjectee: ((env: Env) => ClientMail) | null = null

/** Pour les tests : impose le client (un faux), ou `null` pour revenir au choix normal. */
export function definirClientMail(fabrique: ((env: Env) => ClientMail) | null): void {
  fabriqueInjectee = fabrique
}

export function clientMailPour(env: Env): ClientMail {
  if (fabriqueInjectee) return fabriqueInjectee(env)
  const cle = (env as { RESEND_API_KEY?: string }).RESEND_API_KEY
  return cle ? clientResend(cle) : clientSansEnvoi()
}
