import { describe, expect, it } from 'vitest'
import {
  chiffrerMission,
  chiffrerMissionCourte,
  rechiffrerMissionCourte,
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
    expect(octets).not.toContain('Chez Maman')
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
    expect(octets).not.toContain('Chez Maman')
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

describe('remplissage des liens courts (le serveur ne voit pas la longueur des prénoms)', () => {
  const octets = (donnees: string) => atob(donnees.replace(/-/g, '+').replace(/_/g, '/')).length
  const avec = (de: string, pour: string): Mission => ({
    de,
    pour,
    date: '',
    lieu: '',
    budget: '',
    notes: '',
  })

  it('donne des textes chiffrés de même taille à des prénoms de longueurs différentes', async () => {
    const court = await chiffrerMissionCourte(avec('Al', 'Bo'))
    const long = await chiffrerMissionCourte(
      avec('Marie-Charlotte Delacroix-Beaumont', 'Jean-Baptiste de la Roche-Foucauld'),
    )
    expect(court.donnees.length).toBe(long.donnees.length)
  })

  it('arrondit le clair à 256, 512, 1024, 2048 ou 4096 octets (+ vecteur 12 et étiquette 16)', async () => {
    const taille = async (notes: number) =>
      octets((await chiffrerMissionCourte({ ...avec('A', 'B'), notes: 'x'.repeat(notes) })).donnees)
    expect(await taille(0)).toBe(256 + 28)
    expect(await taille(300)).toBe(512 + 28)
    expect(await taille(600)).toBe(1024 + 28)
    expect(await taille(1500)).toBe(2048 + 28)
    expect(await taille(3000)).toBe(4096 + 28)
  })

  it('relit la mission remplie, telle quelle', async () => {
    const m = avec('Zoé', 'Bastien')
    const { cle, donnees } = await chiffrerMissionCourte(m)
    expect(await dechiffrerMissionCourte(cle, donnees)).toEqual(m)
  })

  it('ne remplit pas au-delà de 4 Ko : une mission énorme garde sa taille réelle', async () => {
    const enorme = { ...avec('A', 'B'), notes: 'x'.repeat(5000) }
    const { donnees } = await chiffrerMissionCourte(enorme)
    expect(octets(donnees)).toBeGreaterThan(4096 + 28)
  })

  it('un lien « #1. » rempli par une autre version reste lisible (déchiffrement tolérant)', async () => {
    const mission = avec('Alice', 'Bastien')
    const cle = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt'])
    const vecteur = crypto.getRandomValues(new Uint8Array(12))
    const clair = new TextEncoder().encode(JSON.stringify(mission).padEnd(512, ' '))
    const chiffre = new Uint8Array(
      await crypto.subtle.encrypt(
        {
          name: 'AES-GCM',
          iv: vecteur,
          additionalData: new TextEncoder().encode('secret-santa/lien/v1'),
        },
        cle,
        clair,
      ),
    )
    const donnees = new Uint8Array(vecteur.length + chiffre.length)
    donnees.set(vecteur)
    donnees.set(chiffre, vecteur.length)
    const b64 = (o: Uint8Array) =>
      btoa(String.fromCharCode(...o))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    const brute = new Uint8Array(await crypto.subtle.exportKey('raw', cle))
    expect(await dechiffrerMission(`1.${b64(brute)}.${b64(donnees)}`)).toEqual(mission)
  })
})

describe('rechiffrer une mission courte avec une clé existante', () => {
  it('garde la clé du lien : la nouvelle mission se lit avec la même clé', async () => {
    const { cle, donnees } = await chiffrerMissionCourte(mission)
    const nouvelle: Mission = { ...mission, pour: 'Nouveau', changee: true }
    const autres = await rechiffrerMissionCourte(nouvelle, cle)
    expect(await dechiffrerMissionCourte(cle, autres)).toEqual(nouvelle)
    expect(autres).not.toBe(donnees)
  })

  it('remplit au même palier qu’un chiffrement neuf (le serveur ne lit pas la taille)', async () => {
    const { cle, donnees } = await chiffrerMissionCourte({ pour: 'A' })
    const autres = await rechiffrerMissionCourte({ pour: 'Un prénom nettement plus long' }, cle)
    expect(autres.length).toBe(donnees.length)
  })

  it('utilise un vecteur neuf à chaque fois', async () => {
    const { cle } = await chiffrerMissionCourte(mission)
    expect(await rechiffrerMissionCourte(mission, cle)).not.toBe(
      await rechiffrerMissionCourte(mission, cle),
    )
  })

  it('refuse une clé illisible', async () => {
    await expect(rechiffrerMissionCourte(mission, 'trop-court')).rejects.toThrow()
  })
})

describe('le champ « changee » d’une mission', () => {
  it('traverse le chiffrement des deux formes de lien', async () => {
    const m: Mission = { ...mission, changee: true }
    expect(await dechiffrerMission(await chiffrerMission(m))).toEqual(m)
    const { cle, donnees } = await chiffrerMissionCourte(m)
    expect(await dechiffrerMissionCourte(cle, donnees)).toEqual(m)
  })
})
