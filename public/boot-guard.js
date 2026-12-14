// Chargé avant l'appli par index.html (fichier séparé : la règle CSP interdit les scripts écrits dans la page)
// Garde-fou de démarrage (avant React) : si un fichier de l'appli ne se charge plus
// (version périmée après une mise à jour), on vide les caches et on recharge, une seule fois par minute.
window.__fdmRecover = function () {
  try {
    var last = Number(sessionStorage.getItem('fdm.recovery-reload') || 0)
    if (last && Date.now() - last < 60000) return false
    sessionStorage.setItem('fdm.recovery-reload', String(Date.now()))
  } catch (e) {}
  var steps = []
  if (window.caches) steps.push(caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n) })) }))
  if (navigator.serviceWorker) steps.push(navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.map(function (x) { return x.unregister() })) }))
  Promise.all(steps).catch(function () {}).then(function () { location.reload() })
  return true
}
window.addEventListener('error', function (event) {
  var el = event.target
  var url = el && (el.src || el.href)
  if (url && /\/assets\//.test(url) && (el.tagName === 'SCRIPT' || el.tagName === 'LINK')) window.__fdmRecover()
}, true)

// Lien « Recharger l'appli » du message de démarrage lent (index.html)
document.addEventListener('click', function (event) {
  var link = event.target && event.target.closest && event.target.closest('#boot-reload')
  if (!link) return
  event.preventDefault()
  try { sessionStorage.removeItem('fdm.recovery-reload') } catch (e) {}
  window.__fdmRecover()
})
