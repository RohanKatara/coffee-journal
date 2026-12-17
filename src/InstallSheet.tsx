import { useEffect, useRef, useState } from 'react'
import { installContext, requestInstall, standalone, type InstallEvent, type Platform } from './install'

const canonical = 'https://rohankatara.github.io/coffee-journal/'
const context = installContext(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
const mode = matchMedia('(display-mode: standalone)')
const isStandalone = () => standalone(mode.matches, (navigator as Navigator & { standalone?: boolean }).standalone)
let pending: InstallEvent | undefined
let installed = false

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  if (!installed) pending = event as InstallEvent
})
window.addEventListener('appinstalled', () => {
  installed = true
  pending = undefined
})

const instructions: Record<Platform, [string, string][]> = {
  ios: [['↑', 'In Safari, tap Share. Open the Page Menu first if Share is hidden.'],
    ['＋', 'Look for Add to Home Screen in Share or its More menu.'],
    ['◉', 'Turn on Open as Web App if shown, then tap Add.']],
  android: [['⋮', 'In Chrome, open the three-dot menu and tap Add to home screen, then Install if offered.'],
    ['＋', 'In Edge, open the menu and look for Add to phone or Install.']],
  desktop: [['⋮', 'In Chrome, open the three-dot menu, then Cast, save, and share → Install page as app.'],
    ['…', 'In Edge, open the three-dot menu, then More tools → Apps → Install this site as an app.']],
}

export function Install({ settings, dismissed, dismiss, onOpen }: {
  settings: boolean; dismissed: boolean; dismiss: () => void; onOpen: (open: boolean) => void
}) {
  const [, refresh] = useState(0)
  const [platform, setPlatform] = useState(context.platform)
  const [embedded, setEmbedded] = useState(context.embedded)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const link = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const update = () => {
      if ((installed || isStandalone()) && dialog.current?.open) {
        dialog.current.close()
        onOpen(false)
      }
      refresh(value => value + 1)
    }
    mode.addEventListener('change', update)
    addEventListener('beforeinstallprompt', update)
    addEventListener('appinstalled', update)
    return () => {
      mode.removeEventListener('change', update)
      removeEventListener('beforeinstallprompt', update)
      removeEventListener('appinstalled', update)
    }
  }, [onOpen])

  if (installed || isStandalone() || (!settings && dismissed)) return null

  return <div className="install-entry">
    <button ref={trigger} aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal()
      onOpen(true)
    }}>Install Coffee Journal</button>
    {!settings && <button className="prompt-dismiss" aria-label="Hide install shortcut" onClick={dismiss}>×</button>}
    <dialog ref={dialog} className="install-sheet" aria-labelledby="install-title" onClose={() => {
      onOpen(false)
      trigger.current?.focus()
    }}>
      <div className="row"><h2 id="install-title">Install Coffee Journal</h2>
        <button autoFocus onClick={() => dialog.current?.close()}>Close</button></div>
      <label>Installation steps<select value={platform} onChange={event => setPlatform(event.target.value as Platform)}>
        <option value="ios">iPhone or iPad</option><option value="android">Android</option><option value="desktop">Computer</option>
      </select></label>
      <label className="inline"><input type="checkbox" checked={embedded} onChange={event => setEmbedded(event.target.checked)} /> Opened inside Instagram, Reddit or another app</label>
      {embedded && <div className="handoff">
        <p>Open the app’s link menu and choose Open in browser. If it’s missing, copy this link and paste it into Safari, Chrome or Edge.</p>
        <input ref={link} aria-label="Coffee Journal link" readOnly value={canonical} onFocus={event => event.currentTarget.select()} />
        <button onClick={async () => {
          try {
            await navigator.clipboard.writeText(canonical)
            setCopyStatus('Link copied.')
          } catch {
            link.current?.focus()
            link.current?.select()
            setCopyStatus('Copy the selected link using your browser’s Copy command.')
          }
        }}>Copy link</button>
        {copyStatus && <p role="status">{copyStatus}</p>}
      </div>}
      {!embedded && platform !== 'ios' && (pending || busy) && <button className="primary" disabled={busy} onClick={async () => {
        const event = pending
        if (!event) return
        pending = undefined
        setBusy(true)
        const result = await requestInstall(event)
        setBusy(false)
        setMessage(result === 'accepted' ? 'Install request accepted. Follow any instructions from your browser.'
          : result === 'dismissed' ? 'You can keep using Coffee Journal here or follow the steps below.'
          : 'Use the browser menu to install.')
      }}>{busy ? 'Waiting for browser…' : 'Install app'}</button>}
      {message && <p role="status">{message}</p>}
      <ol className="install-steps">{instructions[platform].map(([icon, step]) =>
        <li key={step}><span aria-hidden="true">{icon}</span>{step}</li>)}</ol>
      <p>Your journal is stored in this browser on this device. Before switching, <a href="#/backup" onClick={() => dialog.current?.close()}>download a backup</a> and restore it in the new browser or app.</p>
    </dialog>
  </div>
}
