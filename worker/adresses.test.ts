import { describe, expect, it } from 'vitest'
import { empreinteAdresse } from './adresses'

describe('empreinte d’une adresse pour le plafond global', () => {
  it('est un SHA-256 hexadécimal, sans rien de lisible', async () => {
    const e = await empreinteAdresse('Zoe@Exemple.test', 'sel')
    expect(e).toMatch(/^[0-9a-f]{64}$/)
    expect(e).not.toContain('zoe')
  })

  it('ne dépend ni de la casse ni des espaces autour', async () => {
    expect(await empreinteAdresse('  Zoe@Exemple.TEST ', 'sel')).toBe(
      await empreinteAdresse('zoe@exemple.test', 'sel'),
    )
  })

  it('dépend du sel et de l’adresse', async () => {
    const a = await empreinteAdresse('zoe@exemple.test', 'sel1')
    expect(await empreinteAdresse('zoe@exemple.test', 'sel2')).not.toBe(a)
    expect(await empreinteAdresse('autre@exemple.test', 'sel1')).not.toBe(a)
  })
})
