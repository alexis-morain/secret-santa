import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  chiffrerMessage,
  dechiffrerMessage,
  deriverCleMessagerie,
  genererPaireMessagerie,
  type Emetteur,
} from '../../crypto/groupe'
import { useTextes } from '../../i18n/contexte'
import { Bouton, Champ } from '../commun/ui'
import { ErreurApi, type Derniers, type Fil } from './api'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { lireSauvegarde, memoriser, rattacherCible, type Entree } from './stockage'

interface Props {
  groupe: string
  jeton: string
  /** Ma clé privée de messagerie (je suis la cible du fil « de mon Santa »). */
  privee: string
  /** Id de ma cible : ce qui est compté et gardé pour le fil « à ma cible » ne vaut que pour elle. */
  cibleId: string
  /** Clé publique de ma cible, pour écrire au fil « à ma cible ». */
  cleCible: string | null
  /** Derniers numéros de mes fils, relus avec l'état du groupe. */
  derniers: Derniers | null
}

interface Ligne {
  n: number
  de: 'moi' | 'autre'
  texte: string | null
}

/**
 * Deux fils anonymes. « À ma cible » : j'écris avec une clé éphémère, ma cible ne sait pas
 * qui je suis. « De mon Santa » : je lis et je réponds avec la clé enregistrée à l'inscription.
 */
export function Messagerie({ groupe, jeton, privee, cibleId, cleCible, derniers }: Props) {
  const textes = useTextes()
  const t = textes.groupe
  const api = useApi()
  const [lignes, setLignes] = useState<Ligne[]>([])
  const [cle, setCle] = useState<CryptoKey | null>(null)
  const [illisible, setIllisible] = useState(false)
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [coupee, setCoupee] = useState(false)
  const [enCours, setEnCours] = useState(false)

  const derniersNumeros = derniers ?? { donne: 0, recu: 0 }
  // Ce qui était déjà lu à l'ouverture de la page : de quoi savoir quel fil a du nouveau.
  const [luAvant] = useState(() => {
    const e = lireSauvegarde(localStorage)[groupe]
    if (!e) return { donne: 0, recu: 0 }
    // Ma cible a peut-être changé : compteur et paire du fil « à ma cible » repartent à neuf.
    const rattachee = rattacherCible(e, cibleId)
    memoriser(localStorage, groupe, rattachee)
    return rattachee.lus ?? { donne: 0, recu: 0 }
  })
  const [lusVus, setLusVus] = useState(luAvant)
  const nouveaux = (f: Fil) => Math.max(0, derniersNumeros[f] - lusVus[f])
  // Le fil ouvert d'abord : celui qui a du nouveau, sinon celui de mon Santa.
  const [filInitial] = useState<Fil>(() =>
    derniersNumeros.recu <= luAvant.recu && derniersNumeros.donne > luAvant.donne
      ? 'donne'
      : 'recu',
  )
  const [fil, setFil] = useState<Fil | null>(filInitial)
  const nonLusAuDepart = Math.max(0, derniersNumeros[filInitial] - luAvant[filInitial])

  const majEntree = useCallback(
    (changement: (e: Entree) => Entree) => {
      const e = lireSauvegarde(localStorage)[groupe]
      if (e) memoriser(localStorage, groupe, changement(e))
    },
    [groupe],
  )

  const charger = useCallback(
    async (quel: Fil) => {
      try {
        const r = await api.lireMessages(groupe, jeton, quel)
        const entree = lireSauvegarde(localStorage)[groupe]
        let cleFil: CryptoKey | null = null
        let nonLisible = false
        if (r.cleSanta !== null) {
          if (quel === 'recu') {
            cleFil = await deriverCleMessagerie(privee, r.cleSanta)
          } else if (entree?.fil?.publique === r.cleSanta && cleCible) {
            cleFil = await deriverCleMessagerie(entree.fil.privee, cleCible)
          } else {
            nonLisible = true
          }
        }
        const moiEmetteur: Emetteur = quel === 'recu' ? 'cible' : 'santa'
        const autreEmetteur: Emetteur = quel === 'recu' ? 'santa' : 'cible'
        const toutes = await Promise.all(
          r.messages.map(async (m): Promise<Ligne> => {
            const de = m.sens === moiEmetteur ? 'moi' : 'autre'
            const clair = cleFil
              ? await dechiffrerMessage(
                  cleFil,
                  de === 'moi' ? moiEmetteur : autreEmetteur,
                  m.contenu,
                )
              : null
            return { n: m.n, de, texte: clair }
          }),
        )
        setCle(cleFil)
        setIllisible(nonLisible)
        setLignes(toutes)
        setCoupee(false)
        setErreur(null)
        const dernier = r.messages.at(-1)?.n ?? 0
        setLusVus((v) => ({ ...v, [quel]: dernier }))
        majEntree((e) => ({ ...e, lus: { ...(e.lus ?? { donne: 0, recu: 0 }), [quel]: dernier } }))
      } catch (e) {
        if (e instanceof ErreurApi && e.code === 'messagerie-desactivee') {
          setCoupee(true)
        } else {
          setErreur(texteErreur(textes, e))
        }
      }
    },
    [api, groupe, jeton, privee, cleCible, majEntree, textes],
  )

  // Le fil affiché se relit quand l'état du groupe annonce un nouveau message.
  const dernierDuFil = fil ? derniersNumeros[fil] : 0
  useEffect(() => {
    if (fil) void charger(fil)
  }, [charger, fil, dernierDuFil])

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    const message = texte.trim()
    if (!message || enCours || !fil) return
    setEnCours(true)
    setErreur(null)
    try {
      let cleEnvoi = cle
      let cleSanta: string | undefined
      if (fil === 'donne' && !cleEnvoi) {
        if (!cleCible) return
        const paire = await genererPaireMessagerie()
        cleEnvoi = await deriverCleMessagerie(paire.privee, cleCible)
        cleSanta = paire.publique
        majEntree((entree) => ({
          ...entree,
          fil: { privee: paire.privee, publique: paire.publique },
        }))
      }
      if (!cleEnvoi) return
      const contenu = await chiffrerMessage(cleEnvoi, fil === 'donne' ? 'santa' : 'cible', message)
      await api.ecrire(groupe, jeton, { fil, contenu, ...(cleSanta && { cleSanta }) })
      setTexte('')
      await charger(fil)
    } catch (e) {
      setErreur(texteErreur(textes, e))
    } finally {
      setEnCours(false)
    }
  }

  const autre = fil === 'recu' ? t.santa : t.cible
  const ecritureImpossible = fil === 'recu' && !cle && !illisible
  return (
    <section className="bloc messagerie" aria-labelledby="titre-messagerie">
      <h2 id="titre-messagerie">{t.msgTitre}</h2>
      <p className="aide">{t.msgAide}</p>
      <div className="onglets" role="group" aria-label={t.msgTitre}>
        {(['recu', 'donne'] as const).map((f) => (
          <Bouton key={f} variante="secondaire" aria-pressed={fil === f} onClick={() => setFil(f)}>
            {f === 'recu' ? t.filRecu : t.filDonne}
            {fil !== f && nouveaux(f) > 0 && (
              <span className="badge">{t.nouveaux(nouveaux(f))}</span>
            )}
          </Bouton>
        ))}
      </div>

      {!fil ? null : coupee ? (
        <p className="aide">{t.messagerieCoupee}</p>
      ) : (
        <>
          {fil === filInitial && nonLusAuDepart > 0 && (
            <p className="nouveau" role="status">
              {t.nouveaux(nonLusAuDepart)}
            </p>
          )}
          {illisible ? (
            <p className="message-erreur" role="alert">
              {t.filIllisible}
            </p>
          ) : lignes.length === 0 ? (
            <p className="aide">{ecritureImpossible ? t.santaPasEcrit : t.msgVide}</p>
          ) : (
            <ol className="fil-messages" aria-live="polite">
              {lignes.map((l) => (
                <li key={l.n} className={l.de === 'moi' ? 'message message-moi' : 'message'}>
                  <span className="message-auteur">{l.de === 'moi' ? t.moi : autre}</span>
                  <span className="message-texte">{l.texte ?? '…'}</span>
                </li>
              ))}
            </ol>
          )}
          {erreur && (
            <p className="message-erreur" role="alert">
              {erreur}
            </p>
          )}
          {/* Rien auquel répondre (le Santa n'a pas écrit) ou fil illisible : pas de champ, la raison est dite plus haut. */}
          {!illisible && !ecritureImpossible && (
            <form onSubmit={(e) => void envoyer(e)}>
              <Champ etiquette={t.messageEtiquette}>
                {(props) => (
                  <textarea
                    {...props}
                    maxLength={600}
                    value={texte}
                    onChange={(e) => setTexte(e.target.value)}
                  />
                )}
              </Champ>
              <Bouton variante="secondaire" type="submit" disabled={enCours}>
                {t.envoyer}
              </Bouton>
            </form>
          )}
        </>
      )}
    </section>
  )
}
