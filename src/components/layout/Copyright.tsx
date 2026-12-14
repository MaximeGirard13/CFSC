import { Link } from 'react-router'
import { contactMailto } from '@/domain/contact'
import { useEditorContact } from '@/hooks/useEditorContact'
export const COPYRIGHT_HOLDER = 'Maxime Girard'
const FIRST_YEAR = 2026

/** Mention de droits d'auteur sur le développement de l'application */
export function Copyright({ year = new Date().getFullYear() }: { year?: number }) {
  const email = useEditorContact()
  const years = year > FIRST_YEAR ? `${FIRST_YEAR}–${year}` : String(FIRST_YEAR)
  return (
    <p className="pt-2 text-center text-[11px] text-slate-500">
      © {years} {COPYRIGHT_HOLDER}. Tous droits réservés.{' '}
      <Link to="/mentions-legales" className="underline">Mentions légales</Link>
      {email && <> · <a href={contactMailto(email)} className="underline">Contacter l’éditeur</a></>}
    </p>
  )
}
