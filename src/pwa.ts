let reloadRequested = false

function reloadOnce() {
  if (!reloadRequested) {
    reloadRequested = true
    location.reload()
  }
}

export function applyUpdate(worker: ServiceWorker) {
  worker.addEventListener('statechange', () => {
    if (worker.state === 'activated') reloadOnce()
  })
  worker.postMessage('ACTIVATE')
}

export async function installWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
  const workers = navigator.serviceWorker
  const alreadyControlled = Boolean(workers.controller)
  workers.addEventListener('controllerchange', () => {
    if (!alreadyControlled) return
    if (document.querySelector('form')) {
      // An edit may have started while the new worker was installing.
      addEventListener('hashchange', reloadOnce, { once: true })
    } else reloadOnce()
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
    if (alreadyControlled) check()
    addEventListener('focus', check)
    addEventListener('online', check)
  } catch {
    dispatchEvent(new Event('coffee-offline-unavailable'))
  }
}
