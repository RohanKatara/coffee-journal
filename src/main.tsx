import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { journalStore } from './store'
import { coffee, collection, deleteShot, empty, freshness, journal, journalShot, physicalBag, remaining, saveShot, upsert, type Journal, type Bag, type Profile } from './model'
import { Form, Measurements, Notes, NumberField, Text, measurements, num, opt, str } from './forms'
import { instant, today } from './dates'
import { purchaseLink } from './purchase'
import { applyUpdate, installWorker } from './pwa'
import { Install } from './InstallSheet'
import { backupDue, readPreferences, writePreferences } from './install'
import { Packet, Recipe, Shelf } from './Shelf'
import './style.css'

const store = journalStore(empty)
const uuid = () => crypto.randomUUID()
const go = (route: string) => { location.hash = route }
const readRoute = () => location.hash.slice(1).split('/').filter(Boolean)
type Change = (data: Journal) => Journal
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const money = (data: Journal, price: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: data.currency }).format(price)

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
  const [prefs, setPrefs] = useState(readPreferences)
  const [installOpen, setInstallOpen] = useState(false)
  function remember(change: Parameters<typeof writePreferences>[0]) {
    writePreferences(change)
    setPrefs(current => ({ ...current, ...change }))
  }
  const [data, setData] = useState<Journal>()
  const [route, setRoute] = useState(readRoute)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!status) return
    const timer = window.setTimeout(() => setStatus(''), 4000)
    return () => window.clearTimeout(timer)
  }, [status])
  const [limit, setLimit] = useState(30)
  const [archived, setArchived] = useState(false)
  const [preview, setPreview] = useState<Journal>()
  const [itemForm, setItemForm] = useState('')
  const itemId = useRef('')
  const request = useRef(uuid())
  const busy = useRef(false)
  const channel = useRef<BroadcastChannel | null>(null)

  useEffect(() => {
    let active = true
    const refresh = () => { void store.read().then(value => {
      if (active) setData(journal.parse(value))
    }).catch(() => { if (active) setError('Journal storage could not open.') }) }
    const navigate = () => {
      request.current = uuid()
      setError('')
      setLimit(30)
      setRoute(readRoute())
      setInstallOpen(false)
      window.scrollTo(0, 0)
    }
    refresh()
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel('coffee-journal')
      channel.current.onmessage = refresh
    }
    addEventListener('focus', refresh)
    addEventListener('hashchange', navigate)
    return () => {
      active = false
      channel.current?.close()
      removeEventListener('focus', refresh)
      removeEventListener('hashchange', navigate)
    }
  }, [])

  useEffect(() => {
    if (!data?.shots.length || prefs.started != null) return
    const started = data.shots.reduce((first, shot) => Math.min(first, instant(shot.at).getTime()), Date.now())
    remember({ started })
  }, [data, prefs.started])

  async function commit(change: Change, message: string, destination?: string) {
    if (busy.current) return false
    busy.current = true
    const origin = location.hash
    setError('')
    setStatus('')
    try {
      const saved = await store.change(current => journal.parse(change(journal.parse(current))))
      setData(saved)
      channel.current?.postMessage('changed')
      setStatus(message)
      if (destination && location.hash === origin) go(destination)
      return true
    } catch (err) {
      const message = err instanceof Error && 'issues' in err
        ? (err.issues as { message: string }[])[0]?.message
        : err instanceof Error ? err.message : ''
      setError(message || 'Could not save the journal.')
      return false
    } finally { busy.current = false }
  }

  const [screen = 'bags', selected, action] = route
  const profile = data?.profiles.find(row => row.id === selected)
  const bag = data?.bags.find(row => row.id === selected)
  const existing = data?.shots.find(row => row.id === selected)
  const shotBag = data?.bags.find(row => row.id === existing?.bag)
  const [chosenBag, setChosenBag] = useState('')
  const bagBean = data?.profiles.find(bean => bean.id === bag?.profile)
  const [update, setUpdate] = useState<ServiceWorker>()
  useEffect(() => {
    void installWorker()
    const available = (event: Event) => setUpdate((event as CustomEvent<ServiceWorker>).detail)
    addEventListener('coffee-update', available)
    const unavailable = () => setStatus('Offline setup could not complete.')
    addEventListener('coffee-offline-unavailable', unavailable)
    return () => {
      removeEventListener('coffee-update', available)
      removeEventListener('coffee-offline-unavailable', unavailable)
    }
  }, [])
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [screen, selected, action])

  function saveProfile(form: FormData) {
    const id = profile?.id ?? request.current
    return commit(current => {
      const before = current.profiles.find(row => row.id === id)
      const updated = coffee.parse({
        id, name: str(form, 'name'), brand: str(form, 'brand'), roast: str(form, 'roast'),
        recipe: measurements(form), fadingGrind: opt(form, 'fading'), zeroPoint: opt(form, 'zero'),
        window: [num(form, 'rest'), num(form, 'peakStart'), num(form, 'peakEnd')],
        rating: opt(form, 'rating'), notes: str(form, 'notes'), url: str(form, 'url'), best: before?.best,
      })
      return { ...current, profiles: upsert(current.profiles, updated) }
    }, 'Bean profile saved.', '/bean/' + id)
  }

  function saveBag(form: FormData, bean: Profile, previous?: Bag) {
    const id = previous?.id ?? request.current
    return commit(current => {
      const before = current.bags.find(row => row.id === id)
      if (!previous && before) return current
      const received = num(form, 'received')
      const counted = opt(form, 'counted')
      const used = before ? before.received + before.adjustment - remaining(current, before) : 0
      const adjustment = counted == null ? before?.adjustment ?? 0 : Math.round((counted + used - received) * 100) / 100
      const updated = physicalBag.parse({
        id, profile: bean.id, received, adjustment, best: before?.best, notes: str(form, 'notes'), url: str(form, 'url'), date: str(form, 'date'),
        roasted: str(form, 'roasted') || null, archived: before?.archived, price: opt(form, 'price'),
      })
      return { ...current, bags: upsert(current.bags, updated) }
    }, previous ? 'Bag saved.' : 'Bag received.', previous ? '/detail/' + id : '/bean/' + bean.id)
  }

  function saveMeasurement(form: FormData, target: Bag) {
    setChosenBag(target.id)
    const id = existing?.id ?? request.current
    return commit(current => {
      const currentBag = current.bags.find(row => row.id === target.id)
      const bean = current.profiles.find(row => row.id === currentBag?.profile)
      if (!currentBag || !bean) throw new Error('Bag could not be found.')
      const date = str(form, 'date')
      const metadata = existing?.date === date ? { age: existing.age, phase: existing.phase } : freshness(bean, currentBag, date)
      const row = journalShot.parse({
        ...measurements(form), id, bag: target.id, date, at: existing?.at ?? new Date().toISOString(),
        ...metadata, rating: opt(form, 'rating'), notes: str(form, 'notes'),
      })
      return saveShot(current, row, Boolean(existing))
    }, 'Shot saved.', '/journal')
  }

  function bagLabel(row: Bag) {
    const name = data?.profiles.find(bean => bean.id === row.profile)?.name ?? 'Bean'
    return name + ' · ' + (row.roasted ? 'roasted ' + row.roasted : 'received ' + row.date) + ' · Bag ' + ((data?.bags.indexOf(row) ?? -1) + 1)
  }

  function download() {
    if (!data) return
    const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'coffee-journal-' + today() + '.json'
    link.click()
    remember({ snoozed: Date.now() })
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }

  const title = ({ bags: 'Coffee bags', bean: profile?.name ?? 'Bean profile', detail: bagBean?.name ?? 'Bag details', bag: 'Edit bag', log: 'Log a shot',
    journal: 'Shot journal', shot: 'Edit shot', collections: 'Collections', backup: 'Backup & settings' } as Record<string, string>)[screen] ?? 'Page unavailable'
  const open = data?.bags.filter(row => !row.archived && row.date <= today() && remaining(data, row) > 0)
    .sort((a, b) => (a.roasted ?? a.date).localeCompare(b.roasted ?? b.date) || a.id.localeCompare(b.id)) ?? []
  const active = open.find(row => row.id === chosenBag) ?? open[0]
  const target = screen === 'shot' ? shotBag : screen === 'log' && selected ? open.find(row => row.id === selected) : active
  const targetProfile = data?.profiles.find(row => row.id === target?.profile)
  const latest = data?.shots.filter(row => row.bag === target?.id)
    .sort((a, b) => instant(b.at).getTime() - instant(a.at).getTime())[0]
  const lastRecipe = latest ?? targetProfile?.recipe
  const grind = target && targetProfile && freshness(targetProfile, target).phase === 'Fading'
    ? targetProfile.fadingGrind ?? lastRecipe?.grind : lastRecipe?.grind
  const profileWindow = profile?.window ?? [4, 5, 20]
  const best = data?.shots.find(shot => shot.id === profile?.best)
  const showBag = (row: Bag, bean: Profile) => {
    if (!data) return null
    const fresh = freshness(bean, row)
    return <article key={row.id}>
      <div className="row"><a href={'#/detail/'+row.id}>{bagLabel(row)}</a><strong className="grams">{remaining(data, row)} g left</strong></div>
      <p>{row.archived ? 'Archived · ' : ''}{fresh.phase ? 'Day ' + fresh.age + ' · ' + fresh.phase : 'Roast date unknown'}
        {row.price != null && ' · ' + money(data, row.price) + ' · ' + money(data, row.price * bean.recipe.dose / row.received) + '/dose'}</p>
      <div className="actions">
        {open.includes(row) && <a href={'#/log/'+row.id} onClick={() => setChosenBag(row.id)}>Log shot</a>}
        <a href={'#/bag/' + row.id}>Edit bag</a>
        <button onClick={() => void commit(current => ({ ...current, bags: current.bags.map(b =>
          b.id === row.id ? { ...b, archived: !row.archived } : b) }), row.archived ? 'Bag reopened.' : 'Bag archived.')}>
          {row.archived ? 'Reopen bag' : 'Archive bag'}
        </button>
        {!data.shots.some(shot => shot.bag === row.id) && <button onClick={() => {
          if (confirm('Delete this physical bag?')) void commit(current => {
            if (current.shots.some(shot => shot.bag === row.id)) throw new Error('Archive bags with shot history.')
            return { ...current, bags: current.bags.filter(b => b.id !== row.id) }
          }, 'Bag deleted.', screen === 'detail' ? '/bags' : undefined)
        }}>Delete bag</button>}
      </div>
    </article>
  }

  return <>
    <header><div className="frame"><a className="brand" href="#/bags">Coffee Journal</a><nav aria-label="Main">
      {[['bags', 'Bags'], ['log', 'Log shot'], ['journal', 'Journal'], ['collections', 'Collections'], ['backup', 'Backup']].map(([path, label]) =>
        <a key={path} href={'#/' + path} aria-current={screen === path ? 'page' : undefined}>{label}</a>)}
    </nav></div></header>
    <main className="frame" data-build={import.meta.env.COFFEE_TEST || import.meta.env.COFFEE_RELEASE} key={route.join('/')}>
      <h1 className={screen === 'bags' ? 'sr-only' : undefined} ref={heading} tabIndex={-1}>{title}</h1>
      {update && <div className="banner"><span>An app update is ready.</span><button onClick={() => applyUpdate(update)}>Apply update</button></div>}
      {error && <p role="alert" className="error">{error}</p>}
      {status && <p role="status">{status}</p>}
      {!data && !error && <p role="status">Opening journal…</p>}
      {data && screen === 'bags' && <>
        <Install settings={false} dismissed={!!prefs.hideInstall} dismiss={() => remember({ hideInstall: true })} onOpen={setInstallOpen} />
        <Shelf data={data} active={active} recipe={lastRecipe && {...lastRecipe, grind}} archived={archived} limit={limit}/>
        {data.bags.length > limit && <button onClick={() => setLimit(limit+30)}>Show more bags</button>}
        <div className="actions manage"><a className="primary" href="#/bean/new/edit">Add bean</a>
          <label className="inline"><input type="checkbox" checked={archived} onChange={event => setArchived(event.target.checked)} /> Show archived bags</label></div>
        {!installOpen && !data.profiles.length && !prefs.hideGuide && <aside className="shelf-prompt" aria-label="First shot guide">
          <p><strong>Your first shot</strong></p>
          <p>Choose Add bean, then Receive bag. Open the bag and choose Log shot. In Journal, pin your favorite with Pin best shot.</p>
          <p>This browser keeps your journal on this device. <a href="#/backup">Export a backup</a> before switching browsers or devices.</p>
          <button onClick={() => remember({ hideGuide: true })}>Skip guide</button>
        </aside>}
        {!installOpen && backupDue(prefs, data.shots.length) && <aside className="shelf-prompt" aria-label="Backup reminder">
          <p>Keep a copy of your saved shots. <a href="#/backup">Go to Backup</a></p>
          <button onClick={() => remember({ snoozed: Date.now() })}>Remind me in 30 days</button>
        </aside>}
        {!data.profiles.length && <div>
          <button onClick={() => void commit(current => {
            if (current.profiles.length) throw new Error('The example is available for an empty journal.')
            const id = uuid()
            return { ...current, profiles: [coffee.parse({ id, name: 'Lantern Blend', brand: 'Fictional Roastery', roast: 'Medium', recipe: { dose: 18, yield: 36, grind: 12, seconds: 28 } })],
              bags: [physicalBag.parse({ id: uuid(), profile: id, received: 250, date: today(), roasted: today() })] }
          }, 'Fictional example added.')}>Add fictional example</button></div>}
        {data.profiles.length > 0 && <details><summary>Bean profiles & restocks</summary>
          {data.profiles.slice(0,limit).map(bean => <div className="row profile-row" key={bean.id}>
            <a href={'#/bean/'+bean.id}>{bean.name}</a><a href={'#/bean/'+bean.id+'/receive'}>Receive bag</a>
          </div>)}
          {data.profiles.length > limit && <button onClick={() => setLimit(limit+30)}>Show more beans</button>}
        </details>}
      </>}
      {data && screen === 'detail' && bag && bagBean && <>
        <a href="#/bags">← My shelf</a>
        <section className="detail">
          <Packet bean={bagBean} index={data.bags.indexOf(bag)}/>
          <h2>Bag {data.bags.indexOf(bag)+1}</h2>
          <p>{bagBean.brand} {bagBean.roast}</p>
          <p>Received {bag.date} · {bag.received} g</p>
          {bag.notes && <p className="notes">{bag.notes}</p>}
          <ProductLink value={bag.url || bagBean.url}/>
          {showBag(bag,bagBean)}
        </section>
        <section><h2>Bean recipe</h2><Recipe recipe={bagBean.recipe}/>
          {bagBean.notes && <p className="notes">{bagBean.notes}</p>}
          <div className="actions"><a href={'#/bean/'+bagBean.id}>Bean profile</a>
            <a href={'#/bean/'+bagBean.id+'/edit'}>Edit profile</a>
            <a href={'#/bean/'+bagBean.id+'/receive'}>Receive bag</a></div>
        </section>
        <h2>Shots from this bag</h2>
        <JournalView data={data} physical={bag.id} limit={limit} more={() => setLimit(limit+30)} commit={commit} bagLabel={bagLabel}/>
      </>}
      {data && screen === 'bean' && action === 'edit' && <Form title={profile ? 'Edit profile and recipe' : 'New bean profile'} submit="Save profile" onSave={async form => { await saveProfile(form) }}>
        <div className="fields"><Text label="Bean name" name="name" value={profile?.name} required /><Text label="Roaster" name="brand" value={profile?.brand} />
          <label>Roast level<select name="roast" defaultValue={profile?.roast ?? ''}>{['', 'Light', 'Medium-light', 'Medium', 'Medium-dark', 'Dark'].map(value => <option key={value} value={value}>{value || 'Unspecified'}</option>)}</select></label>
          <NumberField label="Bean rating" name="rating" value={profile?.rating} min={1} max={5} step={1} /></div>
        <Measurements values={profile?.recipe} />
        <div className="fields"><NumberField label="After-peak grind" name="fading" value={profile?.fadingGrind} />
          <NumberField label="Grinder zero point" name="zero" value={profile?.zeroPoint} min={-20} max={99} />
          <NumberField label="Resting through day" name="rest" value={profileWindow[0]} min={0} max={365} step={1} required />
          <NumberField label="Peak starts day" name="peakStart" value={profileWindow[1]} min={0} max={365} step={1} required />
          <NumberField label="Peak through day" name="peakEnd" value={profileWindow[2]} min={0} max={365} step={1} required /></div>
        <Text label="HTTPS product link" name="url" type="url" value={profile?.url} max={2048} /><Notes value={profile?.notes} />
      </Form>}
      {data && screen === 'bean' && profile && !action && <>
        <section><h2>Recipe</h2><p>{profile.recipe.dose} g in · {profile.recipe.yield} g out{profile.recipe.seconds != null && ' · ' + profile.recipe.seconds + ' s'}</p>
          <p>Grind {profile.recipe.grind ?? 'unspecified'}{profile.fadingGrind != null && ' · After peak ' + profile.fadingGrind}</p>
          <p>Rest through day {profileWindow[0]} · Peak days {profileWindow[1]}–{profileWindow[2]}</p>
          {profile.notes && <p className="notes">{profile.notes}</p>}<ProductLink value={profile.url} />
          {best && <p><strong>Best shot</strong> · {best.dose} g in · {best.yield} g out{best.grind != null && ' · Grind ' + best.grind}{best.seconds != null && ' · ' + best.seconds + ' s'}</p>}
          <div className="actions"><a href={'#/bean/' + profile.id + '/edit'}>Edit profile</a><a className="primary" href={'#/bean/' + profile.id + '/receive'}>Receive bag</a>
            <a href={'#/journal/' + profile.id}>View shots</a><button onClick={() => void commit(current => {
              if (current.collections.some(row => row.kind === 'Regular' && row.profile === profile.id)) return current
              return { ...current, collections: [...current.collections, { id: uuid(), kind: 'Regular', profile: profile.id, name: profile.name, brand: profile.brand, url: profile.url, notes: '' }] }
            }, 'Saved to regulars.')}>Save to regulars</button></div>
        </section>
        <section><h2>Physical bags</h2>{!data.bags.some(row => row.profile === profile.id) && <p>No bags received.</p>}
          {data.bags.filter(row => row.profile === profile.id).slice(0, limit).map(row => showBag(row, profile))}
          {data.bags.filter(row => row.profile === profile.id).length > limit && <button onClick={() => setLimit(limit + 30)}>Show more bags</button>}</section>
      </>}
      {data && (screen === 'bean' && action === 'receive' && profile || screen === 'bag' && bag) && (() => {
        const previous = screen === 'bag' ? bag : undefined
        const bean = previous ? data.profiles.find(row => row.id === previous.profile) : profile
        if (!bean) return null
        const last = data.bags.filter(row => row.profile === bean.id).at(-1)
        return <Form title={(previous ? 'Bag for ' : 'Receive ') + bean.name} submit={previous ? 'Save bag' : 'Receive bag'}
          onSave={async form => { await saveBag(form, bean, previous) }}>
          <div className="fields">
            <NumberField label="Received grams" name="received" value={previous?.received ?? last?.received ?? 250} max={100000} required />
            <Text label="Received date" name="date" type="date" value={previous?.date ?? today()} required />
            <Text label="Roast date" name="roasted" type="date" value={previous?.roasted} />
            <NumberField label={'Price (' + data.currency + ')'} name="price" value={previous?.price} min={0} max={100000} />
            {previous && <NumberField label="Counted grams left (optional)" name="counted" min={0} max={100000} />}
          </div>
          <Text label="Bag purchase link" name="url" type="url" value={previous?.url} max={2048}/>
          <Notes value={previous?.notes}/>
        </Form>
      })()}
      {data && (screen === 'log' || screen === 'shot') && <>
        {screen === 'log' && open.length > 0 && <label className="bag-select">Physical bag<select value={target?.id ?? ''} onChange={event => { setChosenBag(event.target.value); go('/log/'+event.target.value) }}>
          {!target && <option value="" disabled>Select an available bag</option>}
          {open.map(row => <option key={row.id} value={row.id}>{bagLabel(row)} · {remaining(data, row)} g</option>)}</select></label>}
        {target && (screen === 'log' || existing) ? <Form key={target.id} title={targetProfile?.name ?? 'Shot details'} submit={existing ? 'Save changes' : 'Save shot'}
          onSave={async form => { await saveMeasurement(form, target) }}>
          <Measurements dial values={existing ?? (lastRecipe ? { ...lastRecipe, grind } : undefined)} />
          <div className="fields"><Text label="Shot date" name="date" type="date" value={existing?.date ?? today()} required />
            <NumberField label="Rating" name="rating" value={existing?.rating} min={1} max={5} step={1} /></div><Notes value={existing?.notes} />
        </Form> : <p>{screen === 'shot' ? 'This shot is unavailable.' : 'Receive a bag with stock before logging a shot.'}</p>}
      </>}
      {data && screen === 'journal' && <JournalView data={data} selected={selected} limit={limit} more={() => setLimit(limit + 30)} commit={commit} bagLabel={bagLabel} />}
      {data && screen === 'collections' && <>
        <div className="actions"><button onClick={() => { itemId.current = uuid(); setItemForm('new') }}>Add wishlist bean</button></div>
        {itemForm && (() => {
          const entry = data.collections.find(row => row.id === itemForm)
          return <Form key={itemForm} title={entry ? 'Edit wishlist bean' : 'Add wishlist bean'} submit="Save wishlist bean" onSave={async form => {
            const saved = await commit(current => ({
              ...current, collections: upsert(current.collections, collection.parse({
                id: entry?.id ?? itemId.current, kind: 'Wishlist', name: str(form, 'name'), brand: str(form, 'brand'), url: str(form, 'url'), notes: str(form, 'notes'),
              })),
            }), 'Wishlist saved.')
            if (saved) setItemForm('')
          }}><Text label="Bean name" name="name" required value={entry?.name} /><Text label="Roaster" name="brand" value={entry?.brand} />
            <Text label="HTTPS product link" type="url" name="url" max={2048} value={entry?.url} /><Notes value={entry?.notes} />
            <button type="button" onClick={() => setItemForm('')}>Cancel</button></Form>
        })()}
        {(['Regular', 'Wishlist'] as const).map(kind => <section key={kind}><h2>{kind === 'Regular' ? 'Regulars' : kind}</h2>
          {!data.collections.some(row => row.kind === kind) && <p>No beans saved.</p>}
          {data.collections.filter(row => row.kind === kind).slice(0, limit).map(entry => {
            const bean = data.profiles.find(row => row.id === entry.profile)
            return <article key={entry.id}><h3>{bean?.name ?? entry.name}</h3><p>{bean?.brand ?? entry.brand}</p>
              {entry.notes && <p className="notes">{entry.notes}</p>}<ProductLink value={bean?.url ?? entry.url} />
              <div className="actions">{bean && <a href={'#/bean/' + bean.id + '/receive'}>Receive bag</a>}
                {kind === 'Wishlist' && <><button onClick={() => setItemForm(entry.id)}>Edit wishlist bean</button><button onClick={() => {
                  const id = uuid()
                  void commit(current => {
                    if (!current.collections.some(row => row.id === entry.id)) return current
                    return { ...current, profiles: [...current.profiles, coffee.parse({ ...entry, id, recipe: { dose: 18, yield: 36 } })],
                      collections: current.collections.filter(row => row.id !== entry.id) }
                  }, 'Profile created from wishlist.', '/bean/' + id + '/receive')
                }}>Move to inventory</button></>}
                <button onClick={() => void commit(current => ({ ...current, collections: current.collections.filter(row => row.id !== entry.id) }), 'Collection entry removed.')}>Remove</button>
              </div></article>
          })}
          {data.collections.filter(row => row.kind === kind).length > limit && <button onClick={() => setLimit(limit + 30)}>Show more</button>}
        </section>)}
      </>}
      {data && screen === 'backup' && <section>
        <Install settings dismissed={false} dismiss={() => {}} onOpen={setInstallOpen} />
        <h2>Transfer or back up your journal</h2><p>This browser stores your data on this device. Download a backup before clearing browser data, or to move your journal to another device.</p>
        <div className="actions"><button className="primary" onClick={download}>Download backup</button></div>
        <label>Choose backup to restore<input type="file" accept=".json,application/json" onChange={async event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          setPreview(undefined)
          setError('')
          if (!file) return
          try {
            if (file.size > 64 * 1024 * 1024) throw new Error('File too large')
            setPreview(journal.parse(JSON.parse(await file.text())))
          } catch { setError('Invalid or unsupported backup. Your journal is unchanged.') }
        }} /></label>
        {preview && <div className="banner"><p>Replace this journal with {preview.profiles.length} profiles, {preview.bags.length} bags, {preview.shots.length} shots and {preview.collections.length} collection entries?</p>
          <button onClick={async () => { if (await commit(() => preview, 'Backup restored.')) setPreview(undefined) }}>Replace journal</button>
          <button onClick={() => setPreview(undefined)}>Cancel restore</button></div>}
        <label>Display currency<select value={data.currency} onChange={event => {
          const currency = event.target.value as Journal['currency']
          void commit(current => ({ ...current, currency }), 'Currency saved.')
        }}>{['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY'].map(value => <option key={value}>{value}</option>)}</select></label>
      </section>}
      {data && (screen === 'bean' && !profile && !(selected === 'new' && action === 'edit') || (screen === 'bag' || screen === 'detail') && !bag) && <p>This record is unavailable.</p>}
    </main>
  </>
}

function JournalView({ data, physical, selected, limit, more, commit, bagLabel }: {
  data: Journal; physical?: string; selected?: string; limit: number; more: () => void
  commit: (change: Change, message: string) => Promise<boolean>; bagLabel: (row: Bag) => string
}) {
  const bags = new Map(data.bags.map(bag => [bag.id, bag]))
  const profiles = new Map(data.profiles.map(profile => [profile.id, profile]))
  const shots = data.shots.filter(shot => physical ? shot.bag === physical : !selected || bags.get(shot.bag)?.profile === selected)
  shots.sort((a, b) => b.date.localeCompare(a.date) || instant(b.at).getTime() - instant(a.at).getTime())
  return <>
    {!physical && <label className="bag-select">Filter by bean<select value={selected ?? ''} onChange={event => go('/journal/' + event.target.value)}>
      <option value="">All beans</option>{data.profiles.map(bean => <option key={bean.id} value={bean.id}>{bean.name}</option>)}</select></label>}
    {!shots.length && <p>No shots logged for this view.</p>}
    {shots.slice(0, limit).map(shot => {
      const bag = bags.get(shot.bag)!
      const bean = profiles.get(bag.profile)!
      const pinned = bag.best === shot.id || bean.best === shot.id
      return <article key={shot.id} className={pinned ? 'shot pinned' : 'shot'}>
        <div className="row"><h2>{bean.name}</h2>{pinned && <strong>Best shot</strong>}</div>
        <p>{shot.date} · Saved {dateTime.format(instant(shot.at))}</p>
        <p><a href={'#/detail/'+bag.id}>{bagLabel(bag)}</a>{bag.archived && ' · Archived bag'}{shot.phase && ' · Day ' + shot.age + ' · ' + shot.phase}</p>
        <p><strong>{shot.dose} g → {shot.yield} g</strong> · 1:{(shot.yield / shot.dose).toFixed(1)}
          {shot.seconds != null && ' · ' + shot.seconds + ' s'}{shot.grind != null && ' · Grind ' + shot.grind}{shot.rating != null && ' · ' + shot.rating + '/5'}</p>
        {shot.notes && <p className="notes">{shot.notes}</p>}
        <div className="actions"><a href={'#/shot/' + shot.id}>Edit shot</a><button onClick={() => void commit(current => ({
          ...current,
          bags: current.bags.map(row => {
            if (row.id === bag.id) return { ...row, best: pinned ? null : shot.id }
            // Retain a legacy profile pin when a different bag gets its first pin.
            if (row.profile === bean.id && !row.best && bean.best && current.shots.some(s => s.id === bean.best && s.bag === row.id)) {
              return { ...row, best: bean.best }
            }
            return row
          }),
          profiles: current.profiles.map(row => {
            if (row.id !== bean.id || (pinned && row.best !== shot.id)) return row
            return { ...row, best: pinned ? null : shot.id }
          }),
        }), pinned ? 'Best shot cleared.' : 'Best shot pinned.')}>{pinned ? 'Unpin best shot' : 'Pin best shot'}</button>
          <button onClick={() => { if (confirm('Delete this shot and return its dose to the bag?')) void commit(current => deleteShot(current, shot.id), 'Shot deleted.') }}>Delete shot</button></div>
      </article>
    })}
    {shots.length > limit && <button onClick={more}>Show more shots</button>}
  </>
}

function ProductLink({ value }: { value: string }) {
  const url = purchaseLink(value).url
  return url ? <p><a href={url} target="_blank" rel="noreferrer">Product page ↗</a></p> : null
}

createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>)
