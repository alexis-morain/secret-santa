import { env } from 'cloudflare:workers'
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lireOptions } from './options'
import { nomPartie } from './types'

const JOUR = 86_400_000
const DATE = new Date(Date.now() + 20 * JOUR).toISOString().slice(0, 10)
let n = 0
const partie = () => env.PARTIES.getByName(nomPartie('tg', '-100', `id${(n += 1)}`))

const base = {
  plateforme: 'tg' as const,
  chat: '-100',
  id: 'abc',
  organisateur: { id: '1', nom: 'Alice' },
  budget: '20 €',
  date: null as string | null,
  langue: 'fr' as const,
}

async function ouverte(date: string | null = null) {
  const p = partie()
  expect(await p.creer({ ...base, date })).toEqual({ ok: true })
  return p
}
const inscrire = async (p: ReturnType<typeof partie>, ...noms: string[]) => {
  for (const [i, nom] of noms.entries()) {
    expect(await p.rejoindre({ id: String(i + 1), nom, langue: 'fr' })).toMatchObject({ ok: true })
  }
}

afterEach(() => vi.useRealTimers())

describe('options de /secretsanta', () => {
  const t = Date.parse('2026-12-15T10:00:00Z') // date figée : les options se jugent par rapport à `maintenant`

  it('budget libre et date dans les deux formats', () => {
    expect(lireOptions('20 € 2026-12-24', t)).toMatchObject({ budget: '20 €', date: '2026-12-24' })
    expect(lireOptions('24/12/2026 15 euros', t)).toMatchObject({
      budget: '15 euros',
      date: '2026-12-24',
    })
    expect(lireOptions('', t)).toEqual({
      budget: null,
      date: null,
      dateRefusee: false,
      aide: false,
    })
  })

  it('une date séparée (Discord) compte aussi', () => {
    expect(lireOptions('20 €', t, '2026-12-24')).toMatchObject({
      budget: '20 €',
      date: '2026-12-24',
    })
  })

  it('refuse une date passée ou absurde, sans planter', () => {
    expect(lireOptions('2020-01-01', t)).toMatchObject({ date: null, dateRefusee: true })
    expect(lireOptions('2026-02-31', t)).toMatchObject({ date: null, dateRefusee: true })
    expect(lireOptions('40/13/2026', t)).toMatchObject({ date: null, dateRefusee: true })
  })

  it('« aide » ou « help » demande l’aide', () => {
    expect(lireOptions('aide', t).aide).toBe(true)
    expect(lireOptions('HELP', t).aide).toBe(true)
  })

  it('un budget est court et sans caractères de contrôle ni chevrons', () => {
    const o = lireOptions(`${'x'.repeat(100)}\n<b>`, t)
    expect(o.budget!.length).toBeLessThanOrEqual(40)
    expect(lireOptions('<script> 10', t).budget).toBe('script 10')
  })
})

describe('Partie (Durable Object)', () => {
  it('se crée une fois, avec son organisateur ; état lisible', async () => {
    const p = await ouverte(DATE)
    expect(await p.creer({ ...base })).toEqual({ ok: false, code: 'existe' })
    const e = await p.etat()
    expect(e).toMatchObject({
      organisateur: { id: '1', nom: 'Alice' },
      budget: '20 €',
      date: DATE,
      etat: 'ouverte',
      inscrits: [],
    })
  })

  it('un id inconnu n’écrit rien et se dit introuvable', async () => {
    const p = partie()
    expect(await p.etat()).toBeNull()
    expect(await p.rejoindre({ id: '1', nom: 'Zoé', langue: 'fr' })).toEqual({
      ok: false,
      code: 'introuvable',
    })
    const tables = await runInDurableObject(p, (_i, e) =>
      e.storage.sql
        .exec(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
        )
        .toArray(),
    )
    expect(tables).toEqual([])
  })

  it('s’inscrire et se retirer ; deux fois la même personne ne compte qu’une fois', async () => {
    const p = await ouverte()
    await p.rejoindre({ id: '7', nom: 'Zoé', langue: 'fr' })
    await p.rejoindre({ id: '7', nom: 'Zoé', langue: 'fr' })
    expect((await p.etat())!.inscrits.map((i) => i.nom)).toEqual(['Zoé'])
    expect(await p.quitter('7')).toMatchObject({ ok: true })
    expect((await p.etat())!.inscrits).toEqual([])
  })

  it('deux personnes de même prénom restent distinctes', async () => {
    const p = await ouverte()
    await p.rejoindre({ id: '1', nom: 'Alex', langue: 'fr' })
    await p.rejoindre({ id: '2', nom: 'alex', langue: 'fr' })
    const noms = (await p.etat())!.inscrits.map((i) => i.nom)
    expect(new Set(noms.map((x) => x.toLowerCase())).size).toBe(2)
  })

  it('50 inscrits au plus', async () => {
    const p = await ouverte()
    for (let i = 0; i < 50; i++) await p.rejoindre({ id: `u${i}`, nom: `P${i}`, langue: 'fr' })
    expect(await p.rejoindre({ id: 'u50', nom: 'P50', langue: 'fr' })).toEqual({
      ok: false,
      code: 'complet',
    })
  })

  it('seul l’organisateur tire et annule ; trois inscrits au moins', async () => {
    const p = await ouverte()
    await inscrire(p, 'Alice', 'Bob')
    expect(await p.tirer('1')).toEqual({ ok: false, code: 'trop-peu' })
    await inscrire(p, 'Alice', 'Bob', 'Chloé')
    expect(await p.tirer('2')).toEqual({ ok: false, code: 'interdit' })
    expect(await p.annuler('2')).toEqual({ ok: false, code: 'interdit' })
  })

  it('le tirage n’a ni soi-même ni doublon de cible, et donne les envois privés', async () => {
    const p = await ouverte()
    await inscrire(p, 'Alice', 'Bob', 'Chloé', 'David')
    const r = await p.tirer('1')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.envois).toHaveLength(4)
    const cibles = r.envois.map((e) => e.cible)
    expect(new Set(cibles).size).toBe(4)
    for (const e of r.envois) expect(e.cible).not.toBe(e.nom)
    expect((await p.etat())!.etat).toBe('tiree')
    expect(await p.tirer('1')).toEqual({ ok: false, code: 'tiree' })
    expect(await p.rejoindre({ id: '9', nom: 'Tard', langue: 'fr' })).toEqual({
      ok: false,
      code: 'tiree',
    })
    expect(await p.quitter('1')).toEqual({ ok: false, code: 'tiree' })
  })

  it('l’état public ne contient jamais une paire', async () => {
    const p = await ouverte()
    await inscrire(p, 'Alice', 'Bob', 'Chloé')
    const r = await p.tirer('1')
    expect(r.ok).toBe(true)
    const e = JSON.stringify(await p.etat())
    expect(e).not.toContain('cible')
  })

  it('suit qui a reçu son message, et propose de renvoyer les autres', async () => {
    const p = await ouverte()
    await inscrire(p, 'Alice', 'Bob', 'Chloé')
    await p.tirer('1')
    await p.marquerEnvoye('1')
    await p.marquerEnvoye('2')
    const rest = await p.aRenvoyer('1')
    expect(rest.ok && rest.envois.map((e) => e.id)).toEqual(['3'])
    expect(await p.aRenvoyer('2')).toEqual({ ok: false, code: 'interdit' })
    await p.marquerEnvoye('3')
    const fin = await p.aRenvoyer('1')
    expect(fin.ok && fin.envois).toEqual([])
  })

  it('annuler avant le tirage ; plus rien ensuite', async () => {
    const p = await ouverte()
    await inscrire(p, 'Alice', 'Bob', 'Chloé')
    expect(await p.annuler('1')).toMatchObject({ ok: true })
    expect((await p.etat())!.etat).toBe('annulee')
    expect(await p.rejoindre({ id: '9', nom: 'Tard', langue: 'fr' })).toEqual({
      ok: false,
      code: 'annulee',
    })
    expect(await p.tirer('1')).toEqual({ ok: false, code: 'annulee' })
  })

  it('garde la référence du message public', async () => {
    const p = await ouverte()
    await p.definirMessage('555')
    expect((await p.etat())!.messageRef).toBe('555')
  })

  it('efface tout 30 jours après la date, ou 60 jours après la création sans date', async () => {
    const avec = await ouverte(DATE)
    const sans = await ouverte(null)
    const t0 = Date.now()
    expect(await runInDurableObject(avec, (_i, e) => e.storage.getAlarm())).toBe(
      Date.parse(`${DATE}T00:00:00Z`) + 31 * JOUR,
    )
    const alarmeSans = await runInDurableObject(sans, (_i, e) => e.storage.getAlarm())
    expect(alarmeSans).toBeGreaterThanOrEqual(t0 + 60 * JOUR - 5000)
    expect(alarmeSans).toBeLessThanOrEqual(t0 + 60 * JOUR + 5000)
    vi.useFakeTimers({ toFake: ['Date'], now: t0 + 61 * JOUR })
    await runDurableObjectAlarm(sans)
    expect(await sans.etat()).toBeNull()
    expect(await avec.etat()).not.toBeNull()
  })

  it('une date déjà passée au moment de créer garde au moins 30 jours', async () => {
    const p = partie()
    const hier = new Date(Date.now() - JOUR).toISOString().slice(0, 10)
    await p.creer({ ...base, date: hier })
    const a = await runInDurableObject(p, (_i, e) => e.storage.getAlarm())
    expect(a).toBeGreaterThan(Date.now())
  })
})
