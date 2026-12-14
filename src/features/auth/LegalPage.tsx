import { Link } from 'react-router'
import { COPYRIGHT_HOLDER } from '@/components/layout/Copyright'

const SECTIONS = [
  ['Éditeur', `${COPYRIGHT_HOLDER}, particulier. Site privé et non commercial, réservé aux membres du groupe. Directeur de la publication : ${COPYRIGHT_HOLDER}. Contact : par l’administrateur du groupe, dans l’application.`],
  ['Hébergement du site', 'Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis (cloudflare.com).'],
  ['Hébergement des données', 'Supabase, Inc., 970 Toa Payoh North #07-04, Singapour 318992 (supabase.com). Base de données située dans la région de Paris (Union européenne).'],
  ['Propriété intellectuelle', `© ${COPYRIGHT_HOLDER}. Le code et les contenus de l’application ne peuvent être reproduits sans autorisation. Le logo et l’écusson du CFSC appartiennent au club CFSC.`],
  ['Données personnelles', 'Voir les règles de confidentialité ci-dessous. L’application n’utilise ni publicité, ni cookie de suivi.'],
] as const

/** Page publique (sans connexion) : mentions légales (loi pour la confiance dans l'économie numérique) */
export function LegalPage() {
  return (
    <main className="mx-auto max-w-lg space-y-4 p-5">
      <img src="/logo.jpg" alt="" className="size-16 rounded-full object-cover" />
      <h1 className="text-2xl font-black">Mentions légales</h1>
      <dl className="space-y-3 text-sm">
        {SECTIONS.map(([title, text]) => (
          <div key={title}>
            <dt className="font-bold">{title}</dt>
            <dd className="text-slate-300">{text}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-4 text-sm font-semibold text-cyan-300">
        <Link to="/confidentialite">Règles de confidentialité</Link>
        <Link to="/">← Retour à l’application</Link>
      </div>
    </main>
  )
}
