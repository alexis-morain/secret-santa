import { beforeEach } from 'vitest'
import { definirAppelTurnstile } from './turnstile'

// Par défaut, aucun test n'appelle Cloudflare : siteverify répond « valide » pour le jeton « bon ».
beforeEach(() => {
  definirAppelTurnstile(async (_url, init) =>
    Response.json({
      success: new URLSearchParams(String(init.body)).get('response') === 'bon',
      hostname: 'example.com',
    }),
  )
})
