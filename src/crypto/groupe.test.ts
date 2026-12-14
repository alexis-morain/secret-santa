import { describe, expect, it } from 'vitest'
import {
  chiffrerChamp,
  chiffrerMessage,
  dechiffrerChamp,
  dechiffrerMessage,
  deriverCleMessagerie,
  empreinteJeton,
  exporterCleGroupe,
  genererCleGroupe,
  genererJeton,
  genererPaireMessagerie,
  importerCleGroupe,
} from './groupe'
import { depuisBase64Url, versBase64Url } from './base64url'

describe('clé de groupe', () => {
  it('s’exporte en fragment base64url de 32 octets et se réimporte', async () => {
    const cle = await genererCleGroupe()
    const texte = await exporterCleGroupe(cle)
    expect(texte).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const relue = await importerCleGroupe(texte)
    expect(relue).not.toBeNull()
    const chiffre = await chiffrerChamp(cle, 'prenom', 'Zoé')
    expect(await dechiffrerChamp(relue!, 'prenom', chiffre)).toBe('Zoé')
  })

  it('génère une clé neuve à chaque appel', async () => {
    const a = await exporterCleGroupe(await genererCleGroupe())
    const b = await exporterCleGroupe(await genererCleGroupe())
    expect(a).not.toBe(b)
  })

  it('refuse un fragment qui n’est pas une clé', async () => {
    expect(await importerCleGroupe('')).toBeNull()
    expect(await importerCleGroupe('pas du base64 !')).toBeNull()
    expect(await importerCleGroupe(versBase64Url(new Uint8Array(16)))).toBeNull()
    expect(await importerCleGroupe(versBase64Url(new Uint8Array(33)))).toBeNull()
  })
})

describe('champs chiffrés par la clé de groupe', () => {
  it('relit ce qu’il a chiffré, Unicode compris', async () => {
    const cle = await genererCleGroupe()
    const texte = 'Un livre sur les 🎄 d’Ñúñez\net un thé'
    const chiffre = await chiffrerChamp(cle, 'idee', texte)
    expect(chiffre).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await dechiffrerChamp(cle, 'idee', chiffre)).toBe(texte)
  })

  it('ne laisse rien de lisible et change à chaque chiffrement', async () => {
    const cle = await genererCleGroupe()
    const a = await chiffrerChamp(cle, 'prenom', 'Bastien')
    const b = await chiffrerChamp(cle, 'prenom', 'Bastien')
    expect(a).not.toBe(b)
    const octets = String.fromCharCode(...(depuisBase64Url(a) ?? []))
    expect(octets).not.toContain('Bastien')
  })

  it('refuse un champ chiffré pour un autre usage', async () => {
    const cle = await genererCleGroupe()
    const chiffre = await chiffrerChamp(cle, 'prenom', 'Bastien')
    expect(await dechiffrerChamp(cle, 'idee', chiffre)).toBeNull()
    expect(await dechiffrerChamp(cle, 'evenement', chiffre)).toBeNull()
  })

  it('refuse une mauvaise clé, un champ altéré ou tronqué, un format illisible', async () => {
    const cle = await genererCleGroupe()
    const autre = await genererCleGroupe()
    const chiffre = await chiffrerChamp(cle, 'prenom', 'Bastien')
    expect(await dechiffrerChamp(autre, 'prenom', chiffre)).toBeNull()

    const octets = depuisBase64Url(chiffre)!
    const altere = octets.slice()
    altere[altere.length - 1] = (altere[altere.length - 1] ?? 0) ^ 1
    expect(await dechiffrerChamp(cle, 'prenom', versBase64Url(altere))).toBeNull()
    expect(await dechiffrerChamp(cle, 'prenom', versBase64Url(octets.slice(0, 20)))).toBeNull()
    expect(await dechiffrerChamp(cle, 'prenom', '')).toBeNull()
    expect(await dechiffrerChamp(cle, 'prenom', '***')).toBeNull()
  })
})

describe('jeton de participant', () => {
  it('est aléatoire, base64url de 32 octets', () => {
    const a = genererJeton()
    const b = genererJeton()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(b)
  })

  it('a une empreinte SHA-256 stable en hexadécimal, différente du jeton', async () => {
    const jeton = genererJeton()
    const e = await empreinteJeton(jeton)
    expect(e).toMatch(/^[0-9a-f]{64}$/)
    expect(await empreinteJeton(jeton)).toBe(e)
    expect(await empreinteJeton(genererJeton())).not.toBe(e)
  })

  it('suit le vecteur SHA-256 connu', async () => {
    // sha256("abc")
    expect(await empreinteJeton('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
})

describe('messagerie Santa ↔ cible', () => {
  it('donne la même clé aux deux côtés et relit les messages dans les deux sens', async () => {
    const cible = await genererPaireMessagerie()
    const santa = await genererPaireMessagerie() // éphémère
    const cleSanta = await deriverCleMessagerie(santa.privee, cible.publique)
    const cleCible = await deriverCleMessagerie(cible.privee, santa.publique)

    const question = await chiffrerMessage(cleSanta, 'santa', 'Quelle taille de gants ? 🧤')
    expect(await dechiffrerMessage(cleCible, 'santa', question)).toBe('Quelle taille de gants ? 🧤')
    const reponse = await chiffrerMessage(cleCible, 'cible', 'Du M, merci !')
    expect(await dechiffrerMessage(cleSanta, 'cible', reponse)).toBe('Du M, merci !')
  })

  it('exporte des clés publiques P-256 brutes (65 octets) distinctes à chaque paire', async () => {
    const a = await genererPaireMessagerie()
    const b = await genererPaireMessagerie()
    expect(depuisBase64Url(a.publique)?.length).toBe(65)
    expect(a.publique).not.toBe(b.publique)
  })

  it('refuse un message renvoyé dans le mauvais sens (réflexion)', async () => {
    const cible = await genererPaireMessagerie()
    const santa = await genererPaireMessagerie()
    const cleSanta = await deriverCleMessagerie(santa.privee, cible.publique)
    const message = await chiffrerMessage(cleSanta, 'santa', 'Salut')
    expect(await dechiffrerMessage(cleSanta, 'cible', message)).toBeNull()
  })

  it('refuse un tiers, un message altéré et un format illisible', async () => {
    const cible = await genererPaireMessagerie()
    const santa = await genererPaireMessagerie()
    const tiers = await genererPaireMessagerie()
    const cleSanta = await deriverCleMessagerie(santa.privee, cible.publique)
    const cleTiers = await deriverCleMessagerie(tiers.privee, santa.publique)
    const message = await chiffrerMessage(cleSanta, 'santa', 'Salut')
    expect(await dechiffrerMessage(cleTiers, 'santa', message)).toBeNull()

    const octets = depuisBase64Url(message)!.slice()
    octets[15] = (octets[15] ?? 0) ^ 1
    expect(await dechiffrerMessage(cleSanta, 'santa', versBase64Url(octets))).toBeNull()
    expect(await dechiffrerMessage(cleSanta, 'santa', '!!')).toBeNull()
  })

  it('rejette une clé publique ou privée mal formée', async () => {
    const paire = await genererPaireMessagerie()
    await expect(deriverCleMessagerie(paire.privee, 'xx')).rejects.toThrow()
    await expect(deriverCleMessagerie('xx', paire.publique)).rejects.toThrow()
  })
})
