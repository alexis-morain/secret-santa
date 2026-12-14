import { describe, expect, it } from 'vitest'
import {
  fragmentInvitation,
  fragmentOrganisateur,
  fragmentPerso,
  fragmentRappel,
} from './fragments'
import { lireLienGroupe } from './liens'

const G = 'AbCdEfGhIjKlMnOpQrStUv'
const KG = 'k'.repeat(43)
const JETON = 'j'.repeat(43)
const ID = '0123456789abcdef01234567'
const PRIVEE = 'p'.repeat(184)

describe('liens du mode inscription', () => {
  it('relit une invitation', () => {
    expect(lireLienGroupe(`#${fragmentInvitation({ groupe: G, kg: KG })}`)).toEqual({
      type: 'invitation',
      groupe: G,
      kg: KG,
    })
  })

  it('relit un lien personnel', () => {
    const creds = { groupe: G, kg: KG, participant: ID, jeton: JETON, privee: PRIVEE }
    expect(lireLienGroupe(`#${fragmentPerso(creds)}`)).toEqual({ type: 'perso', ...creds })
  })

  it('relit un lien d’organisateur', () => {
    const creds = { groupe: G, kg: KG, jeton: JETON }
    expect(lireLienGroupe(`#${fragmentOrganisateur(creds)}`)).toEqual({
      type: 'organisateur',
      ...creds,
    })
  })

  it('ignore ce qui n’est pas un lien de groupe, même coupé ou modifié', () => {
    for (const h of [
      '',
      '#',
      '#atelier',
      '#1.abc.def',
      `#g.${G}`,
      `#g.${G}.${KG}.en-trop`,
      `#g.court.${KG}`,
      `#g.${G}.court`,
      `#p.${G}.${KG}`,
      `#p.${G}.pas-un-id.${JETON}.${KG}.${PRIVEE}`,
      `#o.${G}.${JETON}`,
      `#x.${G}.${KG}`,
    ]) {
      expect(lireLienGroupe(h), h).toBeNull()
    }
  })

  it('relit un lien de désinscription des rappels', () => {
    const creds = { groupe: G, participant: ID, jeton: JETON }
    expect(lireLienGroupe(`#${fragmentRappel(creds)}`)).toEqual({ type: 'rappel', ...creds })
    for (const h of [
      `#r.${G}.${ID}`,
      `#r.${G}.pas-un-id.${JETON}`,
      `#r.${G}.${ID}.court`,
      `#r.${G}.${ID}.${JETON}.x`,
    ]) {
      expect(lireLienGroupe(h), h).toBeNull()
    }
  })
})
