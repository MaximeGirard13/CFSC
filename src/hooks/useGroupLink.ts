import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

const ID = /^[0-9a-f-]{36}$/i

type Session = {
  loading?: boolean
  group?: { id: string }
  groups: { id: string }[]
  selectGroup: (id: string) => void
}

/**
 * Lien vers un groupe précis (?group=…, ex. notification touchée) : ouvre ce groupe s'il fait partie
 * des groupes de la personne, puis retire le paramètre de l'adresse (le reste, comme ?match=, est gardé
 * pour afficher ensuite le bon match). Groupe inconnu (quitté, supprimé) : on reste sur le groupe actuel.
 */
export function useGroupLink(session: Session) {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(search)
    const wanted = params.get('group')
    if (wanted === null || session.loading) return
    if (ID.test(wanted) && wanted !== session.group?.id && session.groups.some((g) => g.id === wanted)) {
      session.selectGroup(wanted)
    }
    params.delete('group')
    const rest = params.toString()
    void navigate(pathname + (rest ? `?${rest}` : '') + hash, { replace: true })
  }, [search, pathname, hash, session, navigate])
}

/** Vrai tant que l'adresse demande d'abord de changer de groupe */
export const hasGroupLink = (search: string) => new URLSearchParams(search).has('group')
