import { isStrongPassword } from '@/domain/password'
import { isPasswordLeaked } from '@/services/pwned'

/** Erreur à afficher si le nouveau mot de passe est refusé, sinon null */
export async function newPasswordError(password: string): Promise<string | null> {
  if (!isStrongPassword(password)) return 'Ce mot de passe ne respecte pas toutes les règles.'
  if (await isPasswordLeaked(password)) {
    return 'Ce mot de passe apparaît dans des fuites de données connues. Choisis-en un autre.'
  }
  return null
}
