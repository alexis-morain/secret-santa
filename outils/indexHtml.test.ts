import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const html = readFileSync('index.html', 'utf8')

describe('index.html : premier écran', () => {
  it('précharge la police du titre (Libre Franklin 700), avec crossorigin', () => {
    const lien = /<link[^>]*rel="preload"[^>]*as="font"[^>]*>/.exec(html)?.[0] ?? ''
    expect(lien).toContain('libre-franklin-latin-700-normal.woff2')
    expect(lien).toContain('type="font/woff2"')
    expect(lien).toMatch(/\scrossorigin[\s/>]/)
  })

  it('précharge aussi l’image du premier écran', () => {
    expect(html).toMatch(/rel="preload"\s+as="image"[^>]*carte-foret\.webp/)
  })
})
