import { createContext, useContext } from 'react'
import { fr, type Textes } from './textes'

/** Les textes de la langue en cours. Sans fournisseur : français. */
export const ContexteTextes = createContext<Textes>(fr)

export function useTextes(): Textes {
  return useContext(ContexteTextes)
}
