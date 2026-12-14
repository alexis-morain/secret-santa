import { createContext, useContext } from 'react'
import { creerClientTirages, type ClientTirages } from './tirages'

/** Le client des liens courts ; les tests y mettent un faux serveur. */
export const ContexteTirages = createContext<ClientTirages>(creerClientTirages())

export const useTirages = (): ClientTirages => useContext(ContexteTirages)
