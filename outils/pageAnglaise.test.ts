import { describe, expect, it } from 'vitest'
import { traduireHtml } from './pageAnglaise'

const html = `<!doctype html>
<html lang="fr">
  <head>
    <title>Secret Santa : tirage au sort entre amis, sans inscription</title>
    <meta
      name="description"
      content="Tire au sort ton Secret Santa en ligne : exclusions."
    />
    <script type="module" crossorigin src="/secretsanta/assets/index-abc.js"></script>
  </head>
</html>`

describe('traduireHtml', () => {
  it('passe la page en anglais sans toucher aux scripts', () => {
    const en = traduireHtml(html)
    expect(en).toContain('<html lang="en">')
    expect(en).toContain('<title>Secret Santa: draw names with friends, no sign-up</title>')
    expect(en).toMatch(/content="Draw names for your Secret Santa online/)
    expect(en).toContain('src="/secretsanta/assets/index-abc.js"')
    expect(en).not.toContain('Tire au sort')
  })

  it('échoue bruyamment si le HTML source change de forme', () => {
    expect(() => traduireHtml('<html lang="fr"></html>')).toThrow(/titre/)
  })
})
