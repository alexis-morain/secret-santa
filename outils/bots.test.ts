// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { installerDiscord } from './discord-commandes'
import { installerTelegram } from './telegram-webhook'

const ok = () => Response.json({ ok: true, result: true })

describe('telegram-webhook', () => {
  it('pose le webhook avec le secret, les mises à jour utiles, puis les commandes fr et en', async () => {
    const appel = vi.fn(async () => ok())
    await installerTelegram({
      jeton: 'JETON-TG',
      secret: 'SECRET-WH',
      url: 'https://exemple.test/secretsanta/api/telegram',
      appel,
    })
    const [premier = ['', {}] as unknown as [string, RequestInit], ...autres] = appel.mock
      .calls as unknown as [string, RequestInit][]
    expect(premier[0]).toBe('https://api.telegram.org/botJETON-TG/setWebhook')
    expect(JSON.parse(premier[1].body as string)).toEqual({
      url: 'https://exemple.test/secretsanta/api/telegram',
      secret_token: 'SECRET-WH',
      allowed_updates: ['message', 'callback_query'],
    })
    const commandes = autres
      .filter(([u]) => u.endsWith('/setMyCommands'))
      .map(([, i]) => JSON.parse(i.body as string))
    expect(commandes.map((c) => c.language_code ?? 'defaut')).toEqual(['defaut', 'en'])
    for (const c of commandes)
      expect(c.commands.map((x: { command: string }) => x.command)).toEqual([
        'secretsanta',
        'help',
        'start',
      ])
  })

  it('une erreur de Telegram est dite sans jamais montrer le jeton ni le secret', async () => {
    const appel = vi.fn(async () =>
      Response.json({ ok: false, description: 'Unauthorized' }, { status: 401 }),
    )
    const erreur = await installerTelegram({
      jeton: 'JETON-TG',
      secret: 'SECRET-WH',
      url: 'https://x.test/y',
      appel,
    }).catch((e: Error) => e)
    expect(erreur).toBeInstanceOf(Error)
    expect((erreur as Error).message).toContain('setWebhook')
    expect((erreur as Error).message).not.toMatch(/JETON-TG|SECRET-WH/)
  })

  it('refuse une adresse qui n’est pas en https, ou un secret trop court', async () => {
    const appel = vi.fn(async () => ok())
    await expect(
      installerTelegram({ jeton: 'j', secret: 'abcdefgh1234', url: 'http://x.test', appel }),
    ).rejects.toThrow(/https/)
    await expect(
      installerTelegram({ jeton: 'j', secret: 'court', url: 'https://x.test', appel }),
    ).rejects.toThrow(/secret/)
    expect(appel).not.toHaveBeenCalled()
  })
})

describe('discord-commandes', () => {
  it('enregistre la commande slash globale /secretsanta avec budget et date, en fr et en', async () => {
    const appel = vi.fn(async () => Response.json([{ id: '1' }]))
    await installerDiscord({ jeton: 'JETON-DC', applicationId: '1234567890', appel })
    const [url, init] = appel.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://discord.com/api/v10/applications/1234567890/commands')
    expect(init.method).toBe('PUT')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bot JETON-DC')
    const corps = JSON.parse(init.body as string)
    expect(corps).toHaveLength(1)
    expect(corps[0].name).toBe('secretsanta')
    expect(corps[0].options.map((o: { name: string; type: number }) => [o.name, o.type])).toEqual([
      ['budget', 3],
      ['date', 3],
      ['langue', 3],
    ])
    const langue = corps[0].options[2]
    expect(langue.choices.map((c: { value: string }) => c.value)).toEqual(['fr', 'en'])
    expect(corps[0].options.every((o: { required?: boolean }) => !o.required)).toBe(true)
    expect(corps[0].description_localizations['en-GB']).toBeTruthy()
    expect(corps[0].description.length).toBeLessThanOrEqual(100)
  })

  it('une erreur de Discord est dite sans montrer le jeton', async () => {
    const appel = vi.fn(
      async () => new Response('{"message":"401: Unauthorized"}', { status: 401 }),
    )
    const erreur = await installerDiscord({
      jeton: 'JETON-DC',
      applicationId: '1234567890',
      appel,
    }).catch((e: Error) => e)
    expect((erreur as Error).message).toContain('401')
    expect((erreur as Error).message).not.toContain('JETON-DC')
  })

  it('refuse un identifiant d’application qui n’est pas numérique', async () => {
    const appel = vi.fn()
    await expect(installerDiscord({ jeton: 'j', applicationId: '../x', appel })).rejects.toThrow(
      /application/,
    )
    expect(appel).not.toHaveBeenCalled()
  })
})
