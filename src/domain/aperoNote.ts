import type { WeatherSlot } from '@/services/weatherApi'

/**
 * Petite note (pour rire) sur l'apéro d'après match, selon la météo de la soirée.
 * On prend le pire de la soirée : pluie max, ressenti min, vent max.
 */
export function aperoNote(slots: WeatherSlot[]): string | undefined {
  if (slots.length === 0) return undefined
  const codes = slots.map((s) => s.code)
  const rain = Math.max(...slots.map((s) => s.rain))
  const wind = Math.max(...slots.map((s) => s.wind))
  const cold = Math.min(...slots.map((s) => s.apparent))

  if (codes.some((c) => c >= 95)) return 'Orage annoncé : apéro à l’abri, on ne trinque pas sous les éclairs.'
  if (codes.some((c) => (c >= 71 && c <= 77) || c === 85 || c === 86)) return 'Il neige : vin chaud de rigueur, la bataille de boules de neige attendra.'
  if (rain >= 50) return 'Pluie annoncée : apéro au sec, le seul arrosage autorisé, c’est celui des verres.'
  if (cold <= 3) return 'Ça caille : on troque la bière contre un vin chaud, ou on la boit très vite.'
  if (wind >= 30) return 'Ça souffle fort : tenez bien vos verres, la mousse risque de s’envoler.'
  if (rain >= 20) return 'Risque d’averse : apéro dehors, mais pas trop loin du parasol.'
  if (cold < 10) return 'Frais mais sec : apéro dehors jouable, gardez la doudoune et levez le coude pour vous réchauffer.'
  if (cold < 16) return 'Temps sec et correct : terrasse validée, petite laine conseillée.'
  return 'Il fait beau et doux : on peut lever le coude en extérieur !'
}
