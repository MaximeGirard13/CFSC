import { EditorContactDetails } from '@/components/layout/EditorContact'
import { Card } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { GDPR_SUBJECT } from '@/domain/contact'

export const GDPR_SECTIONS = [
  ['Finalité', 'Organiser les matchs du groupe : disponibilités, sélection, équipes, historique.'],
  ['Données', 'Prénom, nom de famille, email et poste. Facultatif : surnom, photo, date de naissance, téléphone, adresse. Le statut « blessé » est facultatif : toi seul peux l’activer, et le groupe voit seulement que tu es blessé, jamais la nature de la blessure.'],
  ['Qui voit quoi', 'Les membres voient prénom, nom, surnom, photo, poste, date de naissance et statuts. Ton email seulement si tu l’autorises. Téléphone et adresse : toi et les administrateurs.'],
  ['Connexion', 'Ton mot de passe est stocké sous forme chiffrée (hachage) : personne ne peut le lire, pas même les administrateurs. À sa création, il est comparé à une liste de mots de passe déjà piratés (Have I Been Pwned) : seuls 5 caractères d’une empreinte anonyme sont envoyés, jamais le mot de passe. Si tu actives l’empreinte digitale ou Face ID, elle reste sur ton appareil.'],
  ['Stats Footbar', 'Si tu connectes ton compte Footbar (facultatif), tu autorises l’appli à lire tes séances : distance, vitesse, sprints, charge, passes, tirs. Seule la séance du match est importée, elle n’est visible que par toi et jamais transmise à un tiers. L’accès est conservé sous forme chiffrée. « Déconnecter Footbar » dans l’onglet Stats supprime ton accès et toutes les stats importées ; elles disparaissent aussi si tu effaces ton compte. Tu peux aussi retirer l’accès depuis l’appli Footbar. stats powered by Footbar.'],
  ['Vidéos des matchs', 'Les matchs sont filmés par les caméras du complexe. Partager ces vidéos au sein du groupe relève de l’intérêt légitime du groupe à revoir ses matchs ; tu peux t’y opposer à tout moment. L’appli ne stocke pas les vidéos : elle affiche seulement les liens ajoutés par les administrateurs, visibles des seuls membres du groupe. Ne les diffuse pas en dehors du groupe sans l’accord des joueurs filmés (droit à l’image). Elles sont publiées par un administrateur sur YouTube (Google) en « non répertorié » : seules les personnes ayant le lien peuvent les voir. Dans l’appli, la vignette vient de YouTube et le lecteur, en mode « sans cookie », ne se charge que quand tu touches Lecture. Pour qu’une vidéo où tu apparais soit retirée de l’appli et de YouTube, demande-le à un administrateur.'],
  ['Notifications','Si tu actives les notifications sur ton téléphone, l’adresse technique de l’appareil est enregistrée et sert uniquement à t’envoyer les alertes du groupe, dont le rappel automatique si tu n’as pas donné tes dispos et l’annonce d’ouverture des dispos. Elles sont acheminées par Google, Apple ou Mozilla selon ton navigateur. Tu peux les désactiver à tout moment ; elles sont supprimées si tu effaces ton compte.'],
  ['Hébergement', 'Données chez Supabase (serveurs à Paris), site servi par Cloudflare, sauvegardes chiffrées sur GitHub. Services externes : Open-Meteo (météo du terrain), Have I Been Pwned (contrôle anonyme des mots de passe) et, avec ton accord, API Adresse, OSRM et OpenStreetMap (calcul et carte du trajet ; ton adresse n’est pas transmise à Google, le bouton Google Maps n’envoie que l’adresse du terrain).'],
  ['Durées', 'Effacés automatiquement chaque nuit : demandes d’inscription après 30 jours, journal d’audit après 90 jours. Sauvegardes supprimées après 30 jours. Sans aucune activité (connexion, dispo, sélection) pendant 2 ans, ta fiche est anonymisée et ton compte supprimé, sauf pour les administrateurs. Si tu quittes le groupe ou si un administrateur t’en retire, ton compte de connexion (s’il ne sert à aucun autre groupe), tes coordonnées, ta date de naissance, ton nom de famille et ton surnom sont effacés ; seuls ton prénom et tes votes restent pour les matchs passés, et les archives des matchs gardent le nom affiché à l’époque. Pour tout effacer, utilise plutôt « Supprimer mon compte » (droit à l’oubli). Si le groupe est supprimé par son président ou l’administrateur principal, tous les membres sont prévenus et le groupe est effacé 30 jours plus tard (photos comprises), avec le compte des membres qui ne font partie d’aucun autre groupe ; d’ici là, tu peux exporter tes données.'],
  ['Tes droits', 'Accès, rectification, export et effacement depuis Mon compte > Données & RGPD. Pour toute autre demande (accès complet, effacement, opposition, limitation, retrait d’une vidéo…) ou question, écris à l’éditeur de l’application à l’adresse de contact ci-dessous ; réponse sous un mois. Réclamation possible auprès de la CNIL.'],
] as const

export function GdprSections({ isAdmin = false }: { isAdmin?: boolean }) {
  return (
    <dl className="space-y-3 text-sm">
      {GDPR_SECTIONS.map(([title, text]) => (
        <div key={title}>
          <dt className="font-bold">{title}</dt>
          <dd className="text-slate-300">{text}</dd>
        </div>
      ))}
      <div>
        <dt className="font-bold">Contact de l’éditeur</dt>
        <dd className="text-slate-300">
          <EditorContactDetails subject={GDPR_SUBJECT} isAdmin={isAdmin} /> (adresse publique)
        </dd>
      </div>
    </dl>
  )
}

export function GdprCharter() {
  const { me } = useApp()
  return (
    <Card title="Charte de protection des données">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-cyan-300">Lire la charte</summary>
        <div className="mt-3">
          <GdprSections isAdmin={me.is_admin} />
        </div>
      </details>
    </Card>
  )
}
