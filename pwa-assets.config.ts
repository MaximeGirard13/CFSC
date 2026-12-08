import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Fond crème de l'écusson, pour que les marges des icônes se fondent dans le logo.
const background = '#e4cf9f'

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0.15, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, padding: 0.05, resizeOptions: { background } },
  },
  images: ['public/logo.jpg'],
})
