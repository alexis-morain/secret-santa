import { useTextes } from '../../i18n/contexte'

export function PiedDePage() {
  const { pied } = useTextes()
  return (
    <footer className="pied">
      {pied.avant}
      <a
        href="https://www.linkedin.com/in/alexis-morain/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Alexis Morain
      </a>
      {pied.apres}
      <a
        href="https://github.com/alexis-morain/secret-santa"
        target="_blank"
        rel="noopener noreferrer"
      >
        {pied.code}
      </a>
      {pied.fin}
    </footer>
  )
}
