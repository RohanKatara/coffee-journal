import { Component, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { journalStore } from './store'

type Bag = { id: string; name: string }
const store = journalStore<Bag[]>(() => [])

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <main><h1>Journal could not open</h1><button onClick={() => location.reload()}>Reload</button></main>
      : this.props.children
  }
}

function App() {
  const [bags, setBags] = useState<Bag[]>()
  const [error, setError] = useState('')
  useEffect(() => { void store.read().then(setBags, () => setError('Storage could not open.')) }, [])
  return <main><h1>Puck Ledger</h1><a href="#/bags">Bags</a>
    <p role="status">{error || (!bags ? 'Opening journal…' : bags.length ? '' : 'No bags yet.')}</p>
    <form onSubmit={async event => {
      event.preventDefault()
      const form = event.currentTarget
      const name = String(new FormData(form).get('name')).trim()
      if (!name) return
      try {
        setBags(await store.change(current => [...current, { id: crypto.randomUUID(), name }]))
        form.reset()
      } catch { setError('Bag could not be saved.') }
    }}>
      <label>Bean name <input name="name" required maxLength={120} placeholder="e.g. Lantern Blend" /></label>
      <button>Add bag</button>
    </form>
    <ul>{bags?.map(bag => <li key={bag.id}>{bag.name}</li>)}</ul>
  </main>
}
createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>)
