import { freshness, remaining, type Bag, type Journal, type Profile } from './model'

export function Landscape() {
  return <svg className="land" viewBox="0 0 760 250" aria-hidden="true">
    <defs>
      <pattern id="field" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(36)">
        <path d="M0 0V4" stroke="#365f49" strokeWidth="1.2" />
      </pattern>
      <pattern id="ridge" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-39)">
        <path d="M0 0V5" stroke="#fcf8ec" strokeWidth="1.4" />
      </pattern>
      <path id="pine" d="M0 0l-9 1 5-8-4 1 5-11-3 1 6-19 6 19-3-1 5 11-4-1 5 8Z" />
    </defs>
    <circle cx="592" cy="86" r="48" fill="#ffb47c"/>
    {Array.from({length: 10}, (_, i) => <path key={i} d={'M542 '+(91+i*4)+'h100'} stroke="#fcf8ec" strokeWidth={1+i/6}/>)}
    <path d="M467 68q6 0 9 5 3-5 9-5m7-14q6 0 9 5 3-5 9-5m-5 25q5 0 7 4 2-4 7-4" stroke="#56735b" fill="none"/>
    {[
      ['#d3debb','M0 250Q163 238 231 204T371 174Q424 188 495 139T640 116L760 65'],
      ['#a6c09b','M66 250Q207 164 361 201T587 151Q698 77 760 121'],
      ['#83a47b','M0 250Q210 196 347 212T617 178L760 135'],
      ['#52785a','M169 250Q308 203 429 224T684 185L760 168'],
    ].map(([fill,d],i)=><g key={fill}><path d={d+'V250Z'} fill={fill}/><path d={d+'V250Z'} fill={i%2?'url(#ridge)':'url(#field)'}/></g>)}
    {Array.from({length: 24}, (_, i) => <use key={i} href="#pine" fill={i%2?'#4b7558':'#608462'}
      transform={`translate(${620+i*6.5} ${143-i*1.3+6*Math.sin(i)}) scale(${.48+(i*7%13)/14})`}/>)}
  </svg>
}

export function Packet({ bean, index }: { bean: Profile; index: number }) {
  return <div className={'packet tone'+index%4} aria-hidden="true">
    <div><strong>{bean.name.slice(0,9)}</strong><span>{['☀','✿','✺','❀'][index%4]}</span></div>
  </div>
}

export function Recipe({ recipe }: { recipe: Profile['recipe'] }) {
  return <div className="metrics">
    <div>Dose<b>{recipe.dose} g</b></div><div>Yield<b>{recipe.yield} g</b></div>
    <div>Time<b>{recipe.seconds == null ? '—' : recipe.seconds+' s'}</b></div>
    <div>Grind<b>{recipe.grind ?? '—'}</b></div>
  </div>
}

export function Shelf({ data, active, recipe, archived, limit }: {
  data: Journal; active?: Bag; recipe?: Profile['recipe']; archived: boolean; limit: number
}) {
  const profiles = new Map(data.profiles.map(bean => [bean.id, bean]))
  const bean = active && profiles.get(active.profile)
  const fresh = active && bean && freshness(bean, active)
  const visible = data.bags.filter(b => archived || !b.archived)
  return <>
    <div className="hero">
      <Landscape />
      <div className="caption">{bean ? [bean.brand,bean.roast].filter(Boolean).join(' · ') || 'On the grinder' : 'Coffee Journal'}</div>
      <h2>{bean?.name ?? (data.profiles.length ? 'My shelf' : 'Your first bag')}</h2>
      <p className="notes">{active?.notes || bean?.notes || (active ? 'Received '+active.date : 'Add a bean and record your first bag.')}</p>
      {active && <a className="stamp" href={'#/detail/'+active.id}>{fresh?.phase ? 'Day '+fresh.age+' · '+fresh.phase : 'Bag details'} ↗</a>}
    </div>
    {active && recipe && <div className="quick"><Recipe recipe={recipe}/>
      <a className="primary" href={'#/log/'+active.id}>＋ Log shot</a></div>}
    {visible.length > 0 && <>
      <div className="row shelf-heading"><h2>My shelf</h2>
        {active && recipe && <small>Bag {data.bags.indexOf(active)+1} · {Math.floor(Math.round(remaining(data,active)*100)/Math.round(recipe.dose*100))} full shots</small>}
      </div>
      <div className="shelf">{visible.slice(0,limit).map(row=>{
        const profile = profiles.get(row.profile)!
        const index = data.bags.indexOf(row)
        return <a key={row.id} className={'tile tone'+index%4} href={'#/detail/'+row.id} aria-current={active===row ? 'true' : undefined}>
          <Packet bean={profile} index={index}/>
          <div><strong>{profile.name}</strong><small>Bag {index+1}{row.archived?' · Archived':''}</small>
            <span>{remaining(data,row)} g left</span></div>
        </a>
      })}</div>
    </>}
  </>
}
