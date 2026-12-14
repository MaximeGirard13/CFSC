// Sonde temporaire : un navigateur automatique peut-il lister le partage du NAS du complexe ?
import { chromium } from 'playwright'
const SHARE = process.env.SHARE_URL
const b = await chromium.launch()
const p = await b.newPage()
const lists = []
p.on('response', async (r) => {
  if (!r.url().includes('entry.cgi')) return
  const body = (await r.text().catch(() => '')).slice(0, 3000)
  console.log('API', r.status(), (r.request().postData() || r.url()).slice(0, 300), '=>', body.slice(0, 600))
  if (body.includes('"files"')) lists.push(body)
})
await p.goto(SHARE, { waitUntil: 'networkidle', timeout: 90000 })
await p.waitForTimeout(10000)
console.log('URL finale', p.url())
console.log('TEXTE', (await p.innerText('body')).slice(0, 1500))
// ouvrir le dernier dossier de date
const names = await p.locator('text=/\\d{2}_\\d{2}_\\d{4}/').allInnerTexts().catch(() => [])
console.log('DOSSIERS', names.slice(0, 40))
if (names.length) {
  const last = [...names].sort((a, b) => a.split('_').reverse().join('').localeCompare(b.split('_').reverse().join(''))).pop()
  await p.locator(`text=${last}`).first().dblclick()
  await p.waitForTimeout(8000)
  console.log('DANS', last, (await p.innerText('body')).slice(0, 1500))
}
await p.screenshot({ path: 'probe.png', fullPage: true })
console.log('LISTES capturées', lists.length)
await b.close()
