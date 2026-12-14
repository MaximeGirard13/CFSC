import { Link } from 'react-router'
import { EditorContactDetails } from '@/components/layout/EditorContact'
import { GDPR_SUBJECT } from '@/domain/contact'
import { GdprSections } from '@/features/profile/GdprCharter'

/** Page publique (sans connexion), exigée par Google pour la connexion OAuth */
export function PrivacyPage() {
  return (
    <main className="mx-auto max-w-lg space-y-4 p-5">
      <img src="/logo.jpg" alt="" className="size-16 rounded-full object-cover" />
      <h1 className="text-2xl font-black">Règles de confidentialité</h1>
      <p className="text-sm text-slate-300">
        « Classico du Mercredi » est une application privée qui sert à organiser des matchs de foot à 5
        entre amis. Elle ne contient aucune publicité et ne revend aucune donnée.
      </p>
      <GdprSections />
      <p className="text-sm text-slate-300">
        Connexion avec Google : l’application reçoit uniquement ton adresse email, ton nom et ta photo
        de profil Google, utilisés pour t’identifier. Aucun autre accès à ton compte Google n’est demandé.
      </p>
      <p className="text-sm text-slate-300">
        Pour toute question ou demande : <EditorContactDetails subject={GDPR_SUBJECT} />
      </p>
      <div className="flex gap-4 text-sm font-semibold text-cyan-300">
        <Link to="/mentions-legales">Mentions légales</Link>
        <Link to="/">← Retour à l’application</Link>
      </div>
    </main>
  )
}
