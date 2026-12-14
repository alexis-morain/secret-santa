import { createContext, useContext } from 'react'
import { creerClient, type Client } from './api'

/** Le client de l'API ; les tests y mettent un faux serveur. */
export const ContexteApi = createContext<Client>(creerClient())

export const useApi = (): Client => useContext(ContexteApi)
