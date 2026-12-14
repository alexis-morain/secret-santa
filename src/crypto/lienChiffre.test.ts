import { describe, expect, it } from 'vitest'
import {
  chiffrerMission,
  chiffrerMissionCourte,
  dechiffrerMission,
  dechiffrerMissionCourte,
} from './lienChiffre'
import type { Mission } from '../domain/evenement'

const mission: Mission = {
  de: 'Bastien',
  pour: 'Zoé Ñúñez 🎁',
  date: '2026-12-21',
  lieu: 'Chez Maman',
  budget: '20 €',
  notes: 'Pas de chocolat.\n'.repeat(40),
}

describe('liens chiffrés', () => {
  it('relit ce qu’il a chiffré', async () => {
    const fragment = await chiffrerMission(mission)
    expect(await dechiffrerMission(fragment)).toEqual(mission)
  })

  it('ne laisse rien de lisible dans le lien, même décodé', async () => {
    const fragment = await chiffrerMission(mission)
    expect(fragment).toMatch(/^1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
    const octets = fragment
      .split('.')
      .slice(1)
      .map((p) => atob(p.replace(/-/g, '+').replace(/_/g, '/')))
      .join('')
    expect(octets).not.toContain('Zo')
    expect(octets).not.toContain('pour')
  })

  it('utilise une clé et un vecteur neufs à chaque lien', async () => {
    const a = await chiffrerMission(mission)
    const b = await chiffrerMission(mission)
    expect(a).not.toBe(b)
    expect(a.split('.')[1]).not.toBe(b.split('.')[1])
  })

  it('refuse un lien modifié, une mauvaise clé ou un format inconnu', async () => {
    const fragment = await chiffrerMission(mission)
    const [version, cle, donnees] = fragment.split('.') as [string, string, string]
    const altere = donnees.slice(0, -2) + (donnees.endsWith('AA') ? 'BB' : 'AA')
    const autre = (await chiffrerMission(mission)).split('.')[1] ?? ''
    expect(await dechiffrerMission(`${version}.${cle}.${altere}`)).toBeNull()
    expect(await dechiffrerMission(`${version}.${autre}.${donnees}`)).toBeNull()
    expect(await dechiffrerMission(`2.${cle}.${donnees}`)).toBeNull()
    expect(await dechiffrerMission('')).toBeNull()
    expect(await dechiffrerMission('1.abc')).toBeNull()
    expect(await dechiffrerMission('1.%%%.***')).toBeNull()
  })

  it('refuse un contenu déchiffré qui n’est pas une mission', async () => {
    const fragment = await chiffrerMission({ pas: 'une mission' } as unknown as Mission)
    expect(await dechiffrerMission(fragment)).toBeNull()
  })
})

describe('mission à lien court (texte chiffré gardé par le serveur, clé dans le fragment)', () => {
  it('sépare la clé (22 caractères) du texte chiffré, et relit la mission', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    expect(cle).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(donnees).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await dechiffrerMissionCourte(cle, donnees)).toEqual(mission)
  })

  it('ne laisse aucun nom lisible dans le texte envoyé au serveur', async () => {
    const { donnees } = await chiffrerMissionCourte(mission)
    const octets = atob(donnees.replace(/-/g, '+').replace(/_/g, '/'))
    expect(octets).not.toContain('Zo')
    expect(octets).not.toContain('Bastien')
    expect(donnees).not.toContain('Bastien')
  })

  it('utilise une clé et un vecteur neufs à chaque fois', async () => {
    const a = await chiffrerMissionCourte(mission)
    const b = await chiffrerMissionCourte(mission)
    expect(a.cle).not.toBe(b.cle)
    expect(a.donnees).not.toBe(b.donnees)
  })

  it('rejette un texte modifié, une autre clé, une clé ou un texte illisibles', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    const altere = donnees.slice(0, -2) + (donnees.endsWith('AA') ? 'BB' : 'AA')
    expect(await dechiffrerMissionCourte(cle, altere)).toBeNull()
    const autre = (await chiffrerMissionCourte(mission)).cle
    expect(await dechiffrerMissionCourte(autre, donnees)).toBeNull()
    expect(await dechiffrerMissionCourte('court', donnees)).toBeNull()
    expect(await dechiffrerMissionCourte(cle, '')).toBeNull()
    expect(await dechiffrerMissionCourte(cle, '***')).toBeNull()
  })

  it('ne se confond pas avec un lien « #1. » : le contexte authentifié diffère', async () => {
    const long = await chiffrerMission(mission)
    const [, cle, donnees] = long.split('.') as [string, string, string]
    expect(await dechiffrerMissionCourte(cle, donnees)).toBeNull()
  })

  it('reste dans la limite de 4 Ko par mission même avec note et idée longues', async () => {
    const grosse: Mission = { ...mission, notes: 'x'.repeat(600), envie: 'y'.repeat(300) }
    const { donnees } = await chiffrerMissionCourte(grosse)
    expect(donnees.length).toBeLessThan(5462)
  })
})
