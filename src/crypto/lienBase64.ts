import type { Mission } from '../domain/evenement'

/**
 * Format des liens de décembre 2025 : JSON encodé en Base64 dans `?data=`.
 * Lisible par n'importe qui, gardé uniquement pour relire les anciens liens.
 */
export function encoderBase64(mission: Mission): string {
  const octets = new TextEncoder().encode(JSON.stringify(mission))
  let binaire = ''
  for (const octet of octets) binaire += String.fromCharCode(octet)
  return btoa(binaire)
}

export function decoderBase64(code: string): Mission | null {
  try {
    const binaire = atob(code)
    const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0))
    const valeur: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(octets))
    return estMission(valeur) ? valeur : null
  } catch {
    return null
  }
}

function estMission(valeur: unknown): valeur is Mission {
  return (
    typeof valeur === 'object' &&
    valeur !== null &&
    'pour' in valeur &&
    typeof valeur.pour === 'string'
  )
}
