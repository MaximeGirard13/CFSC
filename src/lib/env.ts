const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const env = {
  supabaseUrl: url || 'http://localhost:54321',
  supabaseAnonKey: anonKey || 'not-configured',
  isConfigured: Boolean(url && anonKey),
  // Clé publique (non secrète) des notifications push
  // Identifiant (public) de l'application déclarée sur developers.footbar.com ; vide tant qu'elle n'existe pas
  footbarClientId: (import.meta.env.VITE_FOOTBAR_CLIENT_ID as string | undefined) ||
    'otMoSSLXdzKNjarGIoOKvDSzsQ8puCM1bC151eg6',
  vapidPublicKey: (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ||
    'BKmVEEkiJIcU0-mdraEHEq-d4_LAYfPk4MvK7PaKgZpCxR1Eub8eDdfwei0s_5jE1Q9r5qXpFrgk2xX_kow68q8',
}
