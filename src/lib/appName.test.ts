import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Nom de l'appli une fois installée sur le téléphone (sous l'icône) : « CFSC »
const root = new URL('../../', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, root), 'utf8')

describe("nom de l'appli installée", () => {
  it('manifest : short_name = CFSC, nom complet conservé', () => {
    const config = read('vite.config.ts')
    expect(config).toMatch(/short_name: 'CFSC'/)
    expect(config).toMatch(/name: 'Classico du Mercredi'/)
  })

  it("iPhone : apple-mobile-web-app-title = CFSC", () => {
    expect(read('index.html')).toContain('<meta name="apple-mobile-web-app-title" content="CFSC" />')
  })
})
