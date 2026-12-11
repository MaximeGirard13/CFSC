// Vérifie qu'un mot de passe ne figure pas dans les fuites connues (Have I Been Pwned).
// Méthode « k-anonymity » : seuls les 5 premiers caractères de l'empreinte SHA-1 quittent
// l'appareil. Le mot de passe, lui, n'est jamais envoyé.

async function sha1Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** true si le mot de passe est connu comme compromis. En cas d'erreur réseau : false (on ne bloque pas). */
export async function isPasswordLeaked(password: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const hash = await sha1Hex(password)
    const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      signal,
    })
    if (!response.ok) return false
    const suffix = hash.slice(5)
    return (await response.text()).split('\n').some((line) => {
      const [candidate, count] = line.trim().split(':')
      return candidate === suffix && Number(count) > 0
    })
  } catch {
    return false
  }
}
