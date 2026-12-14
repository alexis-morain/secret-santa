import { createContext, useContext } from 'react'
import { fr, type TextesBase } from './textes'

/** Les textes de la langue en cours. Sans fournisseur : français. */
export const ContexteTextes = createContext<TextesBase>(fr)

export function useTextes(): TextesBase {
  return useContext(ContexteTextes)
}
