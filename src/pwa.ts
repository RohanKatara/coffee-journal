export async function installWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
  const workers = navigator.serviceWorker
  const alreadyControlled = Boolean(workers.controller)
  let reloaded = false
  workers.addEventListener('controllerchange', () => {
    if (alreadyControlled && !reloaded) {
      reloaded = true
      location.reload()
    }
  })
  try {
    const base = import.meta.env.BASE_URL
    const registration = await workers.register(base + 'sw.js', { scope: base, updateViaCache: 'none' })
    const announce = () => {
      const waiting = registration.waiting
      if (waiting?.state === 'installed' && workers.controller && waiting !== workers.controller) {
        dispatchEvent(new CustomEvent('coffee-update', { detail: waiting }))
      }
    }
    announce()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', announce)
    })
    const check = () => { void registration.update().then(announce).catch(() => {}) }
    addEventListener('focus', check)
    addEventListener('online', check)
  } catch {
    dispatchEvent(new Event('coffee-offline-unavailable'))
  }
}
