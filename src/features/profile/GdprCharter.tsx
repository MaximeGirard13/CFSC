import { Card } from '@/components/ui/basics'

const sections = [
  ['Finalité', 'Organiser les matchs du groupe : disponibilités, sélection, équipes, historique.'],
  ['Données', 'Prénom, email et poste. Facultatif : surnom, date de naissance, téléphone, adresse. Le statut « blessé » est visible du groupe tant que tu l’actives.'],
  ['Qui voit quoi', 'Les membres voient prénom, surnom, poste, date de naissance et statuts. Ton email seulement si tu l’autorises. Téléphone et adresse : toi et les administrateurs.'],
  ['Hébergement', 'Données chez Supabase. Services externes : Open-Meteo (météo du terrain) et, avec ton accord, API Adresse et OSRM (trajet).'],
  ['Durées', 'Demandes d’inscription purgées après 30 jours, journal d’audit après 90 jours.'],
  ['Tes droits', 'Accès, rectification, export et effacement depuis cette page, ou auprès d’un administrateur. Réclamation possible auprès de la CNIL.'],
]

export function GdprCharter() {
  return (
    <Card title="Charte de protection des données">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-cyan-300">Lire la charte</summary>
        <dl className="mt-3 space-y-2 text-sm">
          {sections.map(([title, text]) => (
            <div key={title}>
              <dt className="font-bold">{title}</dt>
              <dd className="text-slate-300">{text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Card>
  )
}
