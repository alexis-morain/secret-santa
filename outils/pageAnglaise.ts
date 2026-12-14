import type { Plugin } from 'vite'

/** Doit rester égal à en.titrePage (test dans pageAnglaise.test.ts). */
export const TITRE_EN = 'Secret Santa: draw names with friends, no account'
const DESCRIPTION_EN =
  'Draw names for your Secret Santa online: exclusions for couples, one encrypted link per person, party mode on a single phone, or everyone signing up from a link. Free, no account, no name is readable by a server.'

/** La page d'entrée en anglais : même application, langue, titre et description traduits. */
export function traduireHtml(html: string): string {
  const etapes: [RegExp, string, string][] = [
    [/<html lang="fr">/, '<html lang="en">', 'langue'],
    [/<title>[^<]*<\/title>/, `<title>${TITRE_EN}</title>`, 'titre'],
    [/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${DESCRIPTION_EN}$2`, 'description'],
  ]
  return etapes.reduce((page, [motif, remplacement, nom]) => {
    if (!motif.test(page)) throw new Error(`Page anglaise : ${nom} introuvable dans index.html`)
    return page.replace(motif, remplacement)
  }, html)
}

/** Émet en/index.html au build : /secretsanta/en/ est alors une vraie page servie telle quelle. */
export function pageAnglaise(): Plugin {
  return {
    name: 'secret-santa:page-anglaise',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html']
      if (page?.type !== 'asset') throw new Error('Page anglaise : index.html absent du build')
      this.emitFile({
        type: 'asset',
        fileName: 'en/index.html',
        source: traduireHtml(String(page.source)),
      })
    },
  }
}
