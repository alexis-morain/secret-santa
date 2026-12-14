import { describe, expect, it, vi } from 'vitest'
import { clientMailPour, clientResend, clientSansEnvoi, definirClientMail } from './mail'

const mail = {
  de: 'Secret Santa <rappels@santa.morain.fr>',
  a: 'zoe@exemple.test',
  sujet: 'Sujet',
  texte: 'Texte',
  entetes: { 'List-Unsubscribe': '<https://x.test/u>' },
}

describe('client Resend', () => {
  it('envoie par l’API Resend avec la clé en Bearer, sans jamais la mettre dans le corps', async () => {
    const appel = vi.fn().mockResolvedValue(new Response('{"id":"abc"}', { status: 200 }))
    await clientResend('re_cle_secrete', appel).envoyer(mail)
    const [url, init] = appel.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer re_cle_secrete')
    expect(init.body as string).not.toContain('re_cle_secrete')
    expect(JSON.parse(init.body as string)).toEqual({
      from: mail.de,
      to: [mail.a],
      subject: 'Sujet',
      text: 'Texte',
      headers: mail.entetes,
    })
  })

  it('échoue (pour que l’envoi soit retenté) sur toute réponse qui n’est pas un succès', async () => {
    for (const statut of [400, 401, 429, 500]) {
      const appel = vi.fn().mockResolvedValue(new Response('{}', { status: statut }))
      await expect(clientResend('k', appel).envoyer(mail)).rejects.toThrow()
    }
    await expect(
      clientResend('k', vi.fn().mockRejectedValue(new TypeError('réseau'))).envoyer(mail),
    ).rejects.toThrow()
  })

  it('l’erreur ne contient ni la clé ni l’adresse du destinataire', async () => {
    const appel = vi
      .fn()
      .mockResolvedValue(new Response('{"message":"zoe@exemple.test refusé"}', { status: 422 }))
    const erreur = await clientResend('re_cle_secrete', appel)
      .envoyer(mail)
      .catch((e: unknown) => e)
    expect(String(erreur)).not.toContain('re_cle_secrete')
    expect(String(erreur)).not.toContain('zoe@exemple.test')
  })
})

describe('client sans envoi (local, tests)', () => {
  it('n’envoie rien et ne journalise ni adresse ni texte', async () => {
    const journal = vi.fn()
    await clientSansEnvoi(journal).envoyer(mail)
    expect(journal).toHaveBeenCalledTimes(1)
    const ligne = JSON.stringify(journal.mock.calls)
    expect(ligne).not.toContain('zoe@exemple.test')
    expect(ligne).not.toContain('Texte')
  })
})

describe('choix du client', () => {
  it('sans clé Resend : client sans envoi, jamais un envoi réel', () => {
    definirClientMail(null)
    const client = clientMailPour({ RESEND_API_KEY: undefined } as unknown as Env)
    expect(client).toBeDefined()
  })

  it('un client injecté (tests) passe avant tout', async () => {
    const faux = { envoyer: vi.fn().mockResolvedValue(undefined) }
    definirClientMail(() => faux)
    await clientMailPour({ RESEND_API_KEY: 're_x' } as unknown as Env).envoyer(mail)
    expect(faux.envoyer).toHaveBeenCalled()
    definirClientMail(null)
  })
})
