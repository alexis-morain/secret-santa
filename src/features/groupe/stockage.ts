/**
 * Ce que ce navigateur retient des groupes du mode inscription : de quoi
 * revenir sans rouvrir son lien. Tout est déjà dans les liens, sauf la clé
 * éphémère du fil « à ma cible », qui n'existe qu'ici.
 */

export const CLE_STOCKAGE = 'secret-santa:inscription:v1'

export interface Moi {
  id: string
  jeton: string
  /** Clé privée de messagerie (PKCS#8, base64url). */
  privee: string
}

export interface Entree {
  kg: string
  /** Jeton d'organisateur, si ce navigateur a créé le groupe. */
  organisateur?: string
  moi?: Moi
  /** Paire éphémère du fil que j'ouvre comme Santa : perdue, ce fil ne se relit plus. */
  fil?: { privee: string; publique: string }
  /** Dernier numéro lu dans chacun de mes deux fils. */
  lus?: { donne: number; recu: number }
}

export type Sauvegarde = Record<string, Entree>

const GROUPE = /^[A-Za-z0-9_-]{22}$/
const base64url = (v: unknown, min: number, max: number): v is string =>
  typeof v === 'string' && v.length >= min && v.length <= max && /^[A-Za-z0-9_-]+$/.test(v)

function entreeValide(v: unknown): Entree | null {
  if (typeof v !== 'object' || v === null) return null
  const e = v as Record<string, unknown>
  if (!base64url(e.kg, 43, 43)) return null
  const sortie: Entree = { kg: e.kg }
  if (e.organisateur !== undefined) {
    if (!base64url(e.organisateur, 43, 43)) return null
    sortie.organisateur = e.organisateur
  }
  if (e.moi !== undefined) {
    const m = e.moi as Record<string, unknown> | null
    if (
      typeof m !== 'object' ||
      m === null ||
      typeof m.id !== 'string' ||
      !/^[0-9a-f]{24}$/.test(m.id) ||
      !base64url(m.jeton, 43, 43) ||
      !base64url(m.privee, 100, 300)
    ) {
      return null
    }
    sortie.moi = { id: m.id, jeton: m.jeton, privee: m.privee }
  }
  if (e.fil !== undefined) {
    const f = e.fil as Record<string, unknown> | null
    if (
      typeof f !== 'object' ||
      f === null ||
      !base64url(f.privee, 100, 300) ||
      !base64url(f.publique, 87, 87)
    ) {
      return null
    }
    sortie.fil = { privee: f.privee, publique: f.publique }
  }
  if (e.lus !== undefined) {
    const l = e.lus as Record<string, unknown> | null
    if (
      typeof l !== 'object' ||
      l === null ||
      !Number.isInteger(l.donne) ||
      !Number.isInteger(l.recu)
    ) {
      return null
    }
    sortie.lus = { donne: l.donne as number, recu: l.recu as number }
  }
  return sortie
}

export function lireSauvegarde(stockage: Pick<Storage, 'getItem'>): Sauvegarde {
  try {
    const brut = stockage.getItem(CLE_STOCKAGE)
    if (!brut) return {}
    const valeur: unknown = JSON.parse(brut)
    if (typeof valeur !== 'object' || valeur === null) return {}
    const { version, groupes } = valeur as { version?: unknown; groupes?: unknown }
    if (version !== 1 || typeof groupes !== 'object' || groupes === null) return {}
    const sortie: Sauvegarde = {}
    for (const [id, e] of Object.entries(groupes)) {
      const entree = GROUPE.test(id) ? entreeValide(e) : null
      if (entree) sortie[id] = entree
    }
    return sortie
  } catch {
    return {}
  }
}

function ecrire(stockage: Pick<Storage, 'setItem'>, groupes: Sauvegarde): boolean {
  try {
    stockage.setItem(CLE_STOCKAGE, JSON.stringify({ version: 1, groupes }))
    return true
  } catch {
    return false
  }
}

/** false si le navigateur refuse de garder (navigation privée). */
export function memoriser(
  stockage: Pick<Storage, 'getItem' | 'setItem'>,
  groupe: string,
  entree: Entree,
): boolean {
  return ecrire(stockage, { ...lireSauvegarde(stockage), [groupe]: entree })
}

export function oublier(stockage: Pick<Storage, 'getItem' | 'setItem'>, groupe: string): void {
  const reste = Object.entries(lireSauvegarde(stockage)).filter(([id]) => id !== groupe)
  ecrire(stockage, Object.fromEntries(reste))
}
