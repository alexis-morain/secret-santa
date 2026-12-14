export function versBase64Url(octets: Uint8Array): string {
  let binaire = ''
  for (const octet of octets) binaire += String.fromCharCode(octet)
  return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** null si la chaîne n'est pas du base64url. */
export function depuisBase64Url(texte: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(texte)) return null
  try {
    const binaire = atob(texte.replace(/-/g, '+').replace(/_/g, '/'))
    return Uint8Array.from(binaire, (c) => c.charCodeAt(0))
  } catch {
    return null
  }
}
