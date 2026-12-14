import { describe, expect, it } from 'vitest'
import { chiffrerMission, dechiffrerMission } from './lienChiffre'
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
