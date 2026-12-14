import { Mail } from 'lucide-react'
import { contactMailto, CONTACT_SUBJECT } from '@/domain/contact'
import { useEditorContact } from '@/hooks/useEditorContact'

/** Lien « Contacter l'éditeur » (mailto), rien tant que l'adresse n'est pas renseignée */
export function ContactEditorLink({ subject = CONTACT_SUBJECT, className = 'underline' }: {
  subject?: string; className?: string
}) {
  const email = useEditorContact()
  if (!email) return null
  return <a href={contactMailto(email, subject)} className={className}>Contacter l’éditeur</a>
}

/**
 * Adresse de contact en clair avec lien, ou message clair si elle manque.
 * `isAdmin` : indique à l'administrateur où la renseigner.
 */
export function EditorContactDetails({ subject = CONTACT_SUBJECT, isAdmin = false }: {
  subject?: string; isAdmin?: boolean
}) {
  const email = useEditorContact()
  if (email === undefined) return <span className="text-slate-500">Chargement…</span>
  if (!email) {
    return (
      <span className="text-amber-300">
        Adresse de contact pas encore renseignée.{' '}
        {isAdmin
          ? 'Renseigne-la dans Admin > Réglages du groupe > Contact de l’éditeur.'
          : 'En attendant, adresse-toi à un administrateur du groupe.'}
      </span>
    )
  }
  return (
    <a href={contactMailto(email, subject)} className="inline-flex items-center gap-1 font-semibold text-cyan-300 underline">
      <Mail className="size-3.5" aria-hidden />{email}
    </a>
  )
}
